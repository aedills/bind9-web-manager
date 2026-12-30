import os
import re
import json
import time
import base64
import secrets
import datetime
import ipaddress
from api.config import Config, ROLE_ALIASES
from api.utils.bind_controller import BindController
from api.utils.settings_manager import _find_block_span, _remove_top_level_directive, _parse_acl

def _slugify(name):
    slug = re.sub(r'[^a-z0-9-]+', '-', str(name).strip().lower()).strip('-')
    return slug[:40]

def _generate_tsig_secret():
    return base64.b64encode(secrets.token_bytes(32)).decode('ascii')

class NodeManager:
    def __init__(self):
        self.state_path = Config.NODES_STATE_FILE
        self.tsig_path = Config.TSIG_KEY
        self.view_path = os.path.join(Config.BIND_CONF_DIR, 'named.conf.view')
        self.backup_dir = Config.CONFIG_BACKUP_DIR

    def _load_nodes(self):
        if not os.path.exists(self.state_path):
            return []
        try:
            with open(self.state_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def _save_nodes(self, nodes):
        os.makedirs(os.path.dirname(self.state_path), exist_ok=True)
        with open(self.state_path, 'w', encoding='utf-8') as f:
            json.dump(nodes, f, indent=2)

    def _read_text(self, path):
        if not os.path.exists(path):
            return ""
        with open(path, 'r', encoding='utf-8') as f:
            return f.read()

    def _save_backup(self, filename, content):
        if not content:
            return None
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
            ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
            backup_path = os.path.join(self.backup_dir, f"{filename}.{ts}.bak")
            with open(backup_path, 'w', encoding='utf-8') as f:
                f.write(content)
            return backup_path
        except Exception:
            return None

    def _render_tsig_key(self, nodes):
        blocks = []
        for node in nodes:
            kname = node.get('tsig_key_name')
            ksec = node.get('tsig_secret')
            if kname and ksec:
                blocks.append(
                    f'key "{kname}" {{\n'
                    '    algorithm hmac-sha256;\n'
                    f'    secret "{ksec}";\n'
                    '};\n'
                )
        return '\n'.join(blocks)

    def _update_view_transfer_rules(self, view_text, view_name, own_nodes, other_nodes):
        span = _find_block_span(view_text, rf'\bview\s+"{re.escape(view_name)}"\s*\{{')
        if not span:
            return view_text

        body = view_text[span[2]:span[3]]
        body = _remove_top_level_directive(body, r'[ \t]*\bmatch-clients\s*\{[^}]*\}\s*;\s*\n?')
        body = _remove_top_level_directive(body, r'[ \t]*\ballow-transfer\s*\{[^}]*\}\s*;\s*\n?')
        body = _remove_top_level_directive(body, r'[ \t]*\balso-notify\s*\{[^}]*\}\s*;\s*\n?')

        mc_parts = [f'!key "{n["tsig_key_name"]}"' for n in other_nodes if n.get('tsig_key_name')]
        mc_parts += [f'key "{n["tsig_key_name"]}"' for n in own_nodes if n.get('tsig_key_name')]
        mc_parts.append('internal-nets' if view_name == 'internal' else 'any')
        mc_line = f'    match-clients {{ {"; ".join(mc_parts)}; }};'

        if own_nodes:
            at_parts = [f'key "{n["tsig_key_name"]}"' for n in own_nodes if n.get('tsig_key_name')]
            at_line = f'    allow-transfer {{ {"; ".join(at_parts)}; }};'
            an_parts = [f'{n["ip"]} key "{n["tsig_key_name"]}"' for n in own_nodes if n.get('ip') and n.get('tsig_key_name')]
            an_line = f'    also-notify {{ {"; ".join(an_parts)}; }};'
            header_block = f'\n{mc_line}\n{at_line}\n{an_line}\n'
        else:
            header_block = f'\n{mc_line}\n    allow-transfer {{ none; }};\n'

        new_body = header_block + body.lstrip('\n')
        return view_text[:span[2]] + new_body + view_text[span[3]:]

    def sync_bind_config(self, nodes, validate=True, reconfig=True):
        prev_tsig = self._read_text(self.tsig_path)
        prev_view = self._read_text(self.view_path)

        new_tsig = self._render_tsig_key(nodes)
        int_nodes = [n for n in nodes if n.get('role') == 'node-internal']
        ext_nodes = [n for n in nodes if n.get('role') == 'node-external']

        new_view = prev_view
        if prev_view:
            new_view = self._update_view_transfer_rules(new_view, 'internal', int_nodes, ext_nodes)
            new_view = self._update_view_transfer_rules(new_view, 'external', ext_nodes, int_nodes)

        self._save_backup('tsig.key', prev_tsig)
        if prev_view and new_view != prev_view:
            self._save_backup('named.conf.view', prev_view)

        os.makedirs(os.path.dirname(self.tsig_path), exist_ok=True)
        with open(self.tsig_path, 'w', encoding='utf-8') as f:
            f.write(new_tsig)
        if prev_view:
            with open(self.view_path, 'w', encoding='utf-8') as f:
                f.write(new_view)

        validation = None
        if validate:
            validation = BindController().check_conf()
            if not validation["success"] and not validation["error"].startswith("Command not found:"):
                with open(self.tsig_path, 'w', encoding='utf-8') as f:
                    f.write(prev_tsig)
                if prev_view:
                    with open(self.view_path, 'w', encoding='utf-8') as f:
                        f.write(prev_view)
                return {
                    "success": False,
                    "error": validation["error"] or validation["output"] or "Configuration validation failed",
                    "rolled_back": True
                }

        reconfig_result = None
        if reconfig:
            reconfig_result = BindController().reconfig()

        return {
            "success": True,
            "validation": validation,
            "reconfig": reconfig_result
        }

    def _public_node(self, node):
        return {
            "id": node["id"],
            "name": node["name"],
            "role": node["role"],
            "ip": node["ip"],
            "tsig_key_name": node["tsig_key_name"],
            "created_at": node.get("created_at"),
            "updated_at": node.get("updated_at")
        }

    def _get_internal_nets(self):
        view_text = self._read_text(self.view_path)
        nets = _parse_acl(view_text, 'internal-nets')
        return nets if nets else list(Config.DEFAULT_INTERNAL_NETS)

    def build_join_config(self, node):
        is_internal = node['role'] == 'node-internal'
        return {
            "role": node["role"],
            "node_name": node["name"],
            "node_ip": node["ip"],
            "domain": Config.DOMAIN_NAME,
            "primary_ip": Config.PRIMARY_IP,
            "internal_reverse_origin": Config.INTERNAL_REVERSE_ORIGIN,
            "external_reverse_origin": Config.EXTERNAL_REVERSE_ORIGIN,
            "reverse_origin": Config.INTERNAL_REVERSE_ORIGIN if is_internal else Config.EXTERNAL_REVERSE_ORIGIN,
            "internal_nets": self._get_internal_nets() if is_internal else [],
            "tsig_key_name": node["tsig_key_name"],
            "tsig_secret": node["tsig_secret"]
        }

    def build_env_snippet(self, node):
        is_internal = node['role'] == 'node-internal'
        rev_key = 'INTERNAL_REVERSE_ORIGIN' if is_internal else 'EXTERNAL_REVERSE_ORIGIN'
        rev_val = Config.INTERNAL_REVERSE_ORIGIN if is_internal else Config.EXTERNAL_REVERSE_ORIGIN
        primary_ip = Config.PRIMARY_IP or '<PRIMARY_SERVER_IP>'
        lines = [
            f'BIND_ROLE={node["role"]}',
            f'NODE_NAME={node["name"]}',
            f'NODE_IP={node["ip"]}',
            f'DOMAIN_NAME={Config.DOMAIN_NAME}',
            f'PRIMARY_IP={primary_ip}',
            f'{rev_key}={rev_val}',
            f'TSIG_KEY_NAME={node["tsig_key_name"]}',
            f'TSIG_SECRET={node["tsig_secret"]}',
            'CONF_DIR=./bind/conf',
            'ZONES_DIR=./bind/zones',
            f'TZ={Config.TZ}',
            'AUTO_GENERATE_CONFIG=true',
            'FORCE_REGENERATE_CONFIG=false',
            'RNDC_HOST=host.docker.internal',
            'RNDC_PORT=953',
            'RNDC_SECRET=<generate-new-base64-secret>',
            'JWT_SECRET_KEY=<generate-new-jwt-secret>',
            'ADMIN_USERNAME=admin',
            'ADMIN_PASSWORD=<set-strong-password>'
        ]
        return '\n'.join(lines)

    def list_nodes(self):
        return [self._public_node(n) for n in self._load_nodes()]

    def get_node_env(self, node_id):
        nodes = self._load_nodes()
        for n in nodes:
            if n['id'] == node_id:
                return {"success": True, "node": self._public_node(n), "env_snippet": self.build_env_snippet(n)}, 200
        return {"success": False, "error": "Node not found"}, 404

    def add_node(self, name, role, ip, idempotent=False, validate=True, reconfig=True):
        slug = _slugify(name)
        if not slug:
            return {"success": False, "error": "Invalid node name"}, 400

        norm_role = ROLE_ALIASES.get(str(role).strip().lower(), str(role).strip().lower())
        if norm_role not in ('node-internal', 'node-external'):
            return {"success": False, "error": "Role must be 'node-internal' or 'node-external'"}, 400

        try:
            clean_ip = str(ipaddress.ip_address(str(ip).strip()))
        except Exception:
            return {"success": False, "error": "Invalid IP address"}, 400

        nodes = self._load_nodes()
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()

        existing = next((n for n in nodes if n['id'] == slug), None)
        if existing:
            if not idempotent:
                return {"success": False, "error": f"Node '{slug}' already exists"}, 409
            existing['role'] = norm_role
            existing['ip'] = clean_ip
            existing['updated_at'] = now
            target_node = existing
        else:
            if any(n['ip'] == clean_ip and n['role'] == norm_role for n in nodes):
                return {"success": False, "error": f"A {norm_role} with IP {clean_ip} is already registered"}, 409
            target_node = {
                "id": slug,
                "name": str(name).strip(),
                "role": norm_role,
                "ip": clean_ip,
                "tsig_key_name": f"tsig-{slug}",
                "tsig_secret": _generate_tsig_secret(),
                "created_at": now,
                "updated_at": now
            }
            nodes.append(target_node)

        sync = self.sync_bind_config(nodes, validate=validate, reconfig=reconfig)
        if not sync["success"]:
            return sync, 400

        self._save_nodes(nodes)
        return {
            "success": True,
            "node": self._public_node(target_node),
            "join_config": self.build_join_config(target_node),
            "env_snippet": self.build_env_snippet(target_node),
            "reconfig": sync.get("reconfig")
        }, 200

    def delete_node(self, node_id, validate=True, reconfig=True):
        nodes = self._load_nodes()
        updated = [n for n in nodes if n['id'] != node_id]
        if len(updated) == len(nodes):
            return {"success": False, "error": "Node not found"}, 404

        sync = self.sync_bind_config(updated, validate=validate, reconfig=reconfig)
        if not sync["success"]:
            return sync, 400

        self._save_nodes(updated)
        return {
            "success": True,
            "message": f"Node '{node_id}' removed and TSIG key revoked",
            "reconfig": sync.get("reconfig")
        }, 200

    def rotate_key(self, node_id, validate=True, reconfig=True):
        nodes = self._load_nodes()
        target = next((n for n in nodes if n['id'] == node_id), None)
        if not target:
            return {"success": False, "error": "Node not found"}, 404

        target['tsig_secret'] = _generate_tsig_secret()
        target['updated_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()

        sync = self.sync_bind_config(nodes, validate=validate, reconfig=reconfig)
        if not sync["success"]:
            return sync, 400

        self._save_nodes(nodes)
        return {
            "success": True,
            "node": self._public_node(target),
            "env_snippet": self.build_env_snippet(target),
            "reconfig": sync.get("reconfig")
        }, 200

    def _read_local_soa_serial(self, zone_path):
        if not os.path.exists(zone_path):
            return None
        try:
            with open(zone_path, 'r', encoding='utf-8') as f:
                head = f.read(1024)
            match = re.search(r'\bSOA\s+\S+\s+\S+\s+(\d{8,12})\b', head)
            if match:
                return int(match.group(1))
        except Exception:
            pass
        return None

    def _query_remote_soa_serial(self, ip, domain):
        try:
            import dns.message
            import dns.query
            import dns.rdatatype
            q = dns.message.make_query(domain, dns.rdatatype.SOA)
            start = time.monotonic()
            resp = dns.query.udp(q, ip, timeout=2.0)
            latency_ms = int((time.monotonic() - start) * 1000)
            for rrset in resp.answer:
                if rrset.rdtype == dns.rdatatype.SOA and len(rrset) > 0:
                    return rrset[0].serial, latency_ms, None
            return None, latency_ms, "No SOA answer returned"
        except Exception as e:
            return None, None, str(e)

    def check_health(self):
        primary_serials = {
            'node-internal': self._read_local_soa_serial(Config.INTERNAL_RECORD_DB),
            'node-external': self._read_local_soa_serial(Config.EXTERNAL_RECORD_DB),
        }
        results = []
        for node in self._load_nodes():
            p_serial = primary_serials.get(node['role'])
            n_serial, latency_ms, err = self._query_remote_soa_serial(node['ip'], Config.DOMAIN_ORIGIN)
            if err or n_serial is None:
                sync_state = 'offline'
            elif p_serial is not None and n_serial == p_serial:
                sync_state = 'in_sync'
            else:
                sync_state = 'out_of_sync'
            results.append({
                **self._public_node(node),
                "status": sync_state,
                "node_serial": n_serial,
                "primary_serial": p_serial,
                "latency_ms": latency_ms,
                "error": err
            })
        return {
            "primary_serials": {
                "internal": primary_serials['node-internal'],
                "external": primary_serials['node-external']
            },
            "nodes": results
        }
