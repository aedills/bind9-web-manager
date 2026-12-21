from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.utils.bind_controller import BindController
from api.config import Config

service_bp = Blueprint('service', __name__)

@service_bp.route('/status', methods=['GET'])
@jwt_required()
def service_status():
    controller = BindController()
    result = controller.status()
    status_code = 200 if result["success"] else 500
    return jsonify(result), status_code

@service_bp.route('/reload', methods=['POST'])
@jwt_required()
def service_reload():
    data = request.get_json(silent=True) or {}
    zone = data.get('zone')
    view = data.get('view')
    if view and view not in ['internal', 'external']:
        return jsonify({"success": False, "error": "Invalid view"}), 400

    controller = BindController()
    result = controller.reload(zone=zone, view=view)
    status_code = 200 if result["success"] else 500
    return jsonify(result), status_code

@service_bp.route('/reconfig', methods=['POST'])
@jwt_required()
def service_reconfig():
    controller = BindController()
    result = controller.reconfig()
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code

@service_bp.route('/flush', methods=['POST'])
@jwt_required()
def service_flush():
    controller = BindController()
    result = controller.flush()
    status_code = 200 if result["success"] else 500
    return jsonify(result), status_code

@service_bp.route('/check-conf', methods=['POST'])
@jwt_required()
def check_conf():
    controller = BindController()
    result = controller.check_conf()
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code

@service_bp.route('/check-zone', methods=['POST'])
@jwt_required()
def check_zone():
    data = request.get_json(silent=True) or {}
    view = data.get('view')
    reverse = bool(data.get('reverse', False))

    if view not in ['internal', 'external']:
        return jsonify({"success": False, "error": "Invalid view"}), 400

    if reverse:
        zone_name = Config.INTERNAL_REVERSE_ORIGIN if view == 'internal' else Config.EXTERNAL_REVERSE_ORIGIN
        file_path = Config.INTERNAL_REVERSE_RECORD_DB if view == 'internal' else Config.EXTERNAL_REVERSE_RECORD_DB
    else:
        zone_name = Config.DOMAIN_ORIGIN
        file_path = Config.INTERNAL_RECORD_DB if view == 'internal' else Config.EXTERNAL_RECORD_DB

    controller = BindController()
    result = controller.check_zone(zone_name, file_path)
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code
