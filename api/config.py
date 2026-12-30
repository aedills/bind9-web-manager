import os

VALID_ROLES = ('master', 'slave-internal', 'slave-external')

def _resolve_role():
    role = os.environ.get('BIND_ROLE', 'master').strip().lower()
    return role if role in VALID_ROLES else 'master'

def _allowed_views(role):
    if role == 'slave-internal':
        return ['internal']
    if role == 'slave-external':
        return ['external']
    return ['internal', 'external']

class Config:
    BIND_ROLE = _resolve_role()
    IS_MASTER = BIND_ROLE == 'master'
    IS_SLAVE = BIND_ROLE in ('slave-internal', 'slave-external')
    ALLOWED_VIEWS = _allowed_views(BIND_ROLE)

    DOMAIN_NAME = os.environ.get('DOMAIN_NAME', 'contoh.com').rstrip('.')
    DOMAIN_ORIGIN = f"{DOMAIN_NAME}."
    TZ = os.environ.get('TZ', 'UTC')

    MASTER_IP = os.environ.get('MASTER_IP', '').strip()
    SLAVE_INTERNAL_IP = os.environ.get('SLAVE_INTERNAL_IP', '').strip()
    SLAVE_EXTERNAL_IP = os.environ.get('SLAVE_EXTERNAL_IP', '').strip()
    INTERNAL_NETS = os.environ.get(
        'INTERNAL_NETS',
        '127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16'
    ).strip()

    TSIG_INTERNAL_KEY_NAME = os.environ.get('TSIG_INTERNAL_KEY_NAME', 'internal-key').strip()
    TSIG_INTERNAL_SECRET = os.environ.get('TSIG_INTERNAL_SECRET', 'aW50ZXJuYWwtdHNpZy1rZXktZGV2LW9ubHk=').strip()
    TSIG_EXTERNAL_KEY_NAME = os.environ.get('TSIG_EXTERNAL_KEY_NAME', 'external-key').strip()
    TSIG_EXTERNAL_SECRET = os.environ.get('TSIG_EXTERNAL_SECRET', 'ZXh0ZXJuYWwtdHNpZy1rZXktZGV2LW9ubHk=').strip()
    RNDC_SECRET = os.environ.get('RNDC_SECRET', 'c2VjcmV0LWtleS1mb3ItbG9jYWwtZGV2LW9ubHk=').strip()

    AUTO_GENERATE_CONFIG = os.environ.get('AUTO_GENERATE_CONFIG', 'true').lower() == 'true'
    FORCE_REGENERATE_CONFIG = os.environ.get('FORCE_REGENERATE_CONFIG', 'false').lower() == 'true'

    BIND_CONF_DIR = os.environ.get('BIND_CONF_DIR', '/etc/bind')
    BIND_DATA_DIR = os.environ.get('BIND_DATA_DIR', '/data/bind')
    CONFIG_BACKUP_DIR = os.environ.get('CONFIG_BACKUP_DIR', '/tmp/bind-backups')
    NAMED_CONF = os.environ.get('NAMED_CONF', os.path.join(BIND_CONF_DIR, 'named.conf'))
    RNDC_KEY = os.environ.get('RNDC_KEY', os.path.join(BIND_CONF_DIR, 'rndc.key'))
    TSIG_KEY = os.environ.get('TSIG_KEY', os.path.join(BIND_CONF_DIR, 'tsig.key'))
    RNDC_HOST = os.environ.get('RNDC_HOST', 'host.docker.internal')
    RNDC_PORT = os.environ.get('RNDC_PORT', '953')
    AUTO_RELOAD_ON_CHANGE = os.environ.get('AUTO_RELOAD_ON_CHANGE', 'true').lower() == 'true'

    INTERNAL_RECORD_DB = os.environ.get(
        'INTERNAL_RECORD_DB',
        os.path.join(BIND_DATA_DIR, f'db.{DOMAIN_NAME}.internal')
    )
    EXTERNAL_RECORD_DB = os.environ.get(
        'EXTERNAL_RECORD_DB',
        os.path.join(BIND_DATA_DIR, f'db.{DOMAIN_NAME}.external')
    )

    INTERNAL_REVERSE_RECORD_DB = os.environ.get(
        'INTERNAL_REVERSE_RECORD_DB',
        os.path.join(BIND_DATA_DIR, 'db.ptr.internal')
    )
    EXTERNAL_REVERSE_RECORD_DB = os.environ.get(
        'EXTERNAL_REVERSE_RECORD_DB',
        os.path.join(BIND_DATA_DIR, 'db.ptr.external')
    )

    RPZ_ALLOW_DB = os.environ.get('RPZ_ALLOW_DB', os.path.join(BIND_DATA_DIR, 'db.rpz.allow'))
    RPZ_CUSTOM_DB = os.environ.get('RPZ_CUSTOM_DB', os.path.join(BIND_DATA_DIR, 'db.rpz.custom'))
    RPZ_ADS_DB = os.environ.get('RPZ_ADS_DB', os.path.join(BIND_DATA_DIR, 'db.rpz.ads'))
    RPZ_STATE_FILE = os.environ.get('RPZ_STATE_FILE', os.path.join(BIND_DATA_DIR, 'rpz_state.json'))

    INTERNAL_REVERSE_ORIGIN = os.environ.get('INTERNAL_REVERSE_ORIGIN', '12.0.10.in-addr.arpa.')
    EXTERNAL_REVERSE_ORIGIN = os.environ.get('EXTERNAL_REVERSE_ORIGIN', '113.0.203.in-addr.arpa.')

    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'change-me-in-production')
    ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
    ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')
