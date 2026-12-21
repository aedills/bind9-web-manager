from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from api.config import Config

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/login', methods=['POST'])
def login():
    username = request.json.get('username', None)
    password = request.json.get('password', None)
    
    if username == Config.ADMIN_USERNAME and password == Config.ADMIN_PASSWORD:
        access_token = create_access_token(identity=username)
        return jsonify(access_token=access_token, message="Login successful"), 200
    else:
        return jsonify({"msg": "Bad username or password"}), 401
