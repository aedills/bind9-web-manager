import dns.zone
import dns.rdataset
import dns.rdatatype
import dns.rdtypes
import dns.reversename
import os
import datetime
from api.config import Config
from api.utils.bind_controller import BindController

RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV', 'SOA']

class ZoneManager:
    def __init__(self, view):
        self.view = view
        self.origin = Config.DOMAIN_ORIGIN
        self.file_path = Config.INTERNAL_RECORD_DB if view == 'internal' else Config.EXTERNAL_RECORD_DB

        self.rev_file_path = Config.INTERNAL_REVERSE_RECORD_DB if view == 'internal' else Config.EXTERNAL_REVERSE_RECORD_DB
        self.rev_origin = Config.INTERNAL_REVERSE_ORIGIN if view == 'internal' else Config.EXTERNAL_REVERSE_ORIGIN

    def _load_zone(self, file_path=None, origin=None):
        print(f"DEBUG: _load_zone called for path={file_path} origin={origin}")
        path = file_path if file_path else self.file_path
        orig = origin if origin else self.origin
        print(f"DEBUG: Loading zone from {path} with origin {orig}")

        if not os.path.exists(path):
            zone = dns.zone.Zone(dns.name.from_text(orig))
            return zone
        return dns.zone.from_file(path, orig, relativize=False)

    def _save_zone(self, zone, file_path=None, origin=None):
        print(f"DEBUG: _save_zone called")
        path = file_path if file_path else self.file_path
        orig = origin if origin else self.origin

        self._increment_serial(zone, orig)
        zone.to_file(path, relativize=False)

        if Config.AUTO_RELOAD_ON_CHANGE:
            res = BindController().reload(zone=orig.rstrip('.'), view=self.view)
            if not res["success"]:
                print(f"WARN: Auto-reload failed for {orig} ({self.view}): {res['error']}")

    def _increment_serial(self, zone, origin):
        soa = zone.find_node(origin, create=False)
        if soa:
            rdataset = soa.find_rdataset(dns.rdataclass.IN, dns.rdatatype.SOA)
            if rdataset:
                soa_rdata = rdataset[0]

                tz = datetime.timezone.utc if Config.TZ.upper() == 'UTC' else None
                today_str = datetime.datetime.now(tz).strftime("%Y%m%d")
                current_serial = str(soa_rdata.serial)

                new_serial_val = int(f"{today_str}01")

                if len(current_serial) == 10 and current_serial.startswith(today_str):
                    new_serial_val = soa_rdata.serial + 1
                elif len(current_serial) < 10 or not current_serial.startswith(today_str):
                    if new_serial_val <= soa_rdata.serial:
                        new_serial_val = soa_rdata.serial + 1

                new_soa = dns.rdtypes.ANY.SOA.SOA(
                    dns.rdataclass.IN, dns.rdatatype.SOA,
                    soa_rdata.mname, soa_rdata.rname,
                    new_serial_val, soa_rdata.refresh, soa_rdata.retry,
                    soa_rdata.expire, soa_rdata.minimum
                )

                rdataset.clear()
                rdataset.add(new_soa)

    def list_records(self, query=None):
        print("DEBUG: list_records called")
        try:
            zone = self._load_zone()
            print(f"DEBUG: Zone loaded with {len(zone.nodes)} nodes")
        except Exception as e:
            print(f"DEBUG: Error loading zone: {e}")
            return []

        records = []
        for name, node in zone.nodes.items():
            name_str = str(name)
            for rdataset in node.rdatasets:
                type_str = dns.rdatatype.to_text(rdataset.rdtype)
                if type_str not in RECORD_TYPES and type_str != 'SOA':
                    continue

                for rdata in rdataset:
                    content = rdata.to_text()
                    record_obj = {
                        "name": name_str,
                        "type": type_str,
                        "content": content,
                        "ttl": rdataset.ttl
                    }

                    if query:
                        q = query.lower()
                        if (q in record_obj['name'].lower() or
                            q == record_obj['type'].lower() or
                            q in record_obj['content'].lower()):
                            records.append(record_obj)
                    else:
                        records.append(record_obj)
        return records

    def add_record(self, name, rtype, content, ttl=300):
        zone = self._load_zone()

        if name == '@':
            node_name = self.origin
        else:
            if not name.endswith('.'):
                node_name = f"{name}.{self.origin}"
            else:
                node_name = name

        try:
            rdata = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.from_text(rtype), content)

            node = zone.find_node(node_name, create=True)
            rdataset = node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(rtype), create=True)
            rdataset.add(rdata, ttl=ttl)

            self._save_zone(zone)

            if rtype == 'A':
                self._manage_ptr_record('add', content, node_name)

            return True
        except Exception as e:
            print(f"Error adding record: {e}")
            return False

    def delete_record(self, name, rtype, content):
        zone = self._load_zone()

        if name == '@':
            node_name = self.origin
        else:
            if not name.endswith('.'):
                node_name = f"{name}.{self.origin}"
            else:
                node_name = name

        node = zone.find_node(node_name, create=False)
        if not node:
            return False

        rdataset = node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(rtype))
        if not rdataset:
            return False

        rdata_to_delete = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.from_text(rtype), content)

        try:
            rdataset.remove(rdata_to_delete)
            if len(rdataset) == 0:
                node.delete_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(rtype))

            self._save_zone(zone)

            if rtype == 'A':
                self._manage_ptr_record('delete', content, node_name)

            return True
        except ValueError:
            return False

    def update_record(self, original_name, original_rtype, original_content, new_name, new_rtype, new_content, new_ttl=None):
        zone = self._load_zone()

        if original_name == '@':
            old_node_name = self.origin
        else:
            if not original_name.endswith('.'):
                old_node_name = f"{original_name}.{self.origin}"
            else:
                old_node_name = original_name

        node = zone.find_node(old_node_name, create=False)
        if not node:
            return False

        rdataset = node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(original_rtype))
        if not rdataset:
            return False

        old_rdata = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.from_text(original_rtype), original_content)
        try:
            rdataset.remove(old_rdata)
            if len(rdataset) == 0:
                node.delete_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(original_rtype))
        except ValueError:
            return False

        if new_name == '@':
            new_node_name = self.origin
        else:
            if not new_name.endswith('.'):
                new_node_name = f"{new_name}.{self.origin}"
            else:
                new_node_name = new_name

        new_rdata = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.from_text(new_rtype), new_content)

        new_node = zone.find_node(new_node_name, create=True)
        new_rdataset = new_node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.from_text(new_rtype), create=True)

        ttl_to_use = int(new_ttl) if new_ttl is not None else rdataset.ttl
        new_rdataset.add(new_rdata, ttl=ttl_to_use)

        self._save_zone(zone)

        if original_rtype == 'A':
            if original_name == '@':
                old_fqdn = self.origin
            elif not original_name.endswith('.'):
                old_fqdn = f"{original_name}.{self.origin}"
            else:
                old_fqdn = original_name
            self._manage_ptr_record('delete', original_content, old_fqdn)

        if new_rtype == 'A':
            self._manage_ptr_record('add', new_content, new_node_name)

        return True

    def _manage_ptr_record(self, action, ip_address, forward_name):
        print(f"DEBUG: _manage_ptr_record called: {action} {ip_address} {forward_name}")
        try:
            rev_name = dns.reversename.from_address(ip_address)

            if not forward_name.endswith('.'):
                forward_name_fqdn = f"{forward_name}.{self.origin}"
            else:
                forward_name_fqdn = forward_name

            zone = self._load_zone(file_path=self.rev_file_path, origin=self.rev_origin)

            node = zone.find_node(rev_name, create=(action == 'add'))

            if action == 'add':
                rdataset = node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.PTR, create=True)
                rdata = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.PTR, forward_name_fqdn)
                if rdata not in rdataset:
                    rdataset.add(rdata, ttl=300)
            elif action == 'delete':
                if not node:
                    return True
                rdataset = node.find_rdataset(dns.rdataclass.IN, dns.rdatatype.PTR)
                if rdataset:
                    rdata_to_delete = dns.rdata.from_text(dns.rdataclass.IN, dns.rdatatype.PTR, forward_name_fqdn)
                    try:
                        rdataset.remove(rdata_to_delete)
                        if len(rdataset) == 0:
                            node.delete_rdataset(dns.rdataclass.IN, dns.rdatatype.PTR)
                    except ValueError:
                        pass

            self._save_zone(zone, file_path=self.rev_file_path, origin=self.rev_origin)
            return True
        except Exception as e:
            print(f"Error managing PTR record: {e}")
            return False
