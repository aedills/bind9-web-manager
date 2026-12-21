import os

class Config:
    DOMAIN_NAME = os.environ.get('DOMAIN_NAME', 'contoh.com').rstrip('.')
    DOMAIN_ORIGIN = f"{DOMAIN_NAME}."
    BIND_DATA_DIR = os.environ.get('BIND_DATA_DIR', '/data/bind')
    TZ = os.environ.get('TZ', 'UTC')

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

    INTERNAL_REVERSE_ORIGIN = os.environ.get('INTERNAL_REVERSE_ORIGIN', '12.0.10.in-addr.arpa.')
    EXTERNAL_REVERSE_ORIGIN = os.environ.get('EXTERNAL_REVERSE_ORIGIN', '113.0.203.in-addr.arpa.')

    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'THE-POWER-OF-THE-UNIVERSE')
    ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
    ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')
