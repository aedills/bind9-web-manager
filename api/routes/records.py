from flask import Blueprint, request, jsonify
from api.utils.zone_manager import ZoneManager
from flask_jwt_extended import jwt_required
import hashlib

records_bp = Blueprint('records', __name__)

def generate_id(record):
    raw = f"{record['name']}|{record['type']}|{record['content']}"
    return hashlib.md5(raw.encode('utf-8')).hexdigest()

@records_bp.route('/list', methods=['GET'])
@jwt_required()
def list_records():
    view = request.args.get('view')
    if view not in ['internal', 'external']:
        return jsonify({"error": "Invalid or missing view parameter"}), 400

    query = request.args.get('q')

    manager = ZoneManager(view)
    try:
        records = manager.list_records(query)
        for r in records:
            r['id'] = generate_id(r)
        return jsonify(records)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@records_bp.route('/add', methods=['POST'])
@jwt_required()
def add_record():
    data = request.json
    view = data.get('view')
    if view not in ['internal', 'external']:
        return jsonify({"error": "Invalid view"}), 400

    name = data.get('name')
    rtype = data.get('type')
    content = data.get('content')
    ttl = data.get('ttl', 300)

    if not all([name, rtype, content]):
        return jsonify({"error": "Missing required fields"}), 400

    if rtype.upper() == 'SOA':
        return jsonify({"error": "SOA records cannot be added manually"}), 400

    try:
        ttl_val = int(ttl)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid TTL value"}), 400

    manager = ZoneManager(view)
    if manager.add_record(name, rtype, content, ttl_val):
        return jsonify({"success": True, "message": "Record added"})
    else:
        return jsonify({"error": "Failed to add record"}), 500

@records_bp.route('/delete', methods=['POST', 'DELETE'])
@jwt_required()
def delete_record():
    data = request.json
    view = data.get('view')
    name = data.get('name')
    rtype = data.get('type')
    content = data.get('content')

    if not all([view, name, rtype, content]):
        return jsonify({"error": "Missing fields"}), 400

    if rtype.upper() == 'SOA':
        return jsonify({"error": "SOA records cannot be deleted"}), 400

    manager = ZoneManager(view)
    if manager.delete_record(name, rtype, content):
        return jsonify({"success": True, "message": "Record deleted"})
    else:
        return jsonify({"error": "Failed to delete record"}), 500

@records_bp.route('/update', methods=['PUT', 'POST'])
@jwt_required()
def update_record_rpc():
    data = request.json
    view = data.get('view')
    original = data.get('original')
    new_data = data.get('new')

    if not all([view, original, new_data]):
        return jsonify({"error": "Missing data"}), 400

    if original.get('type', '').upper() == 'SOA' or new_data.get('type', '').upper() == 'SOA':
        return jsonify({"error": "SOA records cannot be modified directly"}), 400

    new_ttl = new_data.get('ttl')
    if new_ttl is not None and new_ttl != '':
        try:
            new_ttl = int(new_ttl)
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid TTL value"}), 400
    else:
        new_ttl = None

    manager = ZoneManager(view)
    success = manager.update_record(
        original['name'], original['type'], original['content'],
        new_data['name'], new_data['type'], new_data['content'], new_ttl
    )

    if success:
        return jsonify({"success": True, "message": "Record updated"})
    else:
        return jsonify({"error": "Failed to update record"}), 500
