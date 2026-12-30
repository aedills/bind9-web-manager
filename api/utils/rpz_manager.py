import os
import re
import json
import ipaddress
import datetime
import urllib.request
from api.config import Config
from api.utils.bind_controller import BindController

DOMAIN_REGEX = re.compile(r'^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$')

DEFAULT_FEEDS = [
    {
        "id": "peter-lowe",
        "name": "Peter Lowe Ad & Tracking List",
        "url": "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=hosts&showintro=0&mimetype=plaintext",
        "enabled": True,
        "custom": False
    },
    {
        "id": "oisd-small",
        "name": "OISD Small (Low False Positives)",
        "url": "https://small.oisd.nl/domainswild2",
        "enabled": False,
        "custom": False
    },
    {
        "id": "stevenblack",
        "name": "StevenBlack Unified (Adware + Malware)",
        "url": "https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts",
        "enabled": False,
        "custom": False
    }
]

def normalize_domain(raw):
    if not raw:
        return ""
    d = str(raw).strip().lower()
    d = re.sub(r'^https?://', '', d)
    d = d.split('/')[0].split(':')[0]
    d = d.lstrip('*.').rstrip('.')
    return d if DOMAIN_REGEX.match(d) else ""

def parse_feed_text(text):
    domains = set()
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith('#') or line.startswith('!'):
            continue
        line = line.split('#', 1)[0].strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) >= 2 and parts[0] in ('0.0.0.0', '127.0.0.1', '::', '::1'):
            candidate = parts[1]
        elif len(parts) == 1:
            candidate = parts[0]
        else:
            continue
        candidate = candidate.strip().lower()
        if candidate in ('localhost', 'localhost.localdomain', 'local', 'broadcasthost', 'ip6-localhost', 'ip6-loopback'):
            continue
        if candidate.startswith('||') and candidate.endswith('^'):
            candidate = candidate[2:-1]
        cleaned = normalize_domain(candidate)
        if cleaned:
            domains.add(cleaned)
    return sorted(domains)

class RpzManager:
    def __init__(self):
        self.state_path = Config.RPZ_STATE_FILE
        self.allow_db = Config.RPZ_ALLOW_DB
        self.custom_db = Config.RPZ_CUSTOM_DB
        self.ads_db = Config.RPZ_ADS_DB
        self.ads_cache_path = os.path.join(Config.BIND_DATA_DIR, 'rpz_ads_domains.txt')

    def _default_state(self):
        return {
            "custom_enabled": False,
            "ads_enabled": False,
            "default_action": "nxdomain",
            "default_target": "",
            "custom_rules": [],
            "whitelist": [],
            "ads_feeds": [dict(f) for f in DEFAULT_FEEDS],
            "ads_domain_count": 0,
            "ads_last_sync": None
        }

    def _next_serial(self, zone_path):
        tz = datetime.timezone.utc if Config.TZ.upper() == 'UTC' else None
        today = datetime.datetime.now(tz).strftime("%Y%m%d")
        default_serial = int(f"{today}01")
        if not os.path.exists(zone_path):
            return default_serial
        try:
            with open(zone_path, 'r', encoding='utf-8') as f:
                head = f.read(1024)
            match = re.search(r'\bSOA\s+\S+\s+\S+\s+(\d{8,12})\b', head)
            if match:
                current = int(match.group(1))
                if current >= default_serial:
                    return current + 1
        except Exception:
            pass
        return default_serial

    def _load_state(self):
        if Config.IS_SLAVE:
            return self._load_slave_state()
        if not os.path.exists(self.state_path):
            return self._default_state()
        try:
            with open(self.state_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            base = self._default_state()
            base.update(data)
            return base
        except Exception:
            return self._default_state()

    def _save_state(self, state):
        os.makedirs(os.path.dirname(self.state_path), exist_ok=True)
        with open(self.state_path, 'w', encoding='utf-8') as f:
            json.dump(state, f, indent=2)

    def _add_parsed_rule(self, rules, name_str, rtype, target, is_whitelist):
        name_str = name_str.lower().rstrip('.')
        if not name_str or name_str == '@':
            return
        is_wild = name_str.startswith('*.')
        domain = name_str[2:] if is_wild else name_str
        if not domain:
            return
        if is_whitelist:
            if rtype == 'CNAME' and 'rpz-passthru' in target.lower():
                entry = rules.setdefault(domain, {"domain": domain, "include_subdomains": False})
                if is_wild:
                    entry["include_subdomains"] = True
        else:
            if rtype == 'CNAME' and target == '.':
                action, tgt = 'nxdomain', ''
            elif rtype == 'A':
                action, tgt = 'redirect_ip', target
            elif rtype == 'CNAME':
                action, tgt = 'redirect_domain', target
            else:
                return
            entry = rules.setdefault(domain, {
                "domain": domain,
                "include_subdomains": False,
                "action": action,
                "target": tgt
            })
            if is_wild:
                entry["include_subdomains"] = True

    def _parse_rpz_zone_rules(self, zone_path, zone_name, is_whitelist=False):
        if not os.path.exists(zone_path):
            return []
        rules = {}
        try:
            import dns.zone
            import dns.rdatatype
            zone = dns.zone.from_file(zone_path, f"{zone_name}.", relativize=True)
            for name, node in zone.nodes.items():
                for rdataset in node.rdatasets:
                    rtype = dns.rdatatype.to_text(rdataset.rdtype)
                    if rtype in ('SOA', 'NS'):
                        continue
                    for rdata in rdataset:
                        self._add_parsed_rule(rules, str(name), rtype, rdata.to_text(), is_whitelist)
            return sorted(rules.values(), key=lambda x: x["domain"])
        except ImportError:
            pass
        except Exception as e:
            print(f"WARN: dnspython RPZ parse failed for {zone_path}: {e}")

        try:
            with open(zone_path, 'r', encoding='utf-8') as f:
                for line in f:
                    s = line.split(';', 1)[0].strip()
                    if not s or s.startswith('$'):
                        continue
                    parts = s.split()
                    if len(parts) < 3:
                        continue
                    name = parts[0].lower()
                    if name in ('@', f'{zone_name}.', zone_name):
                        continue
                    rest = [p for p in parts[1:] if not p.isdigit() and p.upper() != 'IN']
                    if len(rest) < 2:
                        continue
                    rtype, target = rest[0].upper(), rest[1]
                    if rtype in ('SOA', 'NS'):
                        continue
                    suffix = f'.{zone_name}.'
                    if name.endswith(suffix):
                        name = name[:-len(suffix)]
                    self._add_parsed_rule(rules, name, rtype, target, is_whitelist)
        except Exception:
            return []
        return sorted(rules.values(), key=lambda x: x["domain"])

    def _count_ads_zone(self):
        if not os.path.exists(self.ads_db):
            return 0
        count = 0
        pattern = re.compile(r'\bCNAME\s+\.(?:\s|$)')
        try:
            with open(self.ads_db, 'r', encoding='utf-8') as f:
                for line in f:
                    if pattern.search(line):
                        count += 1
        except Exception:
            return 0
        return count

    def _load_slave_state(self):
        custom_rules = self._parse_rpz_zone_rules(self.custom_db, 'rpz.custom', is_whitelist=False)
        whitelist = self._parse_rpz_zone_rules(self.allow_db, 'rpz.allow', is_whitelist=True)
        ads_count = self._count_ads_zone()
        return {
            "custom_enabled": len(custom_rules) > 0,
            "ads_enabled": ads_count > 0,
            "default_action": "nxdomain",
            "default_target": "",
            "custom_rules": custom_rules,
            "whitelist": whitelist,
            "ads_feeds": [],
            "ads_domain_count": ads_count,
            "ads_last_sync": None
        }

    def get_status(self):
        state = self._load_state()
        return {
            "role": Config.BIND_ROLE,
            "read_only": Config.IS_SLAVE,
            "custom_enabled": state["custom_enabled"],
            "ads_enabled": state["ads_enabled"],
            "default_action": state["default_action"],
            "default_target": state["default_target"],
            "custom_rules": state["custom_rules"],
            "whitelist": state["whitelist"],
            "ads_feeds": state["ads_feeds"],
            "ads_domain_count": state["ads_domain_count"],
            "ads_last_sync": state["ads_last_sync"]
        }

    def _write_rpz_zone(self, zone_path, zone_name, record_lines):
        serial = self._next_serial(zone_path)
        header = [
            '$TTL 300',
            f'@ IN SOA localhost. root.localhost. {serial} 3600 600 86400 300',
            '@ IN NS localhost.'
        ]
        os.makedirs(os.path.dirname(zone_path), exist_ok=True)
        with open(zone_path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(header + record_lines) + '\n')

        if Config.AUTO_RELOAD_ON_CHANGE:
            res = BindController().reload(zone=zone_name, view='internal' if Config.IS_MASTER else None)
            if not res["success"]:
                print(f"WARN: RPZ reload failed for {zone_name}: {res['error']}")
            return res
        return None

    def _resolve_rule_rdata(self, action, target, state):
        eff_action = state["default_action"] if action == 'default' else action
        eff_target = state["default_target"] if action == 'default' else target
        if eff_action == 'redirect_ip' and eff_target:
            return f'IN A {eff_target}'
        if eff_action == 'redirect_domain' and eff_target:
            fqdn = eff_target if eff_target.endswith('.') else f'{eff_target}.'
            return f'IN CNAME {fqdn}'
        return 'IN CNAME .'

    def _rebuild_allow_zone(self, state):
        lines = []
        if state["custom_enabled"] or state["ads_enabled"]:
            for item in state["whitelist"]:
                d = item["domain"]
                lines.append(f'{d} IN CNAME rpz-passthru.')
                if item.get("include_subdomains", True):
                    lines.append(f'*.{d} IN CNAME rpz-passthru.')
        return self._write_rpz_zone(self.allow_db, 'rpz.allow', lines)

    def _rebuild_custom_zone(self, state):
        lines = []
        if state["custom_enabled"]:
            for rule in state["custom_rules"]:
                d = rule["domain"]
                rdata = self._resolve_rule_rdata(rule.get("action", "default"), rule.get("target", ""), state)
                lines.append(f'{d} {rdata}')
                if rule.get("include_subdomains", True):
                    lines.append(f'*.{d} {rdata}')
        return self._write_rpz_zone(self.custom_db, 'rpz.custom', lines)

    def _rebuild_ads_zone(self, state, domains=None):
        if domains is None and os.path.exists(self.ads_cache_path):
            with open(self.ads_cache_path, 'r', encoding='utf-8') as f:
                domains = [line.strip() for line in f if line.strip()]
        domains = domains or []
        lines = [f'{d} IN CNAME .' for d in domains] if state["ads_enabled"] else []
        return self._write_rpz_zone(self.ads_db, 'rpz.ads', lines)

    def _validate_action_target(self, action, target):
        if action not in ('default', 'nxdomain', 'redirect_ip', 'redirect_domain'):
            return "Invalid block action"
        if action == 'redirect_ip':
            try:
                ipaddress.IPv4Address(target)
            except Exception:
                return "Invalid IPv4 address for redirect_ip"
        if action == 'redirect_domain':
            cleaned = normalize_domain(target)
            if not cleaned:
                return "Invalid domain name for redirect_domain"
        return None

    def update_settings(self, payload):
        state = self._load_state()
        custom_enabled = bool(payload.get('custom_enabled', state['custom_enabled']))
        ads_enabled = bool(payload.get('ads_enabled', state['ads_enabled']))
        default_action = str(payload.get('default_action', state['default_action'])).strip().lower()
        default_target = str(payload.get('default_target', state['default_target'])).strip()

        if default_action == 'default':
            default_action = 'nxdomain'
        err = self._validate_action_target(default_action, default_target)
        if err:
            return {"success": False, "error": err}, 400
        if default_action == 'redirect_domain':
            default_target = f"{normalize_domain(default_target)}."
        elif default_action == 'nxdomain':
            default_target = ""

        state["custom_enabled"] = custom_enabled
        state["ads_enabled"] = ads_enabled
        state["default_action"] = default_action
        state["default_target"] = default_target
        self._save_state(state)

        self._rebuild_allow_zone(state)
        self._rebuild_custom_zone(state)
        self._rebuild_ads_zone(state)

        return {"success": True, "status": self.get_status()}, 200

    def add_custom_rules(self, payload):
        state = self._load_state()
        raw_domains = payload.get('domains')
        if raw_domains is None:
            raw_domains = [payload.get('domain', '')]
        if isinstance(raw_domains, str):
            raw_domains = re.split(r'[\s,;]+', raw_domains)

        include_subdomains = bool(payload.get('include_subdomains', True))
        action = str(payload.get('action', 'default')).strip().lower()
        target = str(payload.get('target', '')).strip()

        err = self._validate_action_target(action, target)
        if err:
            return {"success": False, "error": err}, 400
        if action == 'redirect_domain':
            target = f"{normalize_domain(target)}."
        elif action in ('default', 'nxdomain'):
            target = ""

        existing = {r['domain']: r for r in state['custom_rules']}
        added = []
        invalid = []

        for raw in raw_domains:
            if not str(raw).strip():
                continue
            cleaned = normalize_domain(raw)
            if not cleaned:
                invalid.append(str(raw).strip())
                continue
            existing[cleaned] = {
                "domain": cleaned,
                "include_subdomains": include_subdomains,
                "action": action,
                "target": target
            }
            added.append(cleaned)

        if not added:
            return {"success": False, "error": "No valid domain names provided", "invalid": invalid}, 400

        state['custom_rules'] = sorted(existing.values(), key=lambda x: x['domain'])
        self._save_state(state)
        self._rebuild_custom_zone(state)
        return {
            "success": True,
            "added": added,
            "invalid": invalid,
            "status": self.get_status()
        }, 200

    def delete_custom_rule(self, domain):
        cleaned = normalize_domain(domain) or str(domain).strip().lower()
        state = self._load_state()
        before = len(state['custom_rules'])
        state['custom_rules'] = [r for r in state['custom_rules'] if r['domain'] != cleaned]
        if len(state['custom_rules']) == before:
            return {"success": False, "error": "Domain not found"}, 404
        self._save_state(state)
        self._rebuild_custom_zone(state)
        return {"success": True, "status": self.get_status()}, 200

    def add_whitelist(self, payload):
        state = self._load_state()
        raw_domains = payload.get('domains')
        if raw_domains is None:
            raw_domains = [payload.get('domain', '')]
        if isinstance(raw_domains, str):
            raw_domains = re.split(r'[\s,;]+', raw_domains)

        include_subdomains = bool(payload.get('include_subdomains', True))
        existing = {w['domain']: w for w in state['whitelist']}
        added = []
        invalid = []

        for raw in raw_domains:
            if not str(raw).strip():
                continue
            cleaned = normalize_domain(raw)
            if not cleaned:
                invalid.append(str(raw).strip())
                continue
            existing[cleaned] = {
                "domain": cleaned,
                "include_subdomains": include_subdomains
            }
            added.append(cleaned)

        if not added:
            return {"success": False, "error": "No valid domain names provided", "invalid": invalid}, 400

        state['whitelist'] = sorted(existing.values(), key=lambda x: x['domain'])
        self._save_state(state)
        self._rebuild_allow_zone(state)
        return {
            "success": True,
            "added": added,
            "invalid": invalid,
            "status": self.get_status()
        }, 200

    def delete_whitelist(self, domain):
        cleaned = normalize_domain(domain) or str(domain).strip().lower()
        state = self._load_state()
        before = len(state['whitelist'])
        state['whitelist'] = [w for w in state['whitelist'] if w['domain'] != cleaned]
        if len(state['whitelist']) == before:
            return {"success": False, "error": "Domain not found"}, 404
        self._save_state(state)
        self._rebuild_allow_zone(state)
        return {"success": True, "status": self.get_status()}, 200

    def update_feeds(self, feeds):
        if not isinstance(feeds, list):
            return {"success": False, "error": "feeds must be a list"}, 400
        cleaned = []
        for idx, item in enumerate(feeds):
            url = str(item.get('url', '')).strip()
            name = str(item.get('name', '')).strip() or f"Custom Feed {idx + 1}"
            if not (url.startswith('http://') or url.startswith('https://')):
                return {"success": False, "error": f"Invalid feed URL: {url}"}, 400
            fid = str(item.get('id', '')).strip() or f"custom-{idx + 1}"
            cleaned.append({
                "id": fid,
                "name": name,
                "url": url,
                "enabled": bool(item.get('enabled', True)),
                "custom": bool(item.get('custom', True))
            })
        state = self._load_state()
        state['ads_feeds'] = cleaned
        self._save_state(state)
        return {"success": True, "status": self.get_status()}, 200

    def sync_ads_feeds(self):
        state = self._load_state()
        enabled_feeds = [f for f in state['ads_feeds'] if f.get('enabled')]
        all_domains = set()
        errors = []

        for feed in enabled_feeds:
            try:
                req = urllib.request.Request(
                    feed['url'],
                    headers={'User-Agent': 'Bind9-Web-Manager/2.0'}
                )
                with urllib.request.urlopen(req, timeout=20) as resp:
                    text = resp.read().decode('utf-8', errors='ignore')
                parsed = parse_feed_text(text)
                all_domains.update(parsed)
            except Exception as e:
                errors.append(f"{feed['name']}: {str(e)}")

        sorted_domains = sorted(all_domains)
        os.makedirs(os.path.dirname(self.ads_cache_path), exist_ok=True)
        with open(self.ads_cache_path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(sorted_domains) + ('\n' if sorted_domains else ''))

        state['ads_domain_count'] = len(sorted_domains)
        state['ads_last_sync'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        self._save_state(state)

        self._rebuild_ads_zone(state, domains=sorted_domains)
        return {
            "success": True,
            "domain_count": len(sorted_domains),
            "errors": errors,
            "status": self.get_status()
        }, 200

    def retransfer_all(self):
        controller = BindController()
        results = {}
        for z in ('rpz.allow', 'rpz.custom', 'rpz.ads'):
            results[z] = controller.retransfer(z, view=None)
        ok = all(r['success'] for r in results.values())
        return {"success": ok, "results": results}, (200 if ok else 500)
