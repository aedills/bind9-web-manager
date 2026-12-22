import subprocess
from api.config import Config

class BindController:
    def __init__(self):
        self.named_conf = Config.NAMED_CONF
        self.rndc_key = Config.RNDC_KEY
        self.rndc_host = Config.RNDC_HOST
        self.rndc_port = str(Config.RNDC_PORT)

    def _exec(self, cmd, timeout=10):
        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=timeout
            )
            stdout = result.stdout.strip()
            stderr = result.stderr.strip()
            error_msg = stderr if stderr else (stdout if result.returncode != 0 else "")
            return {
                "success": result.returncode == 0,
                "output": stdout,
                "error": error_msg
            }
        except FileNotFoundError:
            return {
                "success": False,
                "output": "",
                "error": f"Command not found: {cmd[0]}"
            }
        except subprocess.TimeoutExpired:
            return {
                "success": False,
                "output": "",
                "error": f"Command timed out: {cmd[0]}"
            }
        except Exception as e:
            return {
                "success": False,
                "output": "",
                "error": str(e)
            }

    def check_conf(self, conf_path=None):
        target = conf_path if conf_path else self.named_conf
        return self._exec(["named-checkconf", target])

    def check_zone(self, zone_name, file_path):
        return self._exec(["named-checkzone", zone_name, file_path])

    def _run_rndc(self, args):
        cmd = [
            "rndc",
            "-s", self.rndc_host,
            "-p", self.rndc_port,
            "-k", self.rndc_key
        ] + args
        return self._exec(cmd)

    def status(self):
        return self._run_rndc(["status"])

    def reload(self, zone=None, view=None):
        if zone and view:
            return self._run_rndc(["reload", zone, "IN", view])
        if zone:
            return self._run_rndc(["reload", zone])
        return self._run_rndc(["reload"])

    def reconfig(self):
        check = self.check_conf()
        if not check["success"]:
            return check
        return self._run_rndc(["reconfig"])

    def flush(self):
        return self._run_rndc(["flush"])

    def retransfer(self, zone, view=None):
        if view:
            return self._run_rndc(["retransfer", zone, "IN", view])
        return self._run_rndc(["retransfer", zone])

    def refresh(self, zone, view=None):
        if view:
            return self._run_rndc(["refresh", zone, "IN", view])
        return self._run_rndc(["refresh", zone])
