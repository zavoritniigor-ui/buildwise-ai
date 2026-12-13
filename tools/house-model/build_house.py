"""Build the BuildWise house as a glTF binary (.glb) with Blender.

Run headless:

    blender --background --python tools/house-model/build_house.py -- \
        --layout apps/web/src/house/layout.json \
        --out apps/web/src/house/house.glb

The geometry comes from layout.json, the same file the web app reads, so the
model and the areas measured in the app never diverge. Surfaces carry CC0 PBR
textures from ambientCG (see textures.json); they are downloaded into .cache/
on first run and embedded in the .glb.

Each surface a person can click is a separately named mesh:

    floor__<room>                    one per room
    shower__bathroom                 the curbless shower zone
    wall__<h|v>_<mm>__<n>            full-height walls, one per wall line, with
                                     holes for the doors and windows
    wall__<h|v>_<mm>__<id>_frame     window frames and glass, door frames
    wall__<h|v>_<mm>__<id>_leaf      door leaves, standing open
    fixture__<room>__<piece>_<n>__<item>
                                     what the builder installs (fixtures.json)
                                     and the baseboards
    fixture__<room>__plumbing_<run>__<pipe>
                                     supply and drain-waste-vent pipes
                                     (plumbing.json)
    fixture__<room>__ventilation_<fan>__<duct>
                                     exhaust ducts, shown with the pipes
    fixture__<room>__wall_cap_<fan>__<cap>
                                     the duct's outlet on the outside wall
                                     (ventilation.json)
    fixture__<room>__services_<run>__<item>
                                     electrical circuits, the furnace's
                                     trunks and branches, the HRV's ducts,
                                     the heat pump's line set and the
                                     thermostat's cable (services.json)
    fixture__<room>__structure_<kind>__<item>
                                     footings, sill, joists, beam and posts,
                                     studs, plates and headers, ceiling
                                     joists (structure.json)

The web app treats the model as a picture only and places invisible hit-planes
from the same layout.json, so this script never has to know about clicks. It
reads the wall line from the names to cut away the walls nearest the camera.

Coordinates: the layout's plan (x east, z south) maps to Blender (x, -z, up);
Blender's Y-up glTF export then gives three.js (x, up, z), matching model.ts.
Textures are mapped so one unit of UV is one metre, with the tile size baked in,
so the repeat is at real-world scale and survives the glTF export as plain UVs.
"""

from __future__ import annotations

import argparse
import itertools
import json
import math
import subprocess
import sys
import zipfile
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
from mathutils import Matrix, Vector  # type: ignore[import-not-found]

HERE = Path(__file__).resolve().parent
CACHE = HERE / ".cache"
TEXTURES = json.loads((HERE / "textures.json").read_text(encoding="utf-8"))

FLOOR_THICKNESS = 0.08
SHOWER_THICKNESS = 0.03
TEXTURE_SIZE = 512  # downscaled from 1K: plenty for this view, keeps the .glb small


def args_after_dashes() -> list[str]:
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def texture_dir(asset: str) -> Path:
    """The extracted texture folder, downloaded from ambientCG if missing."""
    folder = CACHE / asset
    if not folder.exists():
        folder.mkdir(parents=True, exist_ok=True)
        archive = CACHE / f"{asset}.zip"
        url = f"https://ambientcg.com/get?file={asset}_{TEXTURES['resolution']}-{TEXTURES['format']}.zip"
        print(f"downloading {asset} from ambientCG")
        subprocess.run(["curl", "-s", "-L", "-o", str(archive), url], check=True)
        with zipfile.ZipFile(archive) as zf:
            zf.extractall(folder)
        archive.unlink()
    return folder


def load_image(path: Path, non_color: bool) -> bpy.types.Image:
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    if max(image.size) > TEXTURE_SIZE:
        image.scale(TEXTURE_SIZE, TEXTURE_SIZE)
    return image


def maps(asset: str) -> dict[str, Path]:
    folder = texture_dir(asset)
    found: dict[str, Path] = {}
    for path in folder.iterdir():
        name = path.name.lower()
        if name.endswith("_color.jpg"):
            found["color"] = path
        elif name.endswith("_normalgl.jpg"):
            found["normal"] = path
        elif name.endswith("_roughness.jpg"):
            found["roughness"] = path
    return found


def textured_material(role: str) -> bpy.types.Material:
    """A PBR material whose colour, roughness and normal come from the CC0 set.

    The mesh UVs already carry metres, so a Mapping node scales them by 1/tile
    to reach a real-world repeat. The glTF exporter bakes that into the UVs.
    """
    config = TEXTURES["sets"][role]
    cached = maps(config["asset"])
    tile = config["tile"]

    mat = bpy.data.materials.new(f"mat_{role}")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.0 / tile, 1.0 / tile, 1.0 / tile)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    def image_node(kind: str, non_color: bool) -> bpy.types.ShaderNode:
        node = nodes.new("ShaderNodeTexImage")
        node.image = load_image(cached[kind], non_color)
        links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    if "color" in cached:
        links.new(image_node("color", False).outputs["Color"], bsdf.inputs["Base Color"])
    if "roughness" in cached:
        links.new(image_node("roughness", True).outputs["Color"], bsdf.inputs["Roughness"])
    if "normal" in cached:
        normal_map = nodes.new("ShaderNodeNormalMap")
        links.new(image_node("normal", True).outputs["Color"], normal_map.inputs["Color"])
        links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def cube_uvs(bm: bmesh.types.BMesh) -> None:
    """Project each face onto its dominant axis, one UV unit per metre. Local
    vertex coordinates already carry real sizes, so the scale is in metres."""
    uv = bm.loops.layers.uv.verify()
    for face in bm.faces:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        pick = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[axis]
        for loop in face.loops:
            co = loop.vert.co
            loop[uv].uv = (co[pick[0]], co[pick[1]])


def to_blender(x: float, z: float, up: float) -> tuple[float, float, float]:
    return (x, -z, up)


def box(
    name: str,
    centre: tuple[float, float, float],
    size: tuple[float, float, float],
    mat: bpy.types.Material,
    extras: dict[str, str] | None = None,
):
    """A box mesh whose vertices carry its size (clean identity transform), with
    metre-scaled UVs and the given material."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for vert in bm.verts:
        vert.co.x *= size[0]
        vert.co.y *= size[1]
        vert.co.z *= size[2]
    cube_uvs(bm)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = centre
    mesh.materials.append(mat)
    for key, value in (extras or {}).items():
        obj[key] = value
    return obj


def rect_centre(rect: dict[str, float]) -> tuple[float, float]:
    return rect["x"] + rect["width"] / 2, rect["z"] + rect["depth"] / 2


GROUND = "ground"


def levels(layout: dict) -> dict[str, dict]:
    """The storeys by id: elevation of their floor and height of their walls.
    A layout without levels is one storey."""
    found = layout.get("levels") or [
        {"id": GROUND, "elevation": 0.0, "wallHeight": layout["wallHeight"]}
    ]
    return {level["id"]: level for level in found}


def level_of(room: dict) -> str:
    return room.get("level", GROUND)


def elevation_of(layout: dict, room: dict) -> float:
    return float(levels(layout)[level_of(room)]["elevation"])


def footprint(layout: dict) -> tuple[float, float, float, float]:
    """x0, x1, z0, z1 of the main floor, which the roof and the outside walls wrap."""
    ground = [r for r in layout["rooms"] if level_of(r) == GROUND]
    return (
        min(r["x"] for r in ground),
        max(r["x"] + r["width"] for r in ground),
        min(r["z"] for r in ground),
        max(r["z"] + r["depth"] for r in ground),
    )


FRAME = 0.05  # window and door frame profile
LEAF_THICKNESS = 0.04
DOOR_OPEN_DEGREES = 80


def srgb_to_linear(channel: float) -> float:
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def flat_material(name: str, spec: dict) -> bpy.types.Material:
    """A plain PBR material: colour, roughness, metalness and optional transparency."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    hex_colour = spec["color"].lstrip("#")
    rgb = [srgb_to_linear(int(hex_colour[i : i + 2], 16) / 255) for i in (0, 2, 4)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = spec.get("roughness", 0.5)
    bsdf.inputs["Metallic"].default_value = spec.get("metallic", 0.0)
    if "alpha" in spec:
        bsdf.inputs["Alpha"].default_value = spec["alpha"]
        mat.surface_render_method = "BLENDED"
    return mat


class Parts:
    """Collects boxes, cylinders and spheres into one mesh, one material slot
    per material, so each fixture or piece of joinery is a single object."""

    def __init__(self) -> None:
        self.bm = bmesh.new()
        self.slots: list[bpy.types.Material] = []

    def _slot(self, mat: bpy.types.Material) -> int:
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def add(
        self,
        shape: str,
        centre,
        size,
        mat: bpy.types.Material,
        bevel: float = 0.0,
        rotation=None,
        segments: int = 32,
        caps: bool = True,
    ) -> None:
        """centre and size are Blender (x, y, up); centre is the shape's middle.
        rotation, a 4x4 matrix, turns the shape after sizing (pipes along x or y).
        segments sets how round a cylinder or sphere is: thin pipes and cables
        use fewer so the whole house's systems stay light enough for a tablet.
        caps=False leaves a cylinder's ends open, for duct pieces whose ends are
        hidden inside the next piece."""
        matrix = (
            Matrix.Translation(centre)
            @ (rotation or Matrix.Identity(4))
            @ Matrix.Diagonal((*size, 1.0))
        )
        before = set(self.bm.faces)
        if shape == "box":
            geom = bmesh.ops.create_cube(self.bm, size=1.0, matrix=matrix)
            bevel = min(bevel, min(size) / 2.5)
            if bevel > 0:
                edges = list({e for v in geom["verts"] for e in v.link_edges})
                bmesh.ops.bevel(
                    self.bm,
                    geom=edges,
                    offset=bevel,
                    offset_type="OFFSET",
                    segments=2,
                    profile=0.5,
                    affect="EDGES",
                )
        elif shape == "cylinder":
            bmesh.ops.create_cone(
                self.bm,
                cap_ends=caps,
                segments=segments,
                radius1=0.5,
                radius2=0.5,
                depth=1.0,
                matrix=matrix,
            )
        elif shape == "sphere":
            bmesh.ops.create_uvsphere(
                self.bm,
                u_segments=max(6, segments * 3 // 4),
                v_segments=max(4, segments * 7 // 16),
                radius=0.5,
                matrix=matrix,
            )
        else:
            raise ValueError(f"unknown shape {shape}")
        slot = self._slot(mat)
        for face in set(self.bm.faces) - before:
            face.material_index = slot
            face.smooth = shape != "box"

    def add_prism(self, profile, x0: float, x1: float, mat: bpy.types.Material) -> None:
        """A prism along Blender x from x0 to x1 whose cross-section is the
        polygon profile, given as (y, up) points: a gable end or a roof slope."""
        a = [self.bm.verts.new((x0, y, up)) for y, up in profile]
        b = [self.bm.verts.new((x1, y, up)) for y, up in profile]
        faces = [self.bm.faces.new(list(reversed(a))), self.bm.faces.new(b)]
        n = len(profile)
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((a[i], a[j], b[j], b[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        slot = self._slot(mat)
        for face in faces:
            face.material_index = slot

    def add_hull(self, ring_a, ring_b, mat: bpy.types.Material) -> None:
        """A solid between two rings of four Blender points, matched in order:
        a reducer between two sizes of rectangular duct."""
        a = [self.bm.verts.new(p) for p in ring_a]
        b = [self.bm.verts.new(p) for p in ring_b]
        faces = [self.bm.faces.new(list(reversed(a))), self.bm.faces.new(b)]
        for i in range(4):
            j = (i + 1) % 4
            faces.append(self.bm.faces.new((a[i], a[j], b[j], b[i])))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        slot = self._slot(mat)
        for face in faces:
            face.material_index = slot

    def object(
        self,
        name: str,
        location=(0.0, 0.0, 0.0),
        rotation_z: float = 0.0,
        extras: dict[str, str] | None = None,
    ):
        """The collected parts as one object. extras become glTF extras, which
        three.js reads as userData: the app finds the item a click hit there."""
        mesh = bpy.data.meshes.new(name)
        cube_uvs(self.bm)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.slots:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        obj.location = location
        obj.rotation_euler = (0.0, 0.0, rotation_z)
        for key, value in (extras or {}).items():
            obj[key] = value
        bpy.context.scene.collection.objects.link(obj)
        return obj


def plan_box(parts: Parts, x0, x1, z0, z1, y0, y1, mat, bevel: float = 0.0) -> None:
    """A box given by its plan extents and heights."""
    parts.add(
        "box",
        to_blender((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2),
        (abs(x1 - x0), abs(z1 - z0), abs(y1 - y0)),
        mat,
        bevel,
    )


# ---- walls, doors and windows -------------------------------------------------


def side_line(room: dict, side: str) -> tuple[str, float]:
    """A room side as a wall line: ("h", z) runs east-west, ("v", x) north-south."""
    return {
        "north": ("h", room["z"]),
        "south": ("h", room["z"] + room["depth"]),
        "west": ("v", room["x"]),
        "east": ("v", room["x"] + room["width"]),
    }[side]


def wall_lines(rooms: list[dict]) -> dict[tuple[str, float], list[tuple[float, float]]]:
    """Every wall line with its merged extents, so a wall shared by rooms of
    different sizes is built once and an opening in it is a real hole."""
    spans: dict[tuple[str, float], list[tuple[float, float]]] = {}
    for room in rooms:
        x, z, w, d = room["x"], room["z"], room["width"], room["depth"]
        for key, span in (
            (("h", round(z, 3)), (x, x + w)),
            (("h", round(z + d, 3)), (x, x + w)),
            (("v", round(x, 3)), (z, z + d)),
            (("v", round(x + w, 3)), (z, z + d)),
        ):
            spans.setdefault(key, []).append(span)
    merged: dict[tuple[str, float], list[tuple[float, float]]] = {}
    for key, items in spans.items():
        out: list[list[float]] = []
        for a, b in sorted(items):
            if out and a <= out[-1][1] + 1e-6:
                out[-1][1] = max(out[-1][1], b)
            else:
                out.append([a, b])
        merged[key] = [(a, b) for a, b in out]
    return merged


def line_box(parts: Parts, line, a0, a1, y0, y1, n0, n1, mat, bevel: float = 0.0) -> None:
    """A box along a wall line: a0..a1 along it, n0..n1 across it."""
    orient, coord = line
    if orient == "h":
        plan_box(parts, a0, a1, coord + n0, coord + n1, y0, y1, mat, bevel)
    else:
        plan_box(parts, coord + n0, coord + n1, a0, a1, y0, y1, mat, bevel)


def line_name(line, level: str = GROUND) -> str:
    """Names carry the wall line in millimetres (glTF names drop dots), and the
    storey when it is not the main floor; the web app reads it to cut away the
    walls between the camera and the room."""
    orient, coord = line
    suffix = "" if level == GROUND else f"_{level}"
    return f"wall__{orient}_{round(coord * 1000)}{suffix}"


def build_walls(layout: dict, wall_mat, mats: dict) -> None:
    """The walls of every storey that has them, each storey on its own."""
    for level in levels(layout).values():
        if level.get("wallHeight", 0) > 0:
            build_level_walls(layout, level, wall_mat, mats)


def build_level_walls(layout: dict, level: dict, wall_mat, mats: dict) -> None:
    height = level["wallHeight"]
    base = float(level["elevation"])
    t = layout["wallThickness"]
    rooms = {room["id"]: room for room in layout["rooms"]}
    here = [room for room in layout["rooms"] if level_of(room) == level["id"]]
    openings: dict[tuple[str, float], list[dict]] = {}
    for opening in layout.get("openings", []):
        if level_of(rooms[opening["room"]]) != level["id"]:
            continue
        orient, coord = side_line(rooms[opening["room"]], opening["side"])
        openings.setdefault((orient, round(coord, 3)), []).append(opening)
    extras = {"level": level["id"]}

    for line, spans in wall_lines(here).items():
        holes = sorted(openings.get(line, []), key=lambda o: o["centre"])
        for index, (start, end) in enumerate(spans):
            parts = Parts()
            cursor = start - t / 2
            for o in holes:
                a0, a1 = o["centre"] - o["width"] / 2, o["centre"] + o["width"] / 2
                if not (start <= a0 and a1 <= end):
                    continue
                sill = o.get("sill", 0.0)
                head = sill + o["height"]
                top = base + height
                line_box(parts, line, cursor, a0, base, top, -t / 2, t / 2, wall_mat)
                if sill > 0:
                    line_box(parts, line, a0, a1, base, base + sill, -t / 2, t / 2, wall_mat)
                line_box(parts, line, a0, a1, base + head, top, -t / 2, t / 2, wall_mat)
                cursor = a1
            line_box(parts, line, cursor, end + t / 2, base, base + height, -t / 2, t / 2, wall_mat)
            parts.object(f"{line_name(line, level['id'])}__{index}", extras=extras)

        for o in holes:
            build_opening(line, o, rooms, t, mats, level["id"], base)


def opening_items(o: dict) -> dict[str, str]:
    """The items (data/items.yaml) an opening is bought as, by part."""
    if o["kind"] == "window":
        frame = "basement_window" if o.get("style") == "basement" else "window"
        return {"frame": frame, "sill": "window_sill"}
    if o["kind"] == "opening":
        return {"frame": "door_casing"}
    if o.get("style") == "entry":
        return {"frame": "entry_door", "leaf": "entry_door", "handle": "entry_handleset"}
    return {"frame": "interior_door", "leaf": "interior_door", "handle": "door_lever"}


def joinery_object(
    parts: Parts, line, o: dict, item: str, part: str, level: str = GROUND, **placement
) -> None:
    parts.object(
        f"{line_name(line, level)}__{o['id']}__{part}",
        extras={"item": item, "opening": o["id"], "level": level},
        **placement,
    )


def build_opening(
    line, o: dict, rooms: dict, t: float, mats: dict, level: str = GROUND, base: float = 0.0
) -> None:
    a0, a1 = o["centre"] - o["width"] / 2, o["centre"] + o["width"] / 2
    sill = base + o.get("sill", 0.0)
    head = sill + o["height"]
    items = opening_items(o)
    frame = Parts()
    trim = mats["frame_white"]
    if o["kind"] == "window":
        n0, n1 = -0.04, 0.04
        line_box(frame, line, a0, a0 + FRAME, sill, head, n0, n1, trim)
        line_box(frame, line, a1 - FRAME, a1, sill, head, n0, n1, trim)
        line_box(frame, line, a0, a1, sill, sill + FRAME, n0, n1, trim)
        line_box(frame, line, a0, a1, head - FRAME, head, n0, n1, trim)
        if o["width"] >= 1.5:
            mid = o["centre"]
            line_box(frame, line, mid - FRAME / 2, mid + FRAME / 2, sill, head, n0, n1, trim)
        line_box(
            frame,
            line,
            a0 + FRAME,
            a1 - FRAME,
            sill + FRAME,
            head - FRAME,
            -0.005,
            0.005,
            mats["glass"],
        )
        board = Parts()
        line_box(
            board,
            line,
            a0 - 0.04,
            a1 + 0.04,
            sill - 0.025,
            sill,
            -t / 2 - 0.035,
            t / 2 + 0.035,
            trim,
        )
        joinery_object(board, line, o, items["sill"], "sill", level)
    else:
        # door and open passage: two jambs and a head, wrapped around the wall
        n0, n1 = -t / 2 - 0.012, t / 2 + 0.012
        line_box(frame, line, a0, a0 + 0.03, base, head, n0, n1, trim)
        line_box(frame, line, a1 - 0.03, a1, base, head, n0, n1, trim)
        line_box(frame, line, a0, a1, head - 0.03, head, n0, n1, trim)
    joinery_object(frame, line, o, items["frame"], "frame", level)
    if o["kind"] == "door":
        build_leaf(
            line, o, rooms, a0 + 0.03, a1 - 0.03, head - 0.03 - base, mats, items, level, base
        )


def build_leaf(
    line,
    o: dict,
    rooms: dict,
    a0: float,
    a1: float,
    head: float,
    mats: dict,
    items: dict,
    level: str = GROUND,
    base: float = 0.0,
) -> None:
    """The door leaf, standing open into the room it swings into, and its
    handles as a separate object so they can be clicked on their own."""
    import math

    orient, coord = line
    hinge_a, free_a = (a0, a1) if o["hinge"] == "start" else (a1, a0)
    along = 1.0 if free_a > hinge_a else -1.0
    swing = rooms[o["swing"]]
    sx, sz = rect_centre(swing)
    across = 1.0 if ((sz if orient == "h" else sx) - coord) > 0 else -1.0
    angle = math.radians(DOOR_OPEN_DEGREES)
    # leaf direction in plan (x, z)
    da, dn = math.cos(angle) * along, math.sin(angle) * across
    dx, dz = (da, dn) if orient == "h" else (dn, da)
    hx, hz = (hinge_a, coord) if orient == "h" else (coord, hinge_a)
    length = abs(a1 - a0) - 0.005
    leaf_mat = mats["door_entry"] if o.get("style") == "entry" else mats["door_white"]
    # plan direction (dx, dz) is Blender (dx, -dz); local x runs from the hinge
    placement = {"location": to_blender(hx, hz, base), "rotation_z": math.atan2(-dz, dx)}

    leaf = Parts()
    leaf.add(
        "box",
        (length / 2, 0, 0.01 + (head - 0.02) / 2),
        (length, LEAF_THICKNESS, head - 0.02),
        leaf_mat,
        0.004,
    )
    joinery_object(leaf, line, o, items["leaf"], "leaf", level, **placement)

    handles = Parts()
    for side in (-1, 1):
        handles.add("box", (length - 0.07, side * 0.035, 1.0), (0.12, 0.02, 0.02), mats["chrome"])
        handles.add(
            "cylinder", (length - 0.07, side * 0.025, 1.0), (0.05, 0.02, 0.05), mats["chrome"]
        )
    joinery_object(handles, line, o, items["handle"], "handle", level, **placement)


# ---- fixtures --------------------------------------------------------------------


def heating_of(entry: dict) -> dict:
    """The heating choices a placement or run belongs to, for the app's heating
    switch (apps/web/src/heating.ts), comma separated since a Blender custom
    property holds no list of strings; nothing when it is always there."""
    return {"heating": ",".join(entry["heating"])} if "heating" in entry else {}


def build_fixtures(layout: dict, fixtures: dict, mats: dict) -> None:
    """One object per item in each placement, so a faucet is clicked apart
    from the sink cabinet it stands on. Heights are from the floor of the
    room's storey."""
    import math

    rooms = {room["id"]: room for room in layout["rooms"]}
    counts: dict[str, int] = {}
    for place in fixtures["placements"]:
        piece = fixtures["pieces"][place["piece"]]
        n = counts.get(place["piece"], 0)
        counts[place["piece"]] = n + 1
        by_item: dict[str, Parts] = {}
        for part in piece["parts"]:
            item = part.get("item", piece["item"])
            parts = by_item.setdefault(item, Parts())
            u, v = part["at"]
            w, d, h = part["size"]
            # local plan (u, v) -> Blender (u, -v)
            parts.add(
                part["shape"],
                (u, -v, part["y"] + h / 2),
                (w, d, h),
                mats[part["material"]],
                part.get("bevel", 0.0),
            )
        x, z = place["at"]
        room = rooms[place["room"]]
        for item, parts in by_item.items():
            parts.object(
                f"fixture__{place['room']}__{place['piece']}_{n}__{item}",
                location=to_blender(x, z, elevation_of(layout, room)),
                rotation_z=-math.radians(place["rotate"]),
                extras={
                    "item": item,
                    "room": place["room"],
                    "level": level_of(room),
                    **heating_of(place),
                },
            )


BASEBOARD_HEIGHT = 0.09
BASEBOARD_THICKNESS = 0.012


def baseboard_runs(room: dict, layout: dict) -> list[tuple[str, float, float, float]]:
    """Baseboard runs along a room's inner wall faces as (side, face, from, to),
    skipping door and passage openings and the walls of a shower. Mirrors
    baseboardRuns() in apps/web/src/house/model.ts."""
    t = layout["wallThickness"]
    rooms = {r["id"]: r for r in layout["rooms"]}
    x, z, w, d = room["x"], room["z"], room["width"], room["depth"]
    sides = {
        "north": ("h", z, z + t / 2, x, x + w),
        "south": ("h", z + d, z + d - t / 2, x, x + w),
        "west": ("v", x, x + t / 2, z, z + d),
        "east": ("v", x + w, x + w - t / 2, z, z + d),
    }
    shower = room.get("shower")
    runs = []
    for side, (orient, coord, face, lo, hi) in sides.items():
        gaps = []
        for o in layout.get("openings", []):
            if o["kind"] == "window" or level_of(rooms[o["room"]]) != level_of(room):
                continue
            o_orient, o_coord = side_line(rooms[o["room"]], o["side"])
            if o_orient == orient and abs(o_coord - coord) < 1e-6:
                gaps.append((o["centre"] - o["width"] / 2, o["centre"] + o["width"] / 2))
        if shower:
            sx, sz, sw, sd = shower["x"], shower["z"], shower["width"], shower["depth"]
            touches = {
                "north": abs(sz - z) < 1e-6,
                "south": abs(sz + sd - (z + d)) < 1e-6,
                "west": abs(sx - x) < 1e-6,
                "east": abs(sx + sw - (x + w)) < 1e-6,
            }[side]
            if touches:
                gaps.append((sx, sx + sw) if orient == "h" else (sz, sz + sd))
        cursor = lo + t / 2
        end = hi - t / 2
        for g0, g1 in sorted(gaps):
            if g0 > cursor:
                runs.append((side, face, cursor, min(g0, end)))
            cursor = max(cursor, g1)
        if end > cursor:
            runs.append((side, face, cursor, end))
    return runs


def build_baseboards(layout: dict, mats: dict) -> None:
    for room in layout["rooms"]:
        if not room.get("baseboard", True):
            continue
        base = elevation_of(layout, room)
        top = base + BASEBOARD_HEIGHT
        parts = Parts()
        for side, face, a0, a1 in baseboard_runs(room, layout):
            inward = BASEBOARD_THICKNESS if side in ("north", "west") else -BASEBOARD_THICKNESS
            n0, n1 = sorted((face, face + inward))
            if side in ("north", "south"):
                plan_box(parts, a0, a1, n0, n1, base, top, mats["frame_white"])
            else:
                plan_box(parts, n0, n1, a0, a1, base, top, mats["frame_white"])
        parts.object(
            f"fixture__{room['id']}__baseboard_0__baseboard",
            extras={"item": "baseboard", "room": room["id"], "level": level_of(room)},
        )


TUBE_SEGMENTS = 10


def tube(points_xyz, radius: float, mat) -> Parts:
    """A run of straight tubes through plan points (x, up, z), with a ball at
    every bend so the joints read as fittings."""
    import math

    parts = Parts()
    points = [to_blender(x, z, y) for x, y, z in points_xyz]
    for a, b in itertools.pairwise(points):
        delta = [b[i] - a[i] for i in range(3)]
        length = math.sqrt(sum(c * c for c in delta))
        if length < 1e-6:
            continue
        centre = tuple((a[i] + b[i]) / 2 for i in range(3))
        axis = max(range(3), key=lambda i: abs(delta[i]))
        rotation = {
            0: Matrix.Rotation(math.pi / 2, 4, "Y"),
            1: Matrix.Rotation(math.pi / 2, 4, "X"),
            2: None,
        }[axis]
        parts.add(
            "cylinder",
            centre,
            (2 * radius, 2 * radius, length),
            mat,
            rotation=rotation,
            segments=TUBE_SEGMENTS,
        )
    for point in points[1:-1]:
        size = (2.2 * radius, 2.2 * radius, 2.2 * radius)
        parts.add("sphere", point, size, mat, segments=TUBE_SEGMENTS)
    return parts


def rect_duct(points_xyz, width: float, height: float, mat) -> Parts:
    """A rectangular duct, such as a trunk under the joists, through plan
    points (x, up, z): a box per straight run, width across the run and height
    up, each stretched by half the width at a bend so the corners close."""
    parts = Parts()
    n = len(points_xyz)
    for i, (a, b) in enumerate(itertools.pairwise(points_xyz)):
        axis = max(range(3), key=lambda k: abs(b[k] - a[k]))
        lo, hi = sorted((a[axis], b[axis]))
        if hi - lo < 1e-6:
            continue
        reach = width / 2
        if i > 0:
            lo, hi = (lo - reach, hi) if a[axis] < b[axis] else (lo, hi + reach)
        if i + 2 < n:
            lo, hi = (lo, hi + reach) if a[axis] < b[axis] else (lo - reach, hi)
        centre = list(a)
        centre[axis] = (lo + hi) / 2
        x, y, z = centre
        if axis == 0:
            size = (hi - lo, width, height)
        elif axis == 2:
            size = (width, hi - lo, height)
        else:
            size = (width, height, hi - lo)
        parts.add("box", to_blender(x, z, y), size, mat)
    return parts


def room_levels(layout: dict) -> dict[str, str]:
    return {room["id"]: level_of(room) for room in layout["rooms"]}


def build_plumbing(layout: dict, plumbing: dict) -> None:
    """Supply and drain-waste-vent runs as pipes, one object per run, coloured
    by system (cold, hot, drain, vent, pumped) and tagged with the pipe's item."""
    level = room_levels(layout)
    mats = {
        system: flat_material(f"mat_pipe_{system}", {"color": spec["color"], "roughness": 0.45})
        for system, spec in plumbing["systems"].items()
    }
    for run in plumbing["runs"]:
        radius = plumbing["pipes"][run["pipe"]]["radius"]
        tube(run["points"], radius, mats[run["system"]]).object(
            f"fixture__{run['room']}__plumbing_{run['id']}__{run['pipe']}",
            extras={
                "item": run["pipe"],
                "room": run["room"],
                "level": level[run["room"]],
            },
        )


# Real-install detail on the furnace's ducts and the heat pump's line set:
# round branches in 5 ft lengths with crimped joints, 4-piece adjustable
# elbows, a start collar and a balancing damper at the trunk, a boot under
# every register; the trunk in 5 ft lengths with a drive cleat at each joint,
# a strap hanger about every 1.5 m, end caps and a reducer; the line set as an
# insulated suction line beside a bare liquid line. Shapes are typical of a
# Quebec basement install, not a duct design for this house.
DUCT_JOINT = 1.524  # a 5 ft length of duct between joints
HANGER_EVERY = 1.5
ELBOW_GORES = 4
JOIST_BOTTOM = -0.315
LIQUID_OFFSET = (
    0.03,
    0.03,
    0.03,
)  # plan (x, up, z): beside the suction line on every run
SUCTION_RADIUS = 0.024  # 7/8 in copper in 1/2 in wall insulation
LIQUID_RADIUS = 0.006  # 3/8 in copper


def _turn_to(direction) -> Matrix:
    """The rotation that turns a shape built along Blender z to run along direction."""
    return (
        Vector((0.0, 0.0, 1.0))
        .rotation_difference(Vector(direction).normalized())
        .to_matrix()
        .to_4x4()
    )


def _cylinder(parts: Parts, a, b, radius: float, mat, extra: float = 0.0) -> None:
    """An open cylinder from Blender point a to b, lengthened by extra at both
    ends: a piece of duct, whose ends hide inside the next piece."""
    delta = b - a
    length = delta.length
    if length < 1e-6:
        return
    parts.add(
        "cylinder",
        tuple((a + b) / 2),
        (2 * radius, 2 * radius, length + 2 * extra),
        mat,
        rotation=_turn_to(delta),
        segments=TUBE_SEGMENTS,
        caps=False,
    )


def _ring(parts: Parts, at, direction, radius: float, mat, width: float = 0.014) -> None:
    """A crimped joint or band round a round duct."""
    half = Vector(direction).normalized() * (width / 2)
    _cylinder(parts, at - half, at + half, radius, mat)


def round_duct(points_xyz, radius: float, mat, seam_mat, collars=(), damper: bool = False) -> Parts:
    """A round sheet metal duct through plan points (x, up, z), built like a real
    one: straight 5 ft lengths with a crimped joint between them, a 4-piece
    adjustable elbow at every bend (a ball where a bend is too tight for one),
    a start collar at each end in collars ("start", "end") and, with damper, a
    balancing damper's handle just past the start collar."""
    parts = Parts()
    pts: list[Vector] = []
    for x, y, z in points_xyz:
        p = Vector(to_blender(x, z, y))
        if not pts or (p - pts[-1]).length > 1e-6:
            pts.append(p)
    if len(pts) < 2:
        return parts
    seg = [(pts[i + 1] - pts[i]) for i in range(len(pts) - 1)]
    dirs = [d.normalized() for d in seg]
    lens = [d.length for d in seg]
    last = len(seg) - 1
    # the bend radius at each inner point: one duct diameter where the straights allow
    bends = [0.0] * len(pts)
    for i in range(1, len(pts) - 1):
        u, v = dirs[i - 1], dirs[i]
        if u.dot(v) > 0.999:
            continue
        share_in = 0.95 if i - 1 == 0 else 0.475
        share_out = 0.95 if i == last else 0.475
        bends[i] = min(2 * radius, share_in * lens[i - 1], share_out * lens[i])
    for i in range(len(seg)):
        a = pts[i] + dirs[i] * bends[i]
        b = pts[i + 1] - dirs[i] * bends[i + 1]
        _cylinder(parts, a, b, radius, mat)
        run = (b - a).length
        k = 1
        while k * DUCT_JOINT < run - 0.05:
            _ring(parts, a + dirs[i] * (k * DUCT_JOINT), dirs[i], radius * 1.07, seam_mat)
            k += 1
    for i in range(1, len(pts) - 1):
        u, v, r = dirs[i - 1], dirs[i], bends[i]
        if u.dot(v) > 0.999:
            continue
        if r < 0.5 * radius or u.dot(v) < -0.999:
            size = (2.2 * radius,) * 3
            parts.add("sphere", tuple(pts[i]), size, mat, segments=TUBE_SEGMENTS)
            continue
        centre = pts[i] - u * r + v * r
        arc = [
            centre + r * (-v * math.cos(t) + u * math.sin(t))
            for t in (k * (math.pi / 2) / ELBOW_GORES for k in range(ELBOW_GORES + 1))
        ]
        for k in range(ELBOW_GORES):
            _cylinder(parts, arc[k], arc[k + 1], radius, mat, extra=radius * 0.12)
        for k in range(ELBOW_GORES + 1):
            tangent = u * math.cos(k * math.pi / 2 / ELBOW_GORES) + v * math.sin(
                k * math.pi / 2 / ELBOW_GORES
            )
            _ring(parts, arc[k], tangent, radius * 1.06, seam_mat, width=0.01)
    ends = {"start": (pts[0], dirs[0]), "end": (pts[-1], -dirs[-1])}
    for name in collars:
        at, inward = ends[name]
        _cylinder(parts, at, at + inward * 0.05, radius * 1.12, seam_mat)
        _ring(parts, at + inward * 0.004, inward, radius * 1.35, seam_mat, width=0.006)
    if damper and lens[0] > 0.25:
        at, along = pts[0] + dirs[0] * 0.15, dirs[0]
        side = along.cross(Vector((0.0, 0.0, 1.0)))
        if side.length < 0.5:
            side = along.cross(Vector((1.0, 0.0, 0.0)))
        side.normalize()
        handle = at + side * (radius + 0.012)
        parts.add("box", tuple(handle), (0.02, 0.02, 0.02), seam_mat, rotation=_turn_to(side))
        parts.add(
            "box",
            tuple(handle + side * 0.01 + along * 0.02),
            (0.012, 0.012, 0.06),
            seam_mat,
            rotation=_turn_to(along),
        )
    return parts


def trunk_details(points_xyz, width: float, height: float, mat, seam_mat, run: dict) -> Parts:
    """A trunk's drive cleats at each 5 ft joint, strap hangers up to the joists
    about every 1.5 m, end caps (run["caps"]) and a reducer from a larger
    trunk (run["reducer"]: the size it reduces from, over 0.3 m)."""
    parts = Parts()
    pts = [Vector(to_blender(x, z, y)) for x, y, z in points_xyz]
    down = Vector((0.0, 0.0, -1.0))
    for a, b in itertools.pairwise(pts):
        delta = b - a
        length = delta.length
        if length < 1e-6 or abs(delta.z) > 0.5 * length:
            continue
        along = delta.normalized()
        across = along.cross(down).normalized()
        k = 1
        while k * DUCT_JOINT < length - 0.05:
            at = a + along * (k * DUCT_JOINT)
            band = (0.03, width + 0.014, height + 0.014)
            parts.add("box", tuple(at), band, seam_mat, rotation=_frame(along))
            k += 1
        s = HANGER_EVERY / 2
        while s < length:
            at = a + along * s
            bottom = at + down * (height / 2 + 0.0015)
            strap = (0.025, width + 0.008, 0.003)
            parts.add("box", tuple(bottom), strap, seam_mat, rotation=_frame(along))
            for side in (1, -1):
                post = at + across * side * (width / 2 + 0.0015) + Vector((0, 0, 0.015))
                parts.add(
                    "box",
                    tuple(post),
                    (0.025, 0.003, height + 0.03),
                    seam_mat,
                    rotation=_frame(along),
                )
            s += HANGER_EVERY
    if len(pts) >= 2:
        ends = {
            "start": (pts[0], (pts[1] - pts[0]).normalized()),
            "end": (pts[-1], (pts[-1] - pts[-2]).normalized()),
        }
        for name in run.get("caps", []):
            at, along = ends[name]
            outward = -along if name == "start" else along
            parts.add(
                "box",
                tuple(at + outward * 0.005),
                (0.01, width + 0.012, height + 0.012),
                seam_mat,
                rotation=_frame(along),
            )
        if "reducer" in run:
            big_w, big_h = run["reducer"]
            at, along = ends["start"]
            across = along.cross(down).normalized()
            top = at.z + height / 2  # both sizes hang from the joists

            def rect(centre, w, h):
                mid = Vector((centre.x, centre.y, top - h / 2))
                return [
                    tuple(mid + across * sx * (w / 2) + Vector((0, 0, sz * h / 2)))
                    for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))
                ]

            parts.add_hull(rect(at, big_w, big_h), rect(at + along * 0.3, width, height), mat)
    return parts


def _frame(along) -> Matrix:
    """The rotation that gives a box its size as (along, across, up) for a
    horizontal run."""
    x = Vector(along).normalized()
    z = Vector((0.0, 0.0, 1.0))
    y = z.cross(x)
    return Matrix(
        (
            (x.x, y.x, z.x, 0.0),
            (x.y, y.y, z.y, 0.0),
            (x.z, y.z, z.z, 0.0),
            (0.0, 0.0, 0.0, 1.0),
        )
    )


def register_boots(
    layout: dict, fixtures: dict
) -> list[tuple[float, float, float, tuple[float, float]]]:
    """Where each floor or ceiling register and grille sits: plan x, z, the
    height of the boot's middle and the boot's plan size (x, z)."""
    elevation = {lv["id"]: float(lv["elevation"]) for lv in layout["levels"]}
    rooms = {room["id"]: room for room in layout["rooms"]}
    boots = []
    for place in fixtures["placements"]:
        name = place["piece"]
        if not name.startswith(("floor_", "ceiling_")):
            continue
        if not any(word in name for word in ("register", "grille")):
            continue
        part = fixtures["pieces"][name]["parts"][0]
        long, short = part["size"][0], part["size"][1]
        size = (long - 0.04, short - 0.015) if "register" in name else (long - 0.04, short)
        if round(place.get("rotate", 0)) % 180:
            size = (size[1], size[0])
        floor = elevation[rooms[place["room"]].get("level", GROUND)]
        y = part["y"] + floor
        middle = y - 0.08 if name.startswith("floor_") else y + 0.07
        boots.append((place["at"][0], place["at"][1], middle, size))
    return boots


def _boot_at(point, boots):
    x, y, z = point
    for bx, bz, middle, size in boots:
        if abs(bx - x) < 0.06 and abs(bz - z) < 0.06 and abs(middle - y) < 0.2:
            return bx, bz, middle, size
    return None


def line_set(points_xyz, insulation_mat, copper_mat) -> Parts:
    """A heat pump's line set: the insulated suction line and, beside it, the
    bare liquid line."""
    parts = tube(points_xyz, SUCTION_RADIUS, insulation_mat)
    ox, oy, oz = LIQUID_OFFSET
    liquid = [(x + ox, y + oy, z + oz) for x, y, z in points_xyz]
    _merge(parts, tube(liquid, LIQUID_RADIUS, copper_mat))
    return parts


def build_services(layout: dict, services: dict, fixtures: dict) -> None:
    """Electrical circuits from the panel, the furnace's ducts, the HRV's ducts,
    the heat pump's line set and the thermostat's cable (services.json), one
    object per run, coloured by system and tagged with the cable's, duct's or
    line set's item. A run with a section is a rectangular duct; ducts and the
    line set get the detail of a real install (see DUCT_JOINT above)."""
    level = room_levels(layout)
    mats = {
        system: flat_material(f"mat_service_{system}", {"color": spec["color"], "roughness": 0.5})
        for system, spec in services["systems"].items()
    }
    seam = flat_material("mat_duct_seam", {"color": "#7f878e", "roughness": 0.45, "metallic": 0.6})
    insulation = flat_material("mat_line_insulation", {"color": "#1e2023", "roughness": 0.85})
    copper = mats.get("refrigerant")
    boots = register_boots(layout, fixtures)
    for run in services["runs"]:
        radius = run.get("radius", services["systems"][run["system"]]["radius"])
        mat = mats[run["system"]]
        ducted = run["system"] in ("supply", "return") and run["item"] == "sheet_metal_duct"
        if "section" in run:
            points = [list(p) for p in run["points"]]
            if "reducer" in run:
                # the trunk itself starts where the reducer ends
                a, b = points[0], points[1]
                axis = max(range(3), key=lambda k: abs(b[k] - a[k]))
                a[axis] += math.copysign(0.3, b[axis] - a[axis])
            parts = rect_duct(points, *run["section"], mat)
            detail = trunk_details(run["points"], *run["section"], mat, seam, run)
            _merge(parts, detail)
        elif run["system"] == "refrigerant":
            parts = line_set(run["points"], insulation, copper)
        elif ducted:
            first, end = run["points"][0], run["points"][-1]
            start_boot, end_boot = _boot_at(first, boots), _boot_at(end, boots)
            collars = [n for n, b in (("start", start_boot), ("end", end_boot)) if b is None]
            parts = round_duct(
                run["points"],
                radius,
                mat,
                seam,
                collars,
                damper=run["system"] == "supply" and start_boot is None,
            )
            for boot in (start_boot, end_boot):
                if boot:
                    bx, bz, middle, (sx, sz) = boot
                    plan_box(
                        parts,
                        bx - sx / 2,
                        bx + sx / 2,
                        bz - sz / 2,
                        bz + sz / 2,
                        middle - 0.06,
                        middle + 0.06,
                        mat,
                    )
        else:
            parts = tube(run["points"], radius, mat)
        parts.object(
            f"fixture__{run['room']}__services_{run['id']}__{run['item']}",
            extras={
                "item": run["item"],
                "room": run["room"],
                "level": level[run["room"]],
                **heating_of(run),
            },
        )


def _merge(parts: Parts, extra: Parts) -> None:
    """Moves extra's shapes into parts, keeping each face's material."""
    mesh = bpy.data.meshes.new("merge_tmp")
    extra.bm.to_mesh(mesh)
    extra.bm.free()
    slots = [parts._slot(mat) for mat in extra.slots]
    count = len(mesh.polygons)
    parts.bm.from_mesh(mesh)
    for face in list(parts.bm.faces)[-count:]:
        face.material_index = slots[face.material_index] if slots else 0
    bpy.data.meshes.remove(mesh)


def build_structure(structure: dict) -> None:
    """The framing and foundation (structure.json): every member a box along
    its own axis, one object per room, kind and item, tagged with the item.
    The app shows them only in its framing view."""
    mats = {
        name: flat_material(f"mat_structure_{name}", {"color": spec["color"], "roughness": 0.8})
        for name, spec in structure["materials"].items()
    }
    groups: dict[tuple[str, str, str], tuple[Parts, str]] = {}
    for m in structure["members"]:
        key = (m["room"], m["kind"], m["item"])
        if key not in groups:
            groups[key] = (Parts(), m["level"])
        a, b = m["a"], m["b"]
        along = max(range(3), key=lambda i: abs(b[i] - a[i]))
        across = 0 if m["across"] == "x" else 2
        extent = [0.0, 0.0, 0.0]
        extent[along] = abs(b[along] - a[along])
        extent[across] = m["size"][0]
        extent[3 - along - across] = m["size"][1]
        x, y, z = ((a[i] + b[i]) / 2 for i in range(3))
        groups[key][0].add(
            "box", to_blender(x, z, y), (extent[0], extent[2], extent[1]), mats[m["material"]]
        )
    for (room, kind, item), (parts, level) in groups.items():
        parts.object(
            f"fixture__{room}__structure_{kind}__{item}",
            extras={"item": item, "room": room, "level": level},
        )


def build_ventilation(ventilation: dict) -> None:
    """Exhaust ducts as silver tubes, one object per fan, and a wall cap on the
    outside face of the wall where each duct ends; tagged with their items."""
    import math

    duct_mat = flat_material("mat_duct", {"color": "#c9ccd0", "roughness": 0.35, "metallic": 0.6})
    cap_mat = flat_material("mat_wall_cap", {"color": "#f1f1ee", "roughness": 0.5})
    for fan in ventilation["fans"]:
        radius = 0.055
        parts = Parts()
        points = [to_blender(x, z, y) for x, y, z in fan["duct"]["points"]]
        for a, b in itertools.pairwise(points):
            delta = [b[i] - a[i] for i in range(3)]
            length = math.sqrt(sum(c * c for c in delta))
            if length < 1e-6:
                continue
            centre = tuple((a[i] + b[i]) / 2 for i in range(3))
            axis = max(range(3), key=lambda i: abs(delta[i]))
            rotation = {
                0: Matrix.Rotation(math.pi / 2, 4, "Y"),
                1: Matrix.Rotation(math.pi / 2, 4, "X"),
                2: None,
            }[axis]
            parts.add(
                "cylinder", centre, (2 * radius, 2 * radius, length), duct_mat, rotation=rotation
            )
        for point in points[1:-1]:
            parts.add("sphere", point, (2.2 * radius, 2.2 * radius, 2.2 * radius), duct_mat)
        parts.object(
            f"fixture__{fan['room']}__ventilation_{fan['id']}__{fan['duct']['item']}",
            extras={"item": fan["duct"]["item"], "room": fan["room"], "level": GROUND},
        )
        # the cap: a hood on the outside face, facing the direction the duct runs
        a, b = points[-2], points[-1]
        delta = [b[i] - a[i] for i in range(3)]
        axis = max(range(2), key=lambda i: abs(delta[i]))
        sign = 1 if delta[axis] > 0 else -1
        centre = list(b)
        centre[axis] += sign * 0.04
        size = [0.2, 0.2, 0.2]
        size[axis] = 0.08
        cap = Parts()
        cap.add("box", tuple(centre), tuple(size), cap_mat)
        cap.object(
            f"fixture__{fan['room']}__wall_cap_{fan['id']}__{fan['outlet']['item']}",
            extras={"item": fan["outlet"]["item"], "room": fan["room"], "level": GROUND},
        )


JOINERY = {
    "frame_white": {"color": "#f4f4f1", "roughness": 0.45},
    "door_white": {"color": "#efece6", "roughness": 0.4},
    "door_entry": {"color": "#3d4b57", "roughness": 0.35},
}


# Floors without a photo texture: bare concrete, loose-fill insulation, lawn
FLAT_FLOORS = {
    "utility": {"color": "#a9a69f", "roughness": 0.9},
    "attic": {"color": "#e6cf9c", "roughness": 1.0},
    "yard": {"color": "#7f9f5c", "roughness": 1.0},
}
OUTSIDE = {
    "siding": {"color": "#e2ded3", "roughness": 0.6},
    "trim": {"color": "#f3f2ee", "roughness": 0.5},
    "shingle": {"color": "#4b4c50", "roughness": 0.9},
    "parging": {"color": "#a7a39b", "roughness": 0.95},
    "sheathing": {"color": "#c9ab7a", "roughness": 0.85},
    "rafter": {"color": "#d2b48a", "roughness": 0.8},
    "metal": {"color": "#eeeeea", "roughness": 0.4, "metallic": 0.3},
    "glass": {"color": "#2e3a40", "roughness": 0.1},
    "lawn": {"color": "#86a565", "roughness": 1.0},
}


def build_floors(layout: dict, materials: dict, flat: dict) -> None:
    for room in layout["rooms"]:
        if not room.get("floor", True):
            continue
        base = elevation_of(layout, room)
        lift = room.get("floorLift", 0.0)
        rect = {"x": room["x"], "z": room["z"], "width": room["width"], "depth": room["depth"]}
        cx, cz = rect_centre(rect)
        texture = TEXTURES["rooms"].get(room["id"])
        mat = materials[texture] if texture else flat[f"floor_{room['id']}"]
        thickness = FLOOR_THICKNESS + lift
        box(
            f"floor__{room['id']}",
            to_blender(cx, cz, base + lift - thickness / 2),
            (rect["width"], rect["depth"], thickness),
            mat,
            extras={"level": level_of(room)},
        )
        shower = room.get("shower")
        if shower:
            sx, sz = rect_centre(shower)
            box(
                f"shower__{room['id']}",
                to_blender(sx, sz, base + SHOWER_THICKNESS / 2),
                (shower["width"], shower["depth"], SHOWER_THICKNESS),
                materials[TEXTURES["shower"]],
                extras={"level": level_of(room)},
            )


class Roof:
    """A gable roof over the main floor, its ridge running east-west.

    Plan z and height are mapped onto each slope: `along` runs from the eave
    edge up to the ridge, `out` is measured off the top of the rafters."""

    RAFTER = 0.14  # 2x6 on edge
    HEEL = 0.3  # raised heel: room for the attic insulation over the walls

    def __init__(self, layout: dict) -> None:
        self.x0, self.x1, self.z0, self.z1 = footprint(layout)
        ground = levels(layout)[GROUND]
        self.top = float(ground["elevation"]) + float(ground["wallHeight"])
        roof = layout.get("roof", {"pitch": 0.5, "overhang": 0.3})
        self.pitch = float(roof["pitch"])
        self.overhang = float(roof["overhang"])
        self.ridge_z = (self.z0 + self.z1) / 2
        self.angle = math.atan(self.pitch)

    def deck_y(self, z: float) -> float:
        """Height of the top of the rafters above plan z."""
        run = min(z - self.z0, self.z1 - z)
        return self.top + self.HEEL + self.pitch * run

    @property
    def ridge_y(self) -> float:
        return self.deck_y(self.ridge_z)

    def slope(self, parts: Parts, side: str, x0, x1, out0, out1, mat, along=None) -> None:
        """A layer on one slope, out0..out1 off the top of the rafters, along
        the slope over along = (from, to) metres from the eave edge (all of it
        when omitted)."""
        run = self.ridge_z - self.z0 + self.overhang
        full = run / math.cos(self.angle)
        a0, a1 = along or (0.0, full)
        mid = (a0 + a1) / 2
        out = (out0 + out1) / 2
        dz, dy = math.cos(self.angle), math.sin(self.angle)
        if side == "north":
            ez, ey = self.z0 - self.overhang, self.deck_y(self.z0) - self.pitch * self.overhang
            cz, cy = ez + dz * mid - dy * out, ey + dy * mid + dz * out
            theta = -self.angle
        else:
            ez, ey = self.z1 + self.overhang, self.deck_y(self.z1) - self.pitch * self.overhang
            cz, cy = ez - dz * mid + dy * out, ey + dy * mid + dz * out
            theta = self.angle
        parts.add(
            "box",
            to_blender((x0 + x1) / 2, cz, cy),
            (x1 - x0, a1 - a0, out1 - out0),
            mat,
            rotation=Matrix.Rotation(theta, 4, "X"),
        )

    def gable(self, top_offset: float = 0.0) -> list[tuple[float, float]]:
        """The triangle between the wall plate and the roof deck, as Blender
        (y, up) points, for a gable end wall."""
        return [
            (-self.z0, self.top),
            (-self.z1, self.top),
            (-self.ridge_z, self.ridge_y + top_offset),
        ]


def build_attic(layout: dict, wall_mat, flat: dict) -> None:
    """Rafters, the roof sheathing seen from inside, and the gable end walls."""
    roof = Roof(layout)
    t = layout["wallThickness"]
    o = roof.overhang
    attic = {"room": "attic", "level": "attic"}
    # each slope is its own object, so the app can lift away the one nearer the camera
    for side in ("north", "south"):
        rafters = Parts()
        x = roof.x0 + 0.02
        while x < roof.x1:
            roof.slope(rafters, side, x, x + 0.04, -Roof.RAFTER, 0.0, flat["out_rafter"])
            x += 0.6
        rafters.object(
            f"fixture__attic__rafters_{side}__lumber_2x6",
            extras={**attic, "item": "lumber_2x6", "slope": side},
        )
        deck = Parts()
        roof.slope(deck, side, roof.x0 - o, roof.x1 + o, 0.0, 0.016, flat["out_sheathing"])
        deck.object(
            f"fixture__attic__roof_deck_{side}__osb_sheathing",
            extras={**attic, "item": "osb_sheathing", "slope": side},
        )
    ridge = Parts()
    plan_box(
        ridge,
        roof.x0,
        roof.x1,
        roof.ridge_z - 0.02,
        roof.ridge_z + 0.02,
        roof.ridge_y - 0.2,
        roof.ridge_y,
        flat["out_rafter"],
    )
    ridge.object("fixture__attic__ridge_board_0__lvl_beam", extras={**attic, "item": "lvl_beam"})
    for index, x in enumerate((roof.x0, roof.x1)):
        gable = Parts()
        gable.add_prism(roof.gable(), x - t / 2, x + t / 2, wall_mat)
        gable.object(f"wall__v_{round(x * 1000)}_attic__{index}", extras={"level": "attic"})


def build_outside(layout: dict, flat: dict) -> None:
    """The outside of the house: siding, the parged foundation, the roof with
    its shingles, ridge vent, soffit, fascia, gutters and downspouts, and the
    lawn around it. Everything here belongs to the outside walls and roof."""
    roof = Roof(layout)
    t = layout["wallThickness"]
    o = roof.overhang
    x0, x1, z0, z1 = roof.x0, roof.x1, roof.z0, roof.z1
    grade = float(levels(layout)["outside"]["elevation"])
    rooms = {room["id"]: room for room in layout["rooms"]}
    facade = {"room": "facade", "level": "outside"}

    def tagged(parts: Parts, name: str, item: str) -> None:
        parts.object(f"fixture__facade__{name}__{item}", extras={**facade, "item": item})

    # openings on the outside wall lines of each storey, as (line, from, to, bottom, top)
    holes: list[tuple[tuple[str, float], float, float, float, float]] = []
    for opening in layout.get("openings", []):
        room = rooms[opening["room"]]
        line = side_line(room, opening["side"])
        if not (
            (line[0] == "h" and line[1] in (z0, z1)) or (line[0] == "v" and line[1] in (x0, x1))
        ):
            continue
        base = elevation_of(layout, room) + opening.get("sill", 0.0)
        a0, a1 = opening["centre"] - opening["width"] / 2, opening["centre"] + opening["width"] / 2
        holes.append(((line[0], round(line[1], 3)), a0, a1, base, base + opening["height"]))

    sides = {
        "north": (("h", z0), -1, x0, x1),
        "south": (("h", z1), 1, x0, x1),
        "west": (("v", x0), -1, z0, z1),
        "east": (("v", x1), 1, z0, z1),
    }

    def clad(parts: Parts, side: str, bottom: float, top: float, depth: float, mat) -> None:
        """A skin on the outer face of one wall from bottom to top, with holes."""
        line, outward, lo, hi = sides[side]
        n0, n1 = sorted((outward * t / 2, outward * (t / 2 + depth)))
        lo, hi = lo - t / 2 - depth, hi + t / 2 + depth
        cuts = sorted(
            (a0, a1, b, c)
            for (ln, a0, a1, b, c) in holes
            if ln == (line[0], round(line[1], 3)) and c > bottom and b < top
        )
        cursor = lo
        for a0, a1, b, c in cuts:
            line_box(parts, line, cursor, a0, bottom, top, n0, n1, mat)
            if b > bottom:
                line_box(parts, line, a0, a1, bottom, b, n0, n1, mat)
            if c < top:
                line_box(parts, line, a0, a1, c, top, n0, n1, mat)
            cursor = a1
        line_box(parts, line, cursor, hi, bottom, top, n0, n1, mat)

    siding = Parts()
    parging = Parts()
    for side in sides:
        clad(siding, side, 0.0, roof.top, 0.02, flat["out_siding"])
        clad(parging, side, grade - 0.02, 0.0, 0.03, flat["out_parging"])
    for x, outward in ((x0, -1), (x1, 1)):
        a, b = sorted((x + outward * t / 2, x + outward * (t / 2 + 0.02)))
        siding.add_prism(roof.gable(-0.02), a, b, flat["out_siding"])
    tagged(siding, "siding_0", "vinyl_siding")
    tagged(parging, "foundation_0", "parging_mix")

    # the basement windows, seen from outside: their glass in the foundation
    wells = Parts()
    for line, a0, a1, b, c in holes:
        if c > 0.0:
            continue
        side = next(k for k, v in sides.items() if (v[0][0], round(v[0][1], 3)) == line)
        outward = sides[side][1]
        n0, n1 = sorted((outward * (t / 2 + 0.031), outward * (t / 2 + 0.035)))
        line_box(wells, line, a0, a1, b, c, n0, n1, flat["out_glass"])
        n0, n1 = sorted((outward * (t / 2 + 0.03), outward * (t / 2 + 0.06)))
        line_box(wells, line, a0 - 0.04, a1 + 0.04, b - 0.04, b, n0, n1, flat["out_trim"])
    tagged(wells, "basement_windows_0", "basement_window")

    shingles = Parts()
    for side in ("north", "south"):
        roof.slope(shingles, side, x0 - o - 0.02, x1 + o + 0.02, 0.016, 0.028, flat["out_shingle"])
    tagged(shingles, "roof_0", "asphalt_shingle")
    ridge = Parts()
    plan_box(
        ridge,
        x0 + 0.4,
        x1 - 0.4,
        roof.ridge_z - 0.16,
        roof.ridge_z + 0.16,
        roof.ridge_y + 0.02,
        roof.ridge_y + 0.07,
        flat["out_shingle"],
    )
    tagged(ridge, "ridge_vent_0", "ridge_vent")

    edge = roof.deck_y(z0) - roof.pitch * o  # top of the rafters at the eave edge
    eave = edge - 0.2
    soffit, fascia, gutters = Parts(), Parts(), Parts()
    for z_wall, outward in ((z0, -1), (z1, 1)):
        za, zb = sorted((z_wall + outward * t / 2, z_wall + outward * o))
        plan_box(soffit, x0 - o, x1 + o, za, zb, eave - 0.01, eave, flat["out_trim"])
        zf = z_wall + outward * o
        fa, fb = sorted((zf, zf + outward * 0.02))
        plan_box(fascia, x0 - o, x1 + o, fa, fb, eave - 0.01, edge + 0.02, flat["out_trim"])
        ga, gb = sorted((zf + outward * 0.02, zf + outward * 0.14))
        plan_box(gutters, x0 - o, x1 + o, ga, gb, eave, eave + 0.1, flat["out_metal"])
    for x, outward in ((x0, -1), (x1, 1)):
        xa, xb = sorted((x + outward * t / 2, x + outward * o))
        plan_box(soffit, xa, xb, z0 - o, z1 + o, eave - 0.01, eave, flat["out_trim"])
    tagged(soffit, "soffit_0", "soffit")
    tagged(fascia, "fascia_0", "fascia_cover")
    tagged(gutters, "gutter_0", "gutter")

    for index, (x, z_wall, outward) in enumerate(
        ((x0 + 0.25, z0, -1), (x1 - 0.25, z0, -1), (x0 + 0.25, z1, 1), (x1 - 0.25, z1, 1))
    ):
        pipe = Parts()
        zd = z_wall + outward * (t / 2 + 0.06)
        zg = z_wall + outward * (o + 0.08)
        a, b = sorted((zd, zg))
        plan_box(pipe, x - 0.035, x + 0.035, a, b, eave - 0.05, eave + 0.02, flat["out_metal"])
        plan_box(
            pipe, x - 0.035, x + 0.035, zd - 0.035, zd + 0.035, grade + 0.1, eave, flat["out_metal"]
        )
        a, b = sorted((zd, zd + outward * 0.9))
        plan_box(pipe, x - 0.035, x + 0.035, a, b, grade, grade + 0.07, flat["out_metal"])
        tagged(pipe, f"downspout_{index}", "downspout")

    vent = Parts()
    vz = roof.z0 + 1.6
    low = roof.deck_y(vz - 0.12) + 0.02
    plan_box(vent, x0 + 2.0, x0 + 2.3, vz - 0.12, vz + 0.12, low, low + 0.28, flat["out_shingle"])
    tagged(vent, "roof_vent_0", "roof_vent")

    lawn = Parts()
    plan_box(lawn, x0 - 6, x1 + 6, z0 - 8, z1 + 6, grade - 0.06, grade - 0.005, flat["out_lawn"])
    lawn.object("floor__grade", extras={"level": "outside"})


def build(
    layout: dict,
    fixtures: dict,
    plumbing: dict,
    ventilation: dict,
    services: dict,
    structure: dict,
) -> None:
    materials = {role: textured_material(role) for role in TEXTURES["sets"]}
    flat = {
        name: flat_material(f"mat_{name}", spec)
        for name, spec in {**fixtures["materials"], **JOINERY}.items()
    }
    flat.update(
        {
            f"floor_{room}": flat_material(f"mat_floor_{room}", spec)
            for room, spec in FLAT_FLOORS.items()
        }
    )
    flat.update(
        {f"out_{name}": flat_material(f"mat_out_{name}", spec) for name, spec in OUTSIDE.items()}
    )

    build_floors(layout, materials, flat)
    build_walls(layout, materials[TEXTURES["walls"]], flat)
    build_fixtures(layout, fixtures, flat)
    build_baseboards(layout, flat)
    build_plumbing(layout, plumbing)
    build_ventilation(ventilation)
    build_services(layout, services, fixtures)
    build_structure(structure)
    if "attic" in levels(layout):
        build_attic(layout, materials[TEXTURES["walls"]], flat)
    if "outside" in levels(layout):
        build_outside(layout, flat)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--layout", required=True, type=Path)
    parser.add_argument(
        "--fixtures", type=Path, help="defaults to fixtures.json next to the layout"
    )
    parser.add_argument("--out", required=True, type=Path)
    options = parser.parse_args(args_after_dashes())

    layout = json.loads(options.layout.read_text(encoding="utf-8"))
    fixtures_path = options.fixtures or options.layout.with_name("fixtures.json")
    fixtures = json.loads(fixtures_path.read_text(encoding="utf-8"))
    plumbing = json.loads(options.layout.with_name("plumbing.json").read_text(encoding="utf-8"))
    ventilation = json.loads(
        options.layout.with_name("ventilation.json").read_text(encoding="utf-8")
    )
    services = json.loads(options.layout.with_name("services.json").read_text(encoding="utf-8"))
    structure = json.loads(options.layout.with_name("structure.json").read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    build(layout, fixtures, plumbing, ventilation, services, structure)

    options.out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(options.out),
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_image_format="AUTO",
        export_extras=True,
    )
    print(f"wrote {options.out}")


if __name__ == "__main__":
    main()
