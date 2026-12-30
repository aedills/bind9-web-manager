from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.utils.bind_controller import BindController
from api.config import Config

service_bp = Blueprint('service', __name__)

def _resolve_zone_target(view, reverse=False):
    if reverse:
        zone_name = Config.INTERNAL_REVERSE_ORIGIN if view == 'internal' else Config.EXTERNAL_REVERSE_ORIGIN
        file_path = Config.INTERNAL_REVERSE_RECORD_DB if view == 'internal' else Config.EXTERNAL_REVERSE_RECORD_DB
    else:
        zone_name = Config.DOMAIN_ORIGIN
        file_path = Config.INTERNAL_RECORD_DB if view == 'internal' else Config.EXTERNAL_RECORD_DB
    return zone_name, file_path

@service_bp.route('/info', methods=['GET'])
@jwt_required()
def service_info():
    return jsonify({
        "role": Config.BIND_ROLE,
        "is_primary": Config.IS_PRIMARY,
        "is_node": Config.IS_NODE,
        "is_master": Config.IS_PRIMARY,
        "is_slave": Config.IS_NODE,
        "read_only": Config.IS_NODE,
        "allowed_views": Config.ALLOWED_VIEWS,
        "domain": Config.DOMAIN_NAME,
        "internal_reverse_origin": Config.INTERNAL_REVERSE_ORIGIN,
        "external_reverse_origin": Config.EXTERNAL_REVERSE_ORIGIN,
        "primary_ip": Config.PRIMARY_IP,
        "master_ip": Config.PRIMARY_IP,
        "node_name": Config.NODE_NAME,
        "node_ip": Config.NODE_IP,
        "cluster_enabled": bool(Config.CLUSTER_TOKEN)
    }), 200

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
    if view and view not in Config.ALLOWED_VIEWS:
        return jsonify({"success": False, "error": f"View '{view}' is not enabled for role '{Config.BIND_ROLE}'"}), 403

    controller = BindController()
    target_view = view if Config.IS_MASTER else None
    result = controller.reload(zone=zone, view=target_view)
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

@service_bp.route('/retransfer', methods=['POST'])
@jwt_required()
def service_retransfer():
    data = request.get_json(silent=True) or {}
    view = data.get('view') or Config.ALLOWED_VIEWS[0]
    reverse = bool(data.get('reverse', False))

    if view not in Config.ALLOWED_VIEWS:
        return jsonify({"success": False, "error": f"View '{view}' is not enabled for role '{Config.BIND_ROLE}'"}), 403

    zone_origin, _ = _resolve_zone_target(view, reverse=reverse)
    zone_name = data.get('zone') or zone_origin.rstrip('.')
    target_view = view if Config.IS_MASTER else None

    controller = BindController()
    result = controller.retransfer(zone_name, view=target_view)
    status_code = 200 if result["success"] else 500
    return jsonify(result), status_code

@service_bp.route('/refresh', methods=['POST'])
@jwt_required()
def service_refresh():
    data = request.get_json(silent=True) or {}
    view = data.get('view') or Config.ALLOWED_VIEWS[0]
    reverse = bool(data.get('reverse', False))

    if view not in Config.ALLOWED_VIEWS:
        return jsonify({"success": False, "error": f"View '{view}' is not enabled for role '{Config.BIND_ROLE}'"}), 403

    zone_origin, _ = _resolve_zone_target(view, reverse=reverse)
    zone_name = data.get('zone') or zone_origin.rstrip('.')
    target_view = view if Config.IS_MASTER else None

    controller = BindController()
    result = controller.refresh(zone_name, view=target_view)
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
    view = data.get('view') or Config.ALLOWED_VIEWS[0]
    reverse = bool(data.get('reverse', False))

    if view not in Config.ALLOWED_VIEWS:
        return jsonify({"success": False, "error": f"View '{view}' is not enabled for role '{Config.BIND_ROLE}'"}), 403

    zone_name, file_path = _resolve_zone_target(view, reverse=reverse)

    controller = BindController()
    result = controller.check_zone(zone_name, file_path)
    status_code = 200 if result["success"] else 400
    return jsonify(result), status_code
