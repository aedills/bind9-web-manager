import os
import re
import datetime
from api.config import Config
from api.utils.bind_controller import BindController

MANAGED_FILES = [
    {"name": "named.conf", "editable": True, "secret": False},
    {"name": "named.conf.options", "editable": True, "secret": False},
    {"name": "named.conf.local", "editable": True, "secret": False},
    {"name": "named.conf.view", "editable": True, "secret": False},
    {"name": "named.conf.default-zones", "editable": True, "secret": False},
    {"name": "rndc.key", "editable": False, "secret": True},
    {"name": "tsig.key", "editable": False, "secret": True},
]

class ConfigManager:
    def __init__(self):
        self.conf_dir = Config.BIND_CONF_DIR
        self.backup_dir = Config.CONFIG_BACKUP_DIR
        self.files = {item["name"]: item for item in MANAGED_FILES}

    def _get_file_meta(self, filename):
        return self.files.get(filename)

    def _get_file_path(self, filename):
        return os.path.join(self.conf_dir, filename)

    def _mask_secrets(self, content):
        return re.sub(r'(secret\s+")[^"]+(")', r'\1********\2', content)

    def _save_backup(self, filename, content):
        try:
            os.makedirs(self.backup_dir, exist_ok=True)
            timestamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
            backup_path = os.path.join(self.backup_dir, f"{filename}.{timestamp}.bak")
            with open(backup_path, 'w', encoding='utf-8') as f:
                f.write(content)
            return backup_path
        except Exception:
            return None

    def list_files(self):
        result = []
        for item in MANAGED_FILES:
            path = self._get_file_path(item["name"])
            exists = os.path.exists(path)
            size = os.path.getsize(path) if exists else 0
            updated_at = (
                datetime.datetime.fromtimestamp(os.path.getmtime(path), tz=datetime.timezone.utc).isoformat()
                if exists else None
            )
            result.append({
                "name": item["name"],
                "editable": item["editable"],
                "secret": item["secret"],
                "exists": exists,
                "size": size,
                "updated_at": updated_at
            })
        return result

    def read_file(self, filename):
        meta = self._get_file_meta(filename)
        if not meta:
            return None, "File not allowed"

        path = self._get_file_path(filename)
        if not os.path.exists(path):
            return {
                "name": filename,
                "editable": meta["editable"],
                "secret": meta["secret"],
                "exists": False,
                "content": "",
                "size": 0,
                "updated_at": None
            }, None

        with open(path, 'r', encoding='utf-8') as f:
            content = f.read()

        if meta["secret"]:
            content = self._mask_secrets(content)

        return {
            "name": filename,
            "editable": meta["editable"],
            "secret": meta["secret"],
            "exists": True,
            "content": content,
            "size": os.path.getsize(path),
            "updated_at": datetime.datetime.fromtimestamp(
                os.path.getmtime(path), tz=datetime.timezone.utc
            ).isoformat()
        }, None

    def write_file(self, filename, new_content, validate=True, reconfig=False):
        meta = self._get_file_meta(filename)
        if not meta:
            return {"success": False, "error": "File not allowed"}, 404

        if not meta["editable"]:
            return {"success": False, "error": "File is read-only"}, 403

        path = self._get_file_path(filename)
        previous_content = ""
        if os.path.exists(path):
            with open(path, 'r', encoding='utf-8') as f:
                previous_content = f.read()

        backup_path = self._save_backup(filename, previous_content)

        try:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(new_content)
        except Exception as e:
            return {"success": False, "error": str(e)}, 500

        validation = None
        if validate:
            controller = BindController()
            validation = controller.check_conf()
            if not validation["success"]:
                if not validation["error"].startswith("Command not found:"):
                    with open(path, 'w', encoding='utf-8') as f:
                        f.write(previous_content)
                    return {
                        "success": False,
                        "error": validation["error"] or validation["output"] or "Configuration validation failed",
                        "rolled_back": True
                    }, 400

        reconfig_result = None
        if reconfig:
            reconfig_result = BindController().reconfig()

        return {
            "success": True,
            "message": f"{filename} saved",
            "backup": backup_path,
            "validation": validation,
            "reconfig": reconfig_result
        }, 200
