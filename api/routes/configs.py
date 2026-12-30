from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.utils.config_manager import ConfigManager
from api.utils.config_generator import ConfigGenerator, register_with_primary
from api.utils.bind_controller import BindController
from api.config import Config

configs_bp = Blueprint('configs', __name__)

@configs_bp.route('/files', methods=['GET'])
@jwt_required()
def list_config_files():
    manager = ConfigManager()
    return jsonify(manager.list_files()), 200

@configs_bp.route('/file/<filename>', methods=['GET'])
@jwt_required()
def get_config_file(filename):
    manager = ConfigManager()
    data, error = manager.read_file(filename)
    if error:
        return jsonify({"error": error}), 404
    return jsonify(data), 200

@configs_bp.route('/file/<filename>', methods=['PUT', 'POST'])
@jwt_required()
def update_config_file(filename):
    payload = request.get_json(silent=True) or {}
    if 'content' not in payload or not isinstance(payload['content'], str):
        return jsonify({"success": False, "error": "Missing content field"}), 400

    validate = bool(payload.get('validate', True))
    reconfig = bool(payload.get('reconfig', False))

    manager = ConfigManager()
    result, status_code = manager.write_file(
        filename,
        payload['content'],
        validate=validate,
        reconfig=reconfig
    )
    return jsonify(result), status_code

@configs_bp.route('/validate', methods=['POST'])
@jwt_required()
def validate_config():
    result = BindController().check_conf()
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code

@configs_bp.route('/regenerate', methods=['POST'])
@jwt_required()
def regenerate_config():
    payload = request.get_json(silent=True) or {}
    reconfig = bool(payload.get('reconfig', True))
    validate = bool(payload.get('validate', True))

    overrides = None
    if Config.IS_NODE and Config.PRIMARY_API_URL and Config.CLUSTER_TOKEN:
        join_cfg, err = register_with_primary(retries=2, delay=1)
        if err:
            return jsonify({"success": False, "error": f"Primary registration failed: {err}"}), 502
        overrides = join_cfg

    result = ConfigGenerator(overrides=overrides).generate_all(force=True, validate=validate, reconfig=reconfig)
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code
