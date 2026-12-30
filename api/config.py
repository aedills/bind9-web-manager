import os

VALID_ROLES = ('primary', 'node-internal', 'node-external')

ROLE_ALIASES = {
    'master': 'primary',
    'slave-internal': 'node-internal',
    'slave-external': 'node-external',
}

def _resolve_role():
    raw = os.environ.get('BIND_ROLE', 'primary').strip().lower()
    mapped = ROLE_ALIASES.get(raw, raw)
    return mapped if mapped in VALID_ROLES else 'primary'

def _allowed_views(role):
    if role == 'node-internal':
        return ['internal']
    if role == 'node-external':
        return ['external']
    return ['internal', 'external']

class Config:
    BIND_ROLE = _resolve_role()
    IS_PRIMARY = BIND_ROLE == 'primary'
    IS_NODE = BIND_ROLE in ('node-internal', 'node-external')
    IS_MASTER = IS_PRIMARY
    IS_SLAVE = IS_NODE
    ALLOWED_VIEWS = _allowed_views(BIND_ROLE)

    DOMAIN_NAME = os.environ.get('DOMAIN_NAME', 'contoh.com').rstrip('.')
    DOMAIN_ORIGIN = f"{DOMAIN_NAME}."
    TZ = os.environ.get('TZ', 'UTC')

    PRIMARY_IP = os.environ.get('PRIMARY_IP', os.environ.get('MASTER_IP', '')).strip()
    PRIMARY_API_URL = os.environ.get('PRIMARY_API_URL', '').strip().rstrip('/')
    NODE_NAME = os.environ.get('NODE_NAME', '').strip()
    NODE_IP = os.environ.get('NODE_IP', '').strip()
    CLUSTER_TOKEN = os.environ.get('CLUSTER_TOKEN', '').strip()

    DEFAULT_INTERNAL_NETS = ['127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']

    TSIG_KEY_NAME = os.environ.get('TSIG_KEY_NAME', '').strip()
    TSIG_SECRET = os.environ.get('TSIG_SECRET', '').strip()
    RNDC_SECRET = os.environ.get('RNDC_SECRET', 'c2VjcmV0LWtleS1mb3ItbG9jYWwtZGV2LW9ubHk=').strip()

    AUTO_GENERATE_CONFIG = os.environ.get('AUTO_GENERATE_CONFIG', 'true').lower() == 'true'
    FORCE_REGENERATE_CONFIG = os.environ.get('FORCE_REGENERATE_CONFIG', 'false').lower() == 'true'

    BIND_CONF_DIR = os.environ.get('BIND_CONF_DIR', '/etc/bind')
    BIND_DATA_DIR = os.environ.get('BIND_DATA_DIR', '/data/bind')
    CONFIG_BACKUP_DIR = os.environ.get('CONFIG_BACKUP_DIR', '/tmp/bind-backups')
    NAMED_CONF = os.environ.get('NAMED_CONF', os.path.join(BIND_CONF_DIR, 'named.conf'))
    RNDC_KEY = os.environ.get('RNDC_KEY', os.path.join(BIND_CONF_DIR, 'rndc.key'))
    TSIG_KEY = os.environ.get('TSIG_KEY', os.path.join(BIND_CONF_DIR, 'tsig.key'))
    NODES_STATE_FILE = os.environ.get('NODES_STATE_FILE', os.path.join(BIND_DATA_DIR, 'nodes.json'))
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
