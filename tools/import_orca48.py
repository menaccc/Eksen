"""Rebuild the numeric Eksen profile table from OrcaSlicer's system presets.

Run offline using Python 3.9+ from the project root. The default input is
OrcaSlicer 2.4.2 for Windows, Elegoo 02.04.00.06 and BBL 02.01.00.19.
The optional positional argument is the resources/profiles directory.
No Orca binary, printer macros, user presets or post-processors are run.
"""

import argparse
import json
import math
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MACHINES = {"cc": ("Elegoo", "Elegoo Centauri Carbon"), "p1s": ("BBL", "Bambu Lab P1S")}
HEIGHTS = {
    0.4: {0.12: "Fine", 0.16: "Optimal", 0.20: "Standard", 0.24: "Draft", 0.28: "Extra Draft"},
    0.6: {0.18: "Fine", 0.20: None, 0.24: "Optimal", 0.30: "Standard", 0.36: "Draft", 0.42: "Extra Draft"},
}
PROCESS = """
outer_wall_speed inner_wall_speed sparse_infill_speed internal_solid_infill_speed
top_surface_speed initial_layer_speed initial_layer_infill_speed travel_speed
support_speed support_interface_speed bridge_speed default_acceleration
outer_wall_acceleration initial_layer_acceleration top_surface_acceleration
overhang_1_4_speed overhang_2_4_speed overhang_3_4_speed overhang_4_4_speed
""".split()
MACHINE = """
machine_max_speed_x machine_max_speed_y machine_max_speed_z machine_max_speed_e
machine_max_acceleration_extruding machine_max_acceleration_travel
machine_max_acceleration_retracting machine_max_acceleration_z machine_max_jerk_x
""".split()
RETRACT = "retraction_length retraction_speed deretraction_speed retraction_minimum_travel z_hop".split()
MATERIAL = """
filament_max_volumetric_speed nozzle_temperature nozzle_temperature_initial_layer
textured_plate_temp textured_plate_temp_initial_layer fan_min_speed fan_max_speed
close_fan_the_first_x_layers fan_cooling_layer_time overhang_fan_speed
""".split()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


class Vendor:
    """Resolve names through the system manifest, including non-instantiable bases."""

    def __init__(self, root, vendor):
        self.base = (root / vendor).resolve()
        manifest = read_json(root / (vendor + ".json"))
        self.index = {}
        self.cache = {}
        for section in ("process", "machine", "filament"):
            for item in manifest[section + "_list"]:
                key = section, item["name"]
                if key in self.index:
                    raise ValueError(f"Duplicate Orca profile {key}")
                self.index[key] = item["sub_path"]

    def resolve(self, section, name, ancestors=()):
        key = section, name
        if key in self.cache:
            return self.cache[key]
        if name in ancestors or len(ancestors) >= 32:
            raise ValueError(f"Invalid inheritance chain for {name}")
        path = (self.base / self.index[key]).resolve()
        if self.base / section not in path.parents or path.suffix != ".json":
            raise ValueError(f"Invalid profile path {path}")
        spec = read_json(path)
        if spec["name"] != name or spec["type"] != section:
            raise ValueError(f"Orca profile mismatch for {key}")
        parent = spec.get("inherits")
        if parent:
            spec = {**self.resolve(section, parent, ancestors + (name,)), **spec}
        self.cache[key] = spec
        return spec


def first(value):
    # Single extruder, normal mode. Ignore the silent/secondary channels.
    return value[0] if isinstance(value, list) else value


def number(value, base=None):
    value = first(value)
    if isinstance(value, str) and value.endswith("%") and base is not None:
        x = float(value[:-1]) * base / 100
    else:
        x = float(value)
    if not math.isfinite(x) or x < 0:
        raise ValueError(f"Invalid numeric field {value!r}")
    return int(x) if x.is_integer() else x


def numeric_profile(machine, process, filament):
    for spec in (process, filament):
        if machine["name"] not in spec["compatible_printers"]:
            raise ValueError(f"{spec['name']} is incompatible with {machine['name']}")
    record = dict(machine=machine["name"], process=process["name"], filament=filament["name"],
                  source_layer=number(process["layer_height"]))
    for spec, fields in ((process, PROCESS), (machine, MACHINE), (filament, MATERIAL)):
        for field in fields:
            record[field] = number(spec[field])
    for field in RETRACT:
        override = first(filament.get("filament_" + field))
        record[field] = number(machine[field] if override in (None, "nil") else override)
    # Eksen uses these normalized names for Orca's fan slowdown thresholds.
    record["slowdown_below_layer_time"] = number(filament["slow_down_layer_time"])
    record["slowdown_min_speed"] = number(filament["slow_down_min_speed"])
    if not number(filament["slow_down_for_layer_cooling"]):
        record["slowdown_below_layer_time"] = 0

    # 0 means use the normal acceleration, not an M204 S0 command. Keep
    # the source value for auditing, and cap both travels to machine limits.
    default = record["default_acceleration"]
    limit = record["machine_max_acceleration_travel"]
    raw = number(process["travel_acceleration"], default)
    record["travel_acceleration_raw"] = raw
    record["travel_acceleration"] = min(raw or default, limit)
    initial = number(process.get("initial_layer_travel_acceleration", "100%"), raw or default)
    record["initial_layer_travel_acceleration"] = min(initial or raw or default, limit)
    return record


def build(root, version="2.4.2"):
    result = {}
    for code, (vendor, model) in MACHINES.items():
        system = Vendor(root, vendor)
        for nozzle, heights in HEIGHTS.items():
            machine = system.resolve("machine", f"{model} {nozzle} nozzle")
            if machine["printer_model"] != model or number(machine["nozzle_diameter"]) != nozzle:
                raise ValueError("Machine preset does not match its name")
            for height, quality in heights.items():
                # Neither 0.6 mm family has a 0.20 mm process. Reuse the
                # nearest (0.18 mm) process, never change the print height.
                source = height if quality else min((h for h in heights if heights[h]),
                                                     key=lambda h: abs(h - height))
                quality = heights[source]
                if code == "cc":
                    suffix = f"@Elegoo CC {nozzle} nozzle"
                else:
                    # Orca's P1S uses X1C process profiles listed as compatible.
                    suffix = "@BBL X1C"
                    if nozzle == 0.6:
                        suffix += " 0.6 nozzle"
                        quality = "Standard"
                process = system.resolve("process", f"{source:.2f}mm {quality} {suffix}")
                if number(process["layer_height"]) != source:
                    raise ValueError(f"Layer height mismatch in {process['name']}")
                for material in ("PLA", "PETG", "ABS"):
                    if code == "cc":
                        name = f"Elegoo {material} @ECC"
                    else:
                        name = "Bambu PLA Basic @BBL X1C" if material == "PLA" else f"Generic {material}"
                    spool = system.resolve("filament", name)
                    key = f"{code}:{nozzle}:{height:.2f}:{material}"
                    result[key] = numeric_profile(machine, process, spool)
    return {"source": "OrcaSlicer " + version, "profiles": result}


def serialize(data):
    # One preset per line gives deterministic, profile-local diffs.
    lines = [json.dumps(key) + ":" + json.dumps(row, separators=(",", ":"), allow_nan=False)
             for key, row in data["profiles"].items()]
    return ('{"source":' + json.dumps(data["source"]) + ',"profiles":{\n' +
            ",\n".join(lines) + "\n}}\n").encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, nargs="?", default=Path(
        os.environ.get("ProgramFiles", "C:/Program Files")) / "OrcaSlicer/resources/profiles")
    parser.add_argument("--version", default="2.4.2", help="OrcaSlicer version supplying the data")
    parser.add_argument("--output", type=Path, default=ROOT / "orca48.json")
    parser.add_argument("--check", action="store_true", help="Verify the committed table without edits")
    args = parser.parse_args()
    data = build(args.root, args.version)
    snapshot = serialize(data)
    if args.check:
        if args.output.read_bytes() != snapshot:
            raise SystemExit("Profile snapshot differs from the supplied OrcaSlicer installation")
    else:
        args.output.write_bytes(snapshot)
    print(f"{len(data['profiles'])} profiles, {data['source']}, {args.output.name}")


if __name__ == "__main__":
    main()
