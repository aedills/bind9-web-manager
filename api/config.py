import os

class Config:
    DOMAIN_NAME = os.environ.get('DOMAIN_NAME', 'contoh.com').rstrip('.')
    DOMAIN_ORIGIN = f"{DOMAIN_NAME}."
    TZ = os.environ.get('TZ', 'UTC')

    BIND_CONF_DIR = os.environ.get('BIND_CONF_DIR', '/etc/bind')
    CONFIG_BACKUP_DIR = os.environ.get('CONFIG_BACKUP_DIR', '/tmp/bind-backups')
    NAMED_CONF = os.environ.get('NAMED_CONF', os.path.join(BIND_CONF_DIR, 'named.conf'))
    RNDC_KEY = os.environ.get('RNDC_KEY', os.path.join(BIND_CONF_DIR, 'rndc.key'))
    RNDC_HOST = os.environ.get('RNDC_HOST', 'host.docker.internal')
    RNDC_PORT = os.environ.get('RNDC_PORT', '953')
    AUTO_RELOAD_ON_CHANGE = os.environ.get('AUTO_RELOAD_ON_CHANGE', 'true').lower() == 'true'

    INTERNAL_RECORD_DB = os.environ.get('INTERNAL_RECORD_DB', '/data/bind/db.internal')
    EXTERNAL_RECORD_DB = os.environ.get('EXTERNAL_RECORD_DB', '/data/bind/db.external')

    INTERNAL_REVERSE_RECORD_DB = os.environ.get('INTERNAL_REVERSE_RECORD_DB', '/data/bind/db.ptr.internal')
    EXTERNAL_REVERSE_RECORD_DB = os.environ.get('EXTERNAL_REVERSE_RECORD_DB', '/data/bind/db.ptr.external')

    INTERNAL_REVERSE_ORIGIN = os.environ.get('INTERNAL_REVERSE_ORIGIN', '12.0.10.in-addr.arpa.')
    EXTERNAL_REVERSE_ORIGIN = os.environ.get('EXTERNAL_REVERSE_ORIGIN', '113.0.203.in-addr.arpa.')

    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'change-me-in-production')
    ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
    ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')
