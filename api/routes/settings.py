from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.utils.settings_manager import SettingsManager

settings_bp = Blueprint('settings', __name__)

@settings_bp.route('', methods=['GET'])
@jwt_required()
def get_settings():
    manager = SettingsManager()
    return jsonify(manager.get_settings()), 200

@settings_bp.route('', methods=['PUT', 'POST'])
@jwt_required()
def update_settings():
    payload = request.get_json(silent=True) or {}
    validate = bool(payload.get('validate', True))
    reconfig = bool(payload.get('reconfig', True))

    manager = SettingsManager()
    result, status_code = manager.save_settings(payload, validate=validate, reconfig=reconfig)
    return jsonify(result), status_code
