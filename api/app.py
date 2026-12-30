from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from api.routes.records import records_bp
from api.routes.auth import auth_bp
from api.routes.service import service_bp
from api.routes.configs import configs_bp
from api.routes.settings import settings_bp
from api.routes.rpz import rpz_bp
from api.routes.nodes import nodes_bp
from api.config import Config

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app)
    JWTManager(app)

    app.register_blueprint(records_bp, url_prefix='/api/record')
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(service_bp, url_prefix='/api/service')
    app.register_blueprint(configs_bp, url_prefix='/api/config')
    app.register_blueprint(settings_bp, url_prefix='/api/settings')
    app.register_blueprint(rpz_bp, url_prefix='/api/rpz')
    app.register_blueprint(nodes_bp, url_prefix='/api/nodes')

    return app

if __name__ == '__main__':
    app = create_app()
    app.run(host='0.0.0.0', port=5000, debug=True)
