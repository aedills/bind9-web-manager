import os
import re
import datetime
from api.config import Config
from api.utils.bind_controller import BindController

def _clean_item(value):
    return str(value).strip().rstrip(';').strip()

def _parse_block_list(content, directive):
    pattern = rf'\b{re.escape(directive)}\s*\{{([^}}]*)\}}\s*;'
    match = re.search(pattern, content, re.DOTALL)
    if not match:
        return None
    raw = match.group(1)
    items = []
    for part in raw.split(';'):
        item = part.strip()
        if item:
            items.append(item)
    return items

def _parse_scalar(content, directive):
    pattern = rf'\b{re.escape(directive)}\s+([^;\{{}}]+);'
    match = re.search(pattern, content)
    if not match:
        return None
    return match.group(1).strip()

def _parse_acl(content, acl_name):
    pattern = rf'\bacl\s+"{re.escape(acl_name)}"\s*\{{([^}}]*)\}}\s*;'
    match = re.search(pattern, content, re.DOTALL)
    if not match:
        return None
    items = []
    for part in match.group(1).split(';'):
        item = part.strip()
        if item:
            items.append(item)
    return items

class SettingsManager:
    def __init__(self):
        self.conf_dir = Config.BIND_CONF_DIR
        self.backup_dir = Config.CONFIG_BACKUP_DIR
        self.options_path = os.path.join(self.conf_dir, 'named.conf.options')
        self.view_path = os.path.join(self.conf_dir, 'named.conf.view')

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

    def get_settings(self):
        options_text = self._read_text(self.options_path)
        view_text = self._read_text(self.view_path)

        forwarders = _parse_block_list(options_text, 'forwarders')
        forward_mode = _parse_scalar(options_text, 'forward') or 'first'
        recursion_val = _parse_scalar(options_text, 'recursion')
        dnssec_val = _parse_scalar(options_text, 'dnssec-validation') or 'auto'
        allow_query = _parse_block_list(options_text, 'allow-query')
        minimal_val = _parse_scalar(options_text, 'minimal-responses')
        listen_on = _parse_block_list(options_text, 'listen-on')
        listen_on_v6 = _parse_block_list(options_text, 'listen-on-v6')
        max_cache_size = _parse_scalar(options_text, 'max-cache-size') or 'default'

        internal_nets = _parse_acl(view_text, 'internal-nets') if Config.IS_MASTER else None
        if Config.IS_MASTER and internal_nets is None:
            internal_nets = [n.strip() for n in Config.INTERNAL_NETS.split(',') if n.strip()]

        return {
            "role": Config.BIND_ROLE,
            "is_master": Config.IS_MASTER,
            "forwarders": forwarders if forwarders is not None else [],
            "forward_mode": forward_mode if forward_mode in ('first', 'only') else 'first',
            "recursion": (recursion_val.lower() == 'yes') if recursion_val else (Config.BIND_ROLE != 'slave-external'),
            "dnssec_validation": dnssec_val if dnssec_val in ('auto', 'yes', 'no') else 'auto',
            "allow_query": allow_query if allow_query is not None else ['any'],
            "minimal_responses": (minimal_val.lower() == 'yes') if minimal_val else False,
            "listen_on": listen_on if listen_on is not None else ['any'],
            "listen_on_v6": listen_on_v6 if listen_on_v6 is not None else ['any'],
            "max_cache_size": max_cache_size,
            "internal_nets": internal_nets if internal_nets is not None else []
        }

    def _render_options(self, data, existing_options):
        directory = _parse_scalar(existing_options, 'directory') or '"/var/cache/bind"'
        allow_transfer = _parse_block_list(existing_options, 'allow-transfer')
        rpz_match = re.search(r'\bresponse-policy\s*\{[^}]*\}\s*;', existing_options, re.DOTALL)

        lines = [
            'options {',
            f'    directory {directory};',
            f'    recursion {"yes" if data["recursion"] else "no"};',
        ]

        allow_query_str = '; '.join(data['allow_query']) + ';'
        lines.append(f'    allow-query {{ {allow_query_str} }};')

        if allow_transfer is not None:
            at_str = '; '.join(allow_transfer) + ';'
            lines.append(f'    allow-transfer {{ {at_str} }};')

        if data['forwarders']:
            fwd_str = '; '.join(data['forwarders']) + ';'
            lines.append(f'    forwarders {{ {fwd_str} }};')
            lines.append(f'    forward {data["forward_mode"]};')

        lines.append(f'    dnssec-validation {data["dnssec_validation"]};')

        if data['minimal_responses']:
            lines.append('    minimal-responses yes;')

        if data['max_cache_size'] and data['max_cache_size'] != 'default':
            lines.append(f'    max-cache-size {data["max_cache_size"]};')

        listen_v4_str = '; '.join(data['listen_on']) + ';'
        listen_v6_str = '; '.join(data['listen_on_v6']) + ';'
        lines.append(f'    listen-on {{ {listen_v4_str} }};')
        lines.append(f'    listen-on-v6 {{ {listen_v6_str} }};')

        if rpz_match:
            lines.append(f'    {rpz_match.group(0)}')

        lines.append('};')
        return '\n'.join(lines) + '\n'

    def _update_internal_nets(self, existing_view, internal_nets):
        entries = '\n'.join(f'    {net};' for net in internal_nets)
        new_acl = f'acl "internal-nets" {{\n{entries}\n}};'
        pattern = r'\bacl\s+"internal-nets"\s*\{[^}]*\}\s*;'
        if re.search(pattern, existing_view, re.DOTALL):
            return re.sub(pattern, new_acl, existing_view, count=1, flags=re.DOTALL)
        return new_acl + '\n\n' + existing_view

    def save_settings(self, payload, validate=True, reconfig=True):
        forwarders = [_clean_item(x) for x in (payload.get('forwarders') or []) if _clean_item(x)]
        forward_mode = str(payload.get('forward_mode', 'first')).strip().lower()
        if forward_mode not in ('first', 'only'):
            return {"success": False, "error": "Invalid forward_mode (must be 'first' or 'only')"}, 400

        recursion = bool(payload.get('recursion', True))
        dnssec_validation = str(payload.get('dnssec_validation', 'auto')).strip().lower()
        if dnssec_validation not in ('auto', 'yes', 'no'):
            return {"success": False, "error": "Invalid dnssec_validation (must be 'auto', 'yes', or 'no')"}, 400

        allow_query = [_clean_item(x) for x in (payload.get('allow_query') or ['any']) if _clean_item(x)]
        if not allow_query:
            return {"success": False, "error": "allow_query cannot be empty"}, 400

        minimal_responses = bool(payload.get('minimal_responses', False))
        listen_on = [_clean_item(x) for x in (payload.get('listen_on') or ['any']) if _clean_item(x)] or ['any']
        listen_on_v6 = [_clean_item(x) for x in (payload.get('listen_on_v6') or ['any']) if _clean_item(x)] or ['any']
        max_cache_size = _clean_item(payload.get('max_cache_size', 'default')) or 'default'

        internal_nets = None
        if Config.IS_MASTER and 'internal_nets' in payload:
            internal_nets = [_clean_item(x) for x in (payload.get('internal_nets') or []) if _clean_item(x)]
            if not internal_nets:
                return {"success": False, "error": "internal_nets cannot be empty on master"}, 400

        cleaned = {
            "forwarders": forwarders,
            "forward_mode": forward_mode,
            "recursion": recursion,
            "dnssec_validation": dnssec_validation,
            "allow_query": allow_query,
            "minimal_responses": minimal_responses,
            "listen_on": listen_on,
            "listen_on_v6": listen_on_v6,
            "max_cache_size": max_cache_size
        }

        prev_options = self._read_text(self.options_path)
        prev_view = self._read_text(self.view_path)

        self._save_backup('named.conf.options', prev_options)
        new_options = self._render_options(cleaned, prev_options)

        view_updated = False
        new_view = prev_view
        if internal_nets is not None and prev_view:
            self._save_backup('named.conf.view', prev_view)
            new_view = self._update_internal_nets(prev_view, internal_nets)
            view_updated = (new_view != prev_view)

        try:
            with open(self.options_path, 'w', encoding='utf-8') as f:
                f.write(new_options)
            if view_updated:
                with open(self.view_path, 'w', encoding='utf-8') as f:
                    f.write(new_view)
        except Exception as e:
            return {"success": False, "error": str(e)}, 500

        validation = None
        if validate:
            validation = BindController().check_conf()
            if not validation["success"] and not validation["error"].startswith("Command not found:"):
                with open(self.options_path, 'w', encoding='utf-8') as f:
                    f.write(prev_options)
                if view_updated:
                    with open(self.view_path, 'w', encoding='utf-8') as f:
                        f.write(prev_view)
                return {
                    "success": False,
                    "error": validation["error"] or validation["output"] or "Configuration validation failed",
                    "rolled_back": True
                }, 400

        reconfig_result = None
        if reconfig:
            reconfig_result = BindController().reconfig()

        return {
            "success": True,
            "message": "Server settings saved",
            "settings": self.get_settings(),
            "validation": validation,
            "reconfig": reconfig_result
        }, 200
