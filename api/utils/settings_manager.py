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
    items = []
    for part in match.group(1).split(';'):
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

def _find_block_span(text, header_regex):
    match = re.search(header_regex, text)
    if not match:
        return None
    brace_start = text.find('{', match.start())
    if brace_start == -1:
        return None
    depth = 0
    idx = brace_start
    while idx < len(text):
        ch = text[idx]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                end = idx + 1
                while end < len(text) and text[end] in ' \t':
                    end += 1
                if end < len(text) and text[end] == ';':
                    end += 1
                return (match.start(), end, brace_start + 1, idx)
        idx += 1
    return None

def _strip_zone_blocks(view_body):
    result = view_body
    while True:
        span = _find_block_span(result, r'\bzone\s+"[^"]+"\s*\{')
        if not span:
            break
        result = result[:span[0]] + result[span[1]:]
    return result

def _remove_top_level_directive(view_body, pattern):
    zones = []
    temp = view_body
    idx = 0
    while True:
        span = _find_block_span(temp, r'\bzone\s+"[^"]+"\s*\{')
        if not span:
            break
        placeholder = f"__ZONE_BLOCK_{idx}__"
        zones.append((placeholder, temp[span[0]:span[1]]))
        temp = temp[:span[0]] + placeholder + temp[span[1]:]
        idx += 1

    temp = re.sub(pattern, '', temp, flags=re.DOTALL)

    for placeholder, original in zones:
        temp = temp.replace(placeholder, original, 1)
    return temp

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

    def _parse_view_settings(self, view_text, view_name, default_recursion):
        span = _find_block_span(view_text, rf'\bview\s+"{re.escape(view_name)}"\s*\{{')
        if not span:
            return {
                "recursion": default_recursion,
                "forwarders": [],
                "forward_mode": "first",
                "allow_query": []
            }
        body = _strip_zone_blocks(view_text[span[2]:span[3]])
        rec_val = _parse_scalar(body, 'recursion')
        fwds = _parse_block_list(body, 'forwarders')
        fwd_mode = _parse_scalar(body, 'forward') or 'first'
        aq = _parse_block_list(body, 'allow-query')
        return {
            "recursion": (rec_val.lower() == 'yes') if rec_val else default_recursion,
            "forwarders": fwds if fwds is not None else [],
            "forward_mode": fwd_mode if fwd_mode in ('first', 'only') else 'first',
            "allow_query": aq if aq is not None else []
        }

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

        global_cfg = {
            "forwarders": forwarders if forwarders is not None else [],
            "forward_mode": forward_mode if forward_mode in ('first', 'only') else 'first',
            "recursion": (recursion_val.lower() == 'yes') if recursion_val else (Config.BIND_ROLE != 'slave-external'),
            "dnssec_validation": dnssec_val if dnssec_val in ('auto', 'yes', 'no') else 'auto',
            "allow_query": allow_query if allow_query is not None else ['any'],
            "minimal_responses": (minimal_val.lower() == 'yes') if minimal_val else False,
            "listen_on": listen_on if listen_on is not None else ['any'],
            "listen_on_v6": listen_on_v6 if listen_on_v6 is not None else ['any'],
            "max_cache_size": max_cache_size
        }

        internal_nets = _parse_acl(view_text, 'internal-nets') if Config.IS_MASTER else []
        if Config.IS_MASTER and internal_nets is None:
            internal_nets = [n.strip() for n in Config.INTERNAL_NETS.split(',') if n.strip()]

        internal_cfg = self._parse_view_settings(view_text, 'internal', True) if Config.IS_MASTER else None
        if internal_cfg is not None:
            internal_cfg["internal_nets"] = internal_nets

        external_cfg = self._parse_view_settings(view_text, 'external', False) if Config.IS_MASTER else None

        return {
            "role": Config.BIND_ROLE,
            "is_master": Config.IS_MASTER,
            "global": global_cfg,
            "internal": internal_cfg,
            "external": external_cfg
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

    def _update_view_block(self, view_text, view_name, view_cfg):
        span = _find_block_span(view_text, rf'\bview\s+"{re.escape(view_name)}"\s*\{{')
        if not span:
            return view_text

        body = view_text[span[2]:span[3]]
        body = _remove_top_level_directive(body, r'[ \t]*\brecursion\s+[^;]+;\s*\n?')
        body = _remove_top_level_directive(body, r'[ \t]*\bforwarders\s*\{[^}]*\}\s*;\s*\n?')
        body = _remove_top_level_directive(body, r'[ \t]*\bforward\s+[^;]+;\s*\n?')
        body = _remove_top_level_directive(body, r'[ \t]*\ballow-query\s*\{[^}]*\}\s*;\s*\n?')

        directives = [f'    recursion {"yes" if view_cfg["recursion"] else "no"};']
        if view_cfg["allow_query"]:
            aq_str = '; '.join(view_cfg["allow_query"]) + ';'
            directives.append(f'    allow-query {{ {aq_str} }};')
        if view_cfg["forwarders"]:
            fwd_str = '; '.join(view_cfg["forwarders"]) + ';'
            directives.append(f'    forwarders {{ {fwd_str} }};')
            directives.append(f'    forward {view_cfg["forward_mode"]};')
        insert_block = '\n'.join(directives) + '\n'

        mc_match = re.search(r'[ \t]*\bmatch-clients\s*\{[^}]*\}\s*;\s*\n?', body, re.DOTALL)
        if mc_match:
            pos = mc_match.end()
            new_body = body[:pos] + insert_block + body[pos:]
        else:
            new_body = '\n' + insert_block + body.lstrip('\n')

        return view_text[:span[2]] + new_body + view_text[span[3]:]

    def _clean_view_payload(self, raw, default_recursion):
        forwarders = [_clean_item(x) for x in (raw.get('forwarders') or []) if _clean_item(x)]
        forward_mode = str(raw.get('forward_mode', 'first')).strip().lower()
        if forward_mode not in ('first', 'only'):
            return None, "Invalid forward_mode (must be 'first' or 'only')"
        allow_query = [_clean_item(x) for x in (raw.get('allow_query') or []) if _clean_item(x)]
        return {
            "recursion": bool(raw.get('recursion', default_recursion)),
            "forwarders": forwarders,
            "forward_mode": forward_mode,
            "allow_query": allow_query
        }, None

    def save_settings(self, payload, validate=True, reconfig=True):
        raw_global = payload.get('global') if isinstance(payload.get('global'), dict) else payload

        forwarders = [_clean_item(x) for x in (raw_global.get('forwarders') or []) if _clean_item(x)]
        forward_mode = str(raw_global.get('forward_mode', 'first')).strip().lower()
        if forward_mode not in ('first', 'only'):
            return {"success": False, "error": "Invalid global forward_mode"}, 400

        recursion = bool(raw_global.get('recursion', True))
        dnssec_validation = str(raw_global.get('dnssec_validation', 'auto')).strip().lower()
        if dnssec_validation not in ('auto', 'yes', 'no'):
            return {"success": False, "error": "Invalid dnssec_validation"}, 400

        allow_query = [_clean_item(x) for x in (raw_global.get('allow_query') or ['any']) if _clean_item(x)]
        if not allow_query:
            return {"success": False, "error": "Global allow_query cannot be empty"}, 400

        minimal_responses = bool(raw_global.get('minimal_responses', False))
        listen_on = [_clean_item(x) for x in (raw_global.get('listen_on') or ['any']) if _clean_item(x)] or ['any']
        listen_on_v6 = [_clean_item(x) for x in (raw_global.get('listen_on_v6') or ['any']) if _clean_item(x)] or ['any']
        max_cache_size = _clean_item(raw_global.get('max_cache_size', 'default')) or 'default'

        cleaned_global = {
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

        internal_cfg = None
        internal_nets = None
        external_cfg = None

        if Config.IS_MASTER:
            if isinstance(payload.get('internal'), dict):
                raw_int = payload['internal']
                internal_cfg, err = self._clean_view_payload(raw_int, True)
                if err:
                    return {"success": False, "error": f"Internal view: {err}"}, 400
                if 'internal_nets' in raw_int:
                    internal_nets = [_clean_item(x) for x in (raw_int.get('internal_nets') or []) if _clean_item(x)]
                    if not internal_nets:
                        return {"success": False, "error": "internal_nets cannot be empty on master"}, 400

            if isinstance(payload.get('external'), dict):
                external_cfg, err = self._clean_view_payload(payload['external'], False)
                if err:
                    return {"success": False, "error": f"External view: {err}"}, 400

        prev_options = self._read_text(self.options_path)
        prev_view = self._read_text(self.view_path)

        self._save_backup('named.conf.options', prev_options)
        new_options = self._render_options(cleaned_global, prev_options)

        new_view = prev_view
        view_updated = False
        if Config.IS_MASTER and prev_view:
            if internal_nets is not None:
                new_view = self._update_internal_nets(new_view, internal_nets)
            if internal_cfg is not None:
                new_view = self._update_view_block(new_view, 'internal', internal_cfg)
            if external_cfg is not None:
                new_view = self._update_view_block(new_view, 'external', external_cfg)
            if new_view != prev_view:
                self._save_backup('named.conf.view', prev_view)
                view_updated = True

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
