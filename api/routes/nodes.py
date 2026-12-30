import hmac
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from api.config import Config
from api.utils.node_manager import NodeManager

nodes_bp = Blueprint('nodes', __name__)

def _require_primary():
    if not Config.IS_PRIMARY:
        return jsonify({"success": False, "error": "Cluster node management is only available on the primary server"}), 403
    return None

def _extract_cluster_token():
    header = request.headers.get('X-Cluster-Token', '').strip()
    if header:
        return header
    auth = request.headers.get('Authorization', '').strip()
    if auth.lower().startswith('bearer '):
        return auth[7:].strip()
    return ''

@nodes_bp.route('', methods=['GET'])
@jwt_required()
def list_nodes():
    err = _require_primary()
    if err:
        return err
    return jsonify({
        "cluster_enabled": bool(Config.CLUSTER_TOKEN),
        "nodes": NodeManager().list_nodes()
    }), 200

@nodes_bp.route('', methods=['POST'])
@jwt_required()
def add_node():
    err = _require_primary()
    if err:
        return err
    payload = request.get_json(silent=True) or {}
    res, code = NodeManager().add_node(
        name=payload.get('name', ''),
        role=payload.get('role', ''),
        ip=payload.get('ip', ''),
        idempotent=False
    )
    return jsonify(res), code

@nodes_bp.route('/<node_id>', methods=['DELETE'])
@jwt_required()
def delete_node(node_id):
    err = _require_primary()
    if err:
        return err
    res, code = NodeManager().delete_node(node_id)
    return jsonify(res), code

@nodes_bp.route('/<node_id>/rotate-key', methods=['POST'])
@jwt_required()
def rotate_node_key(node_id):
    err = _require_primary()
    if err:
        return err
    res, code = NodeManager().rotate_key(node_id)
    return jsonify(res), code

@nodes_bp.route('/<node_id>/env', methods=['GET'])
@jwt_required()
def get_node_env(node_id):
    err = _require_primary()
    if err:
        return err
    res, code = NodeManager().get_node_env(node_id)
    return jsonify(res), code

@nodes_bp.route('/health', methods=['GET'])
@jwt_required()
def nodes_health():
    err = _require_primary()
    if err:
        return err
    return jsonify(NodeManager().check_health()), 200

@nodes_bp.route('/register', methods=['POST'])
def register_node():
    err = _require_primary()
    if err:
        return err
    if not Config.CLUSTER_TOKEN:
        return jsonify({"success": False, "error": "Auto-registration is disabled (CLUSTER_TOKEN is not configured)"}), 403

    provided = _extract_cluster_token()
    if not provided or not hmac.compare_digest(provided, Config.CLUSTER_TOKEN):
        return jsonify({"success": False, "error": "Invalid cluster token"}), 401

    payload = request.get_json(silent=True) or {}
    ip = str(payload.get('ip') or request.remote_addr or '').strip()
    res, code = NodeManager().add_node(
        name=payload.get('name', ''),
        role=payload.get('role', ''),
        ip=ip,
        idempotent=True
    )
    return jsonify(res), code
