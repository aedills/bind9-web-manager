import os
import json
import time
import socket
import datetime
import urllib.request
import urllib.error
from api.config import Config
from api.utils.bind_controller import BindController

def register_with_primary(retries=5, delay=2):
    if not (Config.IS_NODE and Config.PRIMARY_API_URL and Config.CLUSTER_TOKEN):
        return None, None

    url = f"{Config.PRIMARY_API_URL}/api/nodes/register"
    payload = json.dumps({
        "name": Config.NODE_NAME or socket.gethostname(),
        "role": Config.BIND_ROLE,
        "ip": Config.NODE_IP
    }).encode('utf-8')

    last_error = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(
                url,
                data=payload,
                method='POST',
                headers={
                    'Content-Type': 'application/json',
                    'X-Cluster-Token': Config.CLUSTER_TOKEN
                }
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode('utf-8'))
            join_cfg = data.get('join_config')
            if not join_cfg:
                return None, "Primary response missing join_config"

            os.makedirs(Config.BIND_DATA_DIR, exist_ok=True)
            meta = {
                "domain": join_cfg.get("domain"),
                "primary_ip": join_cfg.get("primary_ip"),
                "internal_reverse_origin": join_cfg.get("internal_reverse_origin"),
                "external_reverse_origin": join_cfg.get("external_reverse_origin"),
                "node_name": join_cfg.get("node_name"),
                "node_ip": join_cfg.get("node_ip")
            }
            with open(Config.NODE_META_FILE, 'w', encoding='utf-8') as f:
                json.dump(meta, f, indent=2)

            return join_cfg, None
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8', errors='ignore')
            return None, f"HTTP {e.code}: {body}"
        except Exception as e:
            last_error = str(e)
            if attempt < retries:
                time.sleep(delay)

    return None, f"Failed to contact primary at {url}: {last_error}"

class ConfigGenerator:
    def __init__(self, overrides=None):
        ov = overrides or {}
        self.role = Config.BIND_ROLE
        self.conf_dir = Config.BIND_CONF_DIR
        self.data_dir = Config.BIND_DATA_DIR
        self.backup_dir = Config.CONFIG_BACKUP_DIR
        self.domain = ov.get('domain', Config.DOMAIN_NAME).rstrip('.')
        self.origin = f"{self.domain}."
        self.int_rev = ov.get('internal_reverse_origin', Config.INTERNAL_REVERSE_ORIGIN).rstrip('.')
        self.ext_rev = ov.get('external_reverse_origin', Config.EXTERNAL_REVERSE_ORIGIN).rstrip('.')
        self.primary_ip = ov.get('primary_ip', Config.PRIMARY_IP) or '127.0.0.1'
        self.internal_nets = ov.get('internal_nets') or list(Config.DEFAULT_INTERNAL_NETS)
        self.tsig_key_name = ov.get('tsig_key_name', Config.TSIG_KEY_NAME)
        self.tsig_secret = ov.get('tsig_secret', Config.TSIG_SECRET)
        self.int_db = os.path.join(self.data_dir, f'db.{self.domain}.internal')
        self.ext_db = os.path.join(self.data_dir, f'db.{self.domain}.external')

    def _load_registered_nodes(self):
        if not os.path.exists(Config.NODES_STATE_FILE):
            return []
        try:
            with open(Config.NODES_STATE_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return data if isinstance(data, list) else []
        except Exception:
            return []

    def _today_serial(self):
        tz = datetime.timezone.utc if Config.TZ.upper() == 'UTC' else None
        return f"{datetime.datetime.now(tz).strftime('%Y%m%d')}01"

    def render_rndc_key(self):
        return (
            'key "rndc-key" {\n'
            '    algorithm hmac-sha256;\n'
            f'    secret "{Config.RNDC_SECRET}";\n'
            '};\n'
        )

    def render_tsig_key(self):
        if self.role == 'primary':
            nodes = self._load_registered_nodes()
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

        if self.tsig_key_name and self.tsig_secret:
            return (
                f'key "{self.tsig_key_name}" {{\n'
                '    algorithm hmac-sha256;\n'
                f'    secret "{self.tsig_secret}";\n'
                '};\n'
            )
        return ''

    def render_named_conf(self):
        return (
            'include "/etc/bind/rndc.key";\n'
            'include "/etc/bind/tsig.key";\n\n'
            'controls {\n'
            '    inet * port 953 allow { 127.0.0.1; 172.16.0.0/12; } keys { "rndc-key"; };\n'
            '};\n\n'
            'include "/etc/bind/named.conf.options";\n'
            'include "/etc/bind/named.conf.local";\n'
            'include "/etc/bind/named.conf.view";\n'
        )

    def render_options(self):
        if self.role == 'node-internal':
            nets = '; '.join(self.internal_nets) + ';'
            return (
                'options {\n'
                '    directory "/var/cache/bind";\n'
                '    recursion yes;\n'
                f'    allow-query {{ {nets} }};\n'
                '    allow-transfer { none; };\n'
                '    dnssec-validation auto;\n'
                '    listen-on { any; };\n'
                '    listen-on-v6 { any; };\n'
                '    response-policy { zone "rpz.allow"; zone "rpz.custom"; zone "rpz.ads"; };\n'
                '};\n'
            )
        if self.role == 'node-external':
            return (
                'options {\n'
                '    directory "/var/cache/bind";\n'
                '    recursion no;\n'
                '    allow-query { any; };\n'
                '    allow-transfer { none; };\n'
                '    dnssec-validation auto;\n'
                '    listen-on { any; };\n'
                '    listen-on-v6 { any; };\n'
                '};\n'
            )
        return (
            'options {\n'
            '    directory "/var/cache/bind";\n'
            '    recursion yes;\n'
            '    allow-query { any; };\n'
            '    dnssec-validation auto;\n'
            '    listen-on { any; };\n'
            '    listen-on-v6 { any; };\n'
            '};\n'
        )

    def _primary_ref(self):
        if self.tsig_key_name:
            return f'{self.primary_ip} key "{self.tsig_key_name}"'
        return self.primary_ip

    def render_view(self):
        if self.role == 'node-internal':
            pref = self._primary_ref()
            return (
                'include "/etc/bind/named.conf.default-zones";\n\n'
                f'zone "{self.domain}" {{\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{self.int_db}";\n'
                f'    primaries {{ {pref}; }};\n'
                '};\n\n'
                f'zone "{self.int_rev}" {{\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.INTERNAL_REVERSE_RECORD_DB}";\n'
                f'    primaries {{ {pref}; }};\n'
                '};\n\n'
                'zone "rpz.allow" {\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_ALLOW_DB}";\n'
                f'    primaries {{ {pref}; }};\n'
                '    allow-query { none; };\n'
                '};\n\n'
                'zone "rpz.custom" {\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_CUSTOM_DB}";\n'
                f'    primaries {{ {pref}; }};\n'
                '    allow-query { none; };\n'
                '};\n\n'
                'zone "rpz.ads" {\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_ADS_DB}";\n'
                f'    primaries {{ {pref}; }};\n'
                '    allow-query { none; };\n'
                '};\n'
            )

        if self.role == 'node-external':
            pref = self._primary_ref()
            return (
                f'zone "{self.domain}" {{\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{self.ext_db}";\n'
                f'    primaries {{ {pref}; }};\n'
                '};\n\n'
                f'zone "{self.ext_rev}" {{\n'
                '    type secondary;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.EXTERNAL_REVERSE_RECORD_DB}";\n'
                f'    primaries {{ {pref}; }};\n'
                '};\n'
            )

        nodes = self._load_registered_nodes()
        int_nodes = [n for n in nodes if n.get('role') == 'node-internal']
        ext_nodes = [n for n in nodes if n.get('role') == 'node-external']

        int_mc_parts = [f'!key "{n["tsig_key_name"]}"' for n in ext_nodes if n.get('tsig_key_name')]
        int_mc_parts += [f'key "{n["tsig_key_name"]}"' for n in int_nodes if n.get('tsig_key_name')]
        int_mc_parts.append('internal-nets')
        int_mc = '; '.join(int_mc_parts) + ';'

        ext_mc_parts = [f'!key "{n["tsig_key_name"]}"' for n in int_nodes if n.get('tsig_key_name')]
        ext_mc_parts += [f'key "{n["tsig_key_name"]}"' for n in ext_nodes if n.get('tsig_key_name')]
        ext_mc_parts.append('any')
        ext_mc = '; '.join(ext_mc_parts) + ';'

        int_transfer = (
            '; '.join(f'key "{n["tsig_key_name"]}"' for n in int_nodes if n.get('tsig_key_name')) + ';'
            if int_nodes else 'none;'
        )
        ext_transfer = (
            '; '.join(f'key "{n["tsig_key_name"]}"' for n in ext_nodes if n.get('tsig_key_name')) + ';'
            if ext_nodes else 'none;'
        )

        int_notify = (
            '    also-notify { ' + '; '.join(f'{n["ip"]} key "{n["tsig_key_name"]}"' for n in int_nodes if n.get('ip') and n.get('tsig_key_name')) + '; };\n'
            if int_nodes else ''
        )
        ext_notify = (
            '    also-notify { ' + '; '.join(f'{n["ip"]} key "{n["tsig_key_name"]}"' for n in ext_nodes if n.get('ip') and n.get('tsig_key_name')) + '; };\n'
            if ext_nodes else ''
        )

        acl_entries = '\n'.join(f'    {net};' for net in self.internal_nets)

        return (
            'acl "internal-nets" {\n'
            f'{acl_entries}\n'
            '};\n\n'
            'view "internal" {\n'
            f'    match-clients {{ {int_mc} }};\n'
            '    recursion yes;\n'
            f'    allow-transfer {{ {int_transfer} }};\n'
            f'{int_notify}'
            '    response-policy { zone "rpz.allow"; zone "rpz.custom"; zone "rpz.ads"; };\n\n'
            '    include "/etc/bind/named.conf.default-zones";\n\n'
            f'    zone "{self.domain}" {{\n'
            '        type primary;\n'
            f'        file "{self.int_db}";\n'
            '    };\n\n'
            f'    zone "{self.int_rev}" {{\n'
            '        type primary;\n'
            f'        file "{Config.INTERNAL_REVERSE_RECORD_DB}";\n'
            '    };\n\n'
            '    zone "rpz.allow" {\n'
            '        type primary;\n'
            f'        file "{Config.RPZ_ALLOW_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n\n'
            '    zone "rpz.custom" {\n'
            '        type primary;\n'
            f'        file "{Config.RPZ_CUSTOM_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n\n'
            '    zone "rpz.ads" {\n'
            '        type primary;\n'
            f'        file "{Config.RPZ_ADS_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n'
            '};\n\n'
            'view "external" {\n'
            f'    match-clients {{ {ext_mc} }};\n'
            '    recursion no;\n'
            f'    allow-transfer {{ {ext_transfer} }};\n'
            f'{ext_notify}\n'
            f'    zone "{self.domain}" {{\n'
            '        type primary;\n'
            f'        file "{self.ext_db}";\n'
            '    };\n\n'
            f'    zone "{self.ext_rev}" {{\n'
            '        type primary;\n'
            f'        file "{Config.EXTERNAL_REVERSE_RECORD_DB}";\n'
            '    };\n'
            '};\n'
        )

    def render_forward_zone(self, ns_ip):
        serial = self._today_serial()
        return (
            f'{self.origin} 86400 IN SOA ns1.{self.origin} admin.{self.origin} {serial} 604800 86400 2419200 86400\n'
            f'{self.origin} 86400 IN NS ns1.{self.origin}\n'
            f'ns1.{self.origin} 86400 IN A {ns_ip}\n'
        )

    def render_reverse_zone(self, rev_origin):
        serial = self._today_serial()
        origin = f"{rev_origin.rstrip('.')}."
        return (
            f'{origin} 604800 IN SOA ns1.{self.origin} admin.{self.origin} {serial} 604800 86400 2419200 604800\n'
            f'{origin} 604800 IN NS ns1.{self.origin}\n'
        )

    def render_empty_rpz_zone(self):
        serial = self._today_serial()
        return (
            '$TTL 300\n'
            f'@ IN SOA localhost. root.localhost. {serial} 3600 600 86400 300\n'
            '@ IN NS localhost.\n'
        )

    def ensure_zone_files(self):
        os.makedirs(self.data_dir, exist_ok=True)
        try:
            os.chmod(self.data_dir, 0o777)
        except Exception:
            pass

        if self.role != 'primary':
            return []

        empty_rpz = self.render_empty_rpz_zone()
        zone_templates = {
            self.int_db: self.render_forward_zone(self.primary_ip if self.primary_ip != '127.0.0.1' else '10.0.12.10'),
            self.ext_db: self.render_forward_zone('203.0.113.10'),
            Config.INTERNAL_REVERSE_RECORD_DB: self.render_reverse_zone(self.int_rev),
            Config.EXTERNAL_REVERSE_RECORD_DB: self.render_reverse_zone(self.ext_rev),
            Config.RPZ_ALLOW_DB: empty_rpz,
            Config.RPZ_CUSTOM_DB: empty_rpz,
            Config.RPZ_ADS_DB: empty_rpz,
        }

        created = []
        for path, content in zone_templates.items():
            exists = os.path.exists(path)
            is_empty = (not exists) or (os.path.getsize(path) == 0)
            if is_empty:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(content)
                created.append(os.path.basename(path))
        return created

    def _backup_file(self, filename, path):
        if not os.path.exists(path):
            return None
        try:
            with open(path, 'r', encoding='utf-8') as f:
                existing = f.read()
            if not existing.strip():
                return None
            os.makedirs(self.backup_dir, exist_ok=True)
            ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
            backup_path = os.path.join(self.backup_dir, f"{filename}.{ts}.bak")
            with open(backup_path, 'w', encoding='utf-8') as f:
                f.write(existing)
            return backup_path
        except Exception:
            return None

    def generate_all(self, force=False, validate=False, reconfig=False):
        os.makedirs(self.conf_dir, exist_ok=True)
        zones_created = self.ensure_zone_files()

        for optional_file in ('named.conf.local', 'named.conf.default-zones'):
            opt_path = os.path.join(self.conf_dir, optional_file)
            if not os.path.exists(opt_path):
                with open(opt_path, 'w', encoding='utf-8') as f:
                    f.write('')

        targets = {
            'rndc.key': self.render_rndc_key(),
            'tsig.key': self.render_tsig_key(),
            'named.conf': self.render_named_conf(),
            'named.conf.options': self.render_options(),
            'named.conf.view': self.render_view(),
        }

        written = []
        skipped = []
        previous_contents = {}

        for filename, content in targets.items():
            path = os.path.join(self.conf_dir, filename)
            exists = os.path.exists(path)
            is_empty = (not exists) or (os.path.getsize(path) == 0)

            if not force and exists and (filename == 'tsig.key' or not is_empty):
                skipped.append(filename)
                continue

            if exists:
                with open(path, 'r', encoding='utf-8') as f:
                    previous_contents[path] = f.read()
                self._backup_file(filename, path)

            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'w', encoding='utf-8') as f:
                f.write(content)
            written.append(filename)

        validation = None
        if validate and written:
            validation = BindController().check_conf()
            if not validation["success"] and not validation["error"].startswith("Command not found:"):
                for path, old_content in previous_contents.items():
                    with open(path, 'w', encoding='utf-8') as f:
                        f.write(old_content)
                return {
                    "success": False,
                    "role": self.role,
                    "error": validation["error"] or validation["output"] or "Validation failed",
                    "rolled_back": True
                }

        reconfig_result = None
        if reconfig and written:
            reconfig_result = BindController().reconfig()

        return {
            "success": True,
            "role": self.role,
            "written": written,
            "skipped": skipped,
            "zones_created": zones_created,
            "validation": validation,
            "reconfig": reconfig_result
        }

if __name__ == '__main__':
    if Config.AUTO_GENERATE_CONFIG or Config.FORCE_REGENERATE_CONFIG:
        overrides = None
        view_path = os.path.join(Config.BIND_CONF_DIR, 'named.conf.view')
        tsig_path = os.path.join(Config.BIND_CONF_DIR, 'tsig.key')
        needs_node_init = Config.FORCE_REGENERATE_CONFIG or (not os.path.exists(view_path)) or (os.path.getsize(view_path) == 0) or (not os.path.exists(tsig_path)) or (os.path.getsize(tsig_path) == 0)

        if Config.IS_NODE and Config.PRIMARY_API_URL and Config.CLUSTER_TOKEN and needs_node_init:
            join_cfg, err = register_with_primary()
            if err:
                print(f"bind-init ({Config.BIND_ROLE}): auto-registration failed: {err}")
                raise SystemExit(1)
            overrides = join_cfg
            print(f"bind-init ({Config.BIND_ROLE}): registered with primary as {join_cfg.get('node_name')} ({join_cfg.get('tsig_key_name')})")

        force_flag = Config.FORCE_REGENERATE_CONFIG or (overrides is not None)
        result = ConfigGenerator(overrides=overrides).generate_all(force=force_flag)
        print(
            f"bind-init ({result['role']}): written={result['written']} "
            f"skipped={result['skipped']} zones_created={result['zones_created']}"
        )
    else:
        print("bind-init: AUTO_GENERATE_CONFIG is disabled, skipping")
