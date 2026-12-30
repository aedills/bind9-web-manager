from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.config import Config
from api.utils.rpz_manager import RpzManager

rpz_bp = Blueprint('rpz', __name__)

def _check_rpz_available():
    if Config.BIND_ROLE == 'node-external':
        return jsonify({"success": False, "error": "Domain filtering (RPZ) is not enabled on external nodes"}), 403
    return None

def _check_rpz_writable():
    avail_err = _check_rpz_available()
    if avail_err:
        return avail_err
    if Config.IS_NODE:
        return jsonify({"success": False, "error": "RPZ rules are read-only on secondary nodes. Manage them on the primary server."}), 403
    return None

@rpz_bp.route('/status', methods=['GET'])
@jwt_required()
def rpz_status():
    err = _check_rpz_available()
    if err:
        return err
    return jsonify(RpzManager().get_status()), 200

@rpz_bp.route('/settings', methods=['PUT', 'POST'])
@jwt_required()
def rpz_settings():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    res, code = RpzManager().update_settings(payload)
    return jsonify(res), code

@rpz_bp.route('/custom', methods=['POST'])
@jwt_required()
def rpz_add_custom():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    res, code = RpzManager().add_custom_rules(payload)
    return jsonify(res), code

@rpz_bp.route('/custom', methods=['DELETE'])
@jwt_required()
def rpz_delete_custom():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    domain = payload.get('domain') or request.args.get('domain', '')
    if not domain:
        return jsonify({"success": False, "error": "Missing domain"}), 400
    res, code = RpzManager().delete_custom_rule(domain)
    return jsonify(res), code

@rpz_bp.route('/whitelist', methods=['POST'])
@jwt_required()
def rpz_add_whitelist():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    res, code = RpzManager().add_whitelist(payload)
    return jsonify(res), code

@rpz_bp.route('/whitelist', methods=['DELETE'])
@jwt_required()
def rpz_delete_whitelist():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    domain = payload.get('domain') or request.args.get('domain', '')
    if not domain:
        return jsonify({"success": False, "error": "Missing domain"}), 400
    res, code = RpzManager().delete_whitelist(domain)
    return jsonify(res), code

@rpz_bp.route('/ads/feeds', methods=['PUT', 'POST'])
@jwt_required()
def rpz_update_feeds():
    err = _check_rpz_writable()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    res, code = RpzManager().update_feeds(payload.get('feeds'))
    return jsonify(res), code

@rpz_bp.route('/ads/sync', methods=['POST'])
@jwt_required()
def rpz_sync_ads():
    err = _check_rpz_writable()
    if err:
        return err
    res, code = RpzManager().sync_ads_feeds()
    return jsonify(res), code

@rpz_bp.route('/retransfer', methods=['POST'])
@jwt_required()
def rpz_retransfer():
    err = _check_rpz_available()
    if err:
        return err
    res, code = RpzManager().retransfer_all()
    return jsonify(res), code
