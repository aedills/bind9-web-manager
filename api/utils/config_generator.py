import os
import datetime
from api.config import Config
from api.utils.bind_controller import BindController

class ConfigGenerator:
    def __init__(self):
        self.role = Config.BIND_ROLE
        self.conf_dir = Config.BIND_CONF_DIR
        self.data_dir = Config.BIND_DATA_DIR
        self.backup_dir = Config.CONFIG_BACKUP_DIR
        self.domain = Config.DOMAIN_NAME
        self.origin = Config.DOMAIN_ORIGIN
        self.int_rev = Config.INTERNAL_REVERSE_ORIGIN.rstrip('.')
        self.ext_rev = Config.EXTERNAL_REVERSE_ORIGIN.rstrip('.')
        self.master_ip = Config.MASTER_IP or '127.0.0.1'
        self.slave_int_ip = Config.SLAVE_INTERNAL_IP
        self.slave_ext_ip = Config.SLAVE_EXTERNAL_IP
        self.internal_nets = [n.strip() for n in Config.INTERNAL_NETS.split(',') if n.strip()]
        self.int_key = Config.TSIG_INTERNAL_KEY_NAME
        self.int_secret = Config.TSIG_INTERNAL_SECRET
        self.ext_key = Config.TSIG_EXTERNAL_KEY_NAME
        self.ext_secret = Config.TSIG_EXTERNAL_SECRET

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
        blocks = []
        if self.role in ('master', 'slave-internal'):
            blocks.append(
                f'key "{self.int_key}" {{\n'
                f'    algorithm hmac-sha256;\n'
                f'    secret "{self.int_secret}";\n'
                f'}};\n'
            )
        if self.role in ('master', 'slave-external'):
            blocks.append(
                f'key "{self.ext_key}" {{\n'
                f'    algorithm hmac-sha256;\n'
                f'    secret "{self.ext_secret}";\n'
                f'}};\n'
            )
        return '\n'.join(blocks)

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
        if self.role == 'slave-internal':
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
        if self.role == 'slave-external':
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

    def render_view(self):
        if self.role == 'slave-internal':
            return (
                'include "/etc/bind/named.conf.default-zones";\n\n'
                f'zone "{self.domain}" {{\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.INTERNAL_RECORD_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.int_key}"; }};\n'
                '};\n\n'
                f'zone "{self.int_rev}" {{\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.INTERNAL_REVERSE_RECORD_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.int_key}"; }};\n'
                '};\n\n'
                'zone "rpz.allow" {\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_ALLOW_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.int_key}"; }};\n'
                '    allow-query { none; };\n'
                '};\n\n'
                'zone "rpz.custom" {\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_CUSTOM_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.int_key}"; }};\n'
                '    allow-query { none; };\n'
                '};\n\n'
                'zone "rpz.ads" {\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.RPZ_ADS_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.int_key}"; }};\n'
                '    allow-query { none; };\n'
                '};\n'
            )

        if self.role == 'slave-external':
            return (
                f'zone "{self.domain}" {{\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.EXTERNAL_RECORD_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.ext_key}"; }};\n'
                '};\n\n'
                f'zone "{self.ext_rev}" {{\n'
                '    type slave;\n'
                '    masterfile-format text;\n'
                f'    file "{Config.EXTERNAL_REVERSE_RECORD_DB}";\n'
                f'    masters {{ {self.master_ip} key "{self.ext_key}"; }};\n'
                '};\n'
            )

        acl_entries = '\n'.join(f'    {net};' for net in self.internal_nets)
        int_notify = f'    also-notify {{ {self.slave_int_ip} key "{self.int_key}"; }};\n' if self.slave_int_ip else ''
        ext_notify = f'    also-notify {{ {self.slave_ext_ip} key "{self.ext_key}"; }};\n' if self.slave_ext_ip else ''

        return (
            'acl "internal-nets" {\n'
            f'{acl_entries}\n'
            '};\n\n'
            'view "internal" {\n'
            f'    match-clients {{ !key "{self.ext_key}"; key "{self.int_key}"; internal-nets; }};\n'
            '    recursion yes;\n'
            f'    allow-transfer {{ key "{self.int_key}"; }};\n'
            f'{int_notify}'
            '    response-policy { zone "rpz.allow"; zone "rpz.custom"; zone "rpz.ads"; };\n\n'
            '    include "/etc/bind/named.conf.default-zones";\n\n'
            f'    zone "{self.domain}" {{\n'
            '        type master;\n'
            f'        file "{Config.INTERNAL_RECORD_DB}";\n'
            '    };\n\n'
            f'    zone "{self.int_rev}" {{\n'
            '        type master;\n'
            f'        file "{Config.INTERNAL_REVERSE_RECORD_DB}";\n'
            '    };\n\n'
            '    zone "rpz.allow" {\n'
            '        type master;\n'
            f'        file "{Config.RPZ_ALLOW_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n\n'
            '    zone "rpz.custom" {\n'
            '        type master;\n'
            f'        file "{Config.RPZ_CUSTOM_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n\n'
            '    zone "rpz.ads" {\n'
            '        type master;\n'
            f'        file "{Config.RPZ_ADS_DB}";\n'
            '        allow-query { none; };\n'
            '    };\n'
            '};\n\n'
            'view "external" {\n'
            f'    match-clients {{ !key "{self.int_key}"; key "{self.ext_key}"; any; }};\n'
            '    recursion no;\n'
            f'    allow-transfer {{ key "{self.ext_key}"; }};\n'
            f'{ext_notify}\n'
            f'    zone "{self.domain}" {{\n'
            '        type master;\n'
            f'        file "{Config.EXTERNAL_RECORD_DB}";\n'
            '    };\n\n'
            f'    zone "{self.ext_rev}" {{\n'
            '        type master;\n'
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

        if self.role != 'master':
            return []

        empty_rpz = self.render_empty_rpz_zone()
        zone_templates = {
            Config.INTERNAL_RECORD_DB: self.render_forward_zone(self.master_ip if self.master_ip != '127.0.0.1' else '10.0.12.10'),
            Config.EXTERNAL_RECORD_DB: self.render_forward_zone('203.0.113.10'),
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

            if not force and not is_empty:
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
        result = ConfigGenerator().generate_all(force=Config.FORCE_REGENERATE_CONFIG)
        print(
            f"bind-init ({result['role']}): written={result['written']} "
            f"skipped={result['skipped']} zones_created={result['zones_created']}"
        )
    else:
        print("bind-init: AUTO_GENERATE_CONFIG is disabled, skipping")
