"""Write apps/web/src/house/structure.json: the framing and foundation of the
example house, member by member, from layout.json.

    python3 tools/house-model/structure.py
    npx prettier --write apps/web/src/house/structure.json

What it frames, in metres on the plan (x east, z south, y up from the ground
floor's finished floor), as a typical Quebec wood-frame house is built:

- footings: a concrete strip under the foundation walls, and a pad under each
  basement post;
- the sill: a foam gasket and a treated plate on top of the foundation;
- the ground floor: joists running north-south at 400 mm, a rim joist round
  the edge, a laminated beam under the bearing wall, on two steel posts, the
  joists hung on it, and the stairwell framed with doubled trimmers;
- the ground-floor walls: 2x6 outside walls and 2x4 partitions, studs at
  400 mm with plates, and each door and window framed with king and jack
  studs, a header, a rough sill and cripples;
- the ceiling joists, beside the rafters build_house.py already draws.

Member sizes are those of a typical house of this size; a designer or the
lumber supplier's span tables size them for a real one. The 3D model draws the
members (build_house.py) and the app counts them per room (structure.ts).
"""

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOUSE = ROOT / "apps/web/src/house"
LAYOUT = json.loads((HOUSE / "layout.json").read_text(encoding="utf-8"))

PLY = 0.038  # thickness of dimension lumber
STUD_2X4, STUD_2X6 = 0.089, 0.14
JOIST = 0.235  # 2x10
CEILING_JOIST = 0.14  # 2x6
HEADER = 0.184  # 2x8, two plies
BEAM_W, BEAM_H = 0.133, JOIST  # three-ply LVL, flush with the joists
SPACING = 0.4
RAFTER_SPACING = 0.6
FLOOR = 0.08  # finish and subfloor over the joists, as the model draws it
WALL_H = LAYOUT["levels"][1]["wallHeight"]
BASEMENT = LAYOUT["levels"][0]["elevation"]
SHEET = 1.22 * 2.44  # a 4x8 panel
PLATE_LENGTH = 2.44

GROUND_ROOMS = [r for r in LAYOUT["rooms"] if r["level"] == "ground"]
BASEMENT_ROOMS = [r for r in LAYOUT["rooms"] if r["level"] == "basement"]
X0, X1 = 0.0, max(r["x"] + r["width"] for r in GROUND_ROOMS)
Z0, Z1 = 0.0, max(r["z"] + r["depth"] for r in GROUND_ROOMS)
BEAM_Z = 4.5  # under the wall between the front and back rooms
POSTS_X = (3.0, 6.0)
STAIRWELL = (4.38, 5.32)  # x range of the basement stairs' opening, south of the beam

members: list[dict] = []
counts: dict[tuple[str, str], float] = {}


def r3(v: float) -> float:
    return round(v + 0.0, 3)


def room_at(x: float, z: float, rooms: list[dict]) -> str:
    for r in rooms:
        if (
            r["x"] - 1e-6 <= x <= r["x"] + r["width"] + 1e-6
            and r["z"] - 1e-6 <= z <= r["z"] + r["depth"] + 1e-6
        ):
            return r["id"]
    # nearest room by centre
    return min(
        rooms,
        key=lambda r: (r["x"] + r["width"] / 2 - x) ** 2 + (r["z"] + r["depth"] / 2 - z) ** 2,
    )["id"]


def member(kind, item, a, b, size, across, room, level, material="lumber", counted=True):
    members.append(
        {
            "kind": kind,
            "item": item,
            "room": room,
            "level": level,
            "material": material,
            "a": [r3(c) for c in a],
            "b": [r3(c) for c in b],
            "size": [r3(size[0]), r3(size[1])],
            "across": across,
            **({} if counted else {"counted": False}),
        }
    )


def count(room: str, item: str, n: float) -> None:
    counts[(room, item)] = counts.get((room, item), 0) + n


# --- foundation -----------------------------------------------------------
FOOT_W, FOOT_TOP, FOOT_BOTTOM = 0.5, BASEMENT - 0.1, BASEMENT - 0.3
for z in (Z0, Z1):
    member(
        "footing",
        "concrete_mix",
        (X0 - FOOT_W / 2, (FOOT_TOP + FOOT_BOTTOM) / 2, z),
        (X1 + FOOT_W / 2, (FOOT_TOP + FOOT_BOTTOM) / 2, z),
        (FOOT_W, FOOT_TOP - FOOT_BOTTOM),
        "z",
        room_at(X0 + 1, z, BASEMENT_ROOMS),
        "basement",
        "concrete",
        counted=False,
    )
for x in (X0, X1):
    member(
        "footing",
        "concrete_mix",
        (x, (FOOT_TOP + FOOT_BOTTOM) / 2, Z0 + FOOT_W / 2),
        (x, (FOOT_TOP + FOOT_BOTTOM) / 2, Z1 - FOOT_W / 2),
        (FOOT_W, FOOT_TOP - FOOT_BOTTOM),
        "x",
        room_at(x, Z1 / 2, BASEMENT_ROOMS),
        "basement",
        "concrete",
        counted=False,
    )
for x in POSTS_X:
    room = room_at(x, BEAM_Z, BASEMENT_ROOMS)
    member(
        "footing",
        "concrete_mix",
        (x - 0.3, BASEMENT - 0.25, BEAM_Z),
        (x + 0.3, BASEMENT - 0.25, BEAM_Z),
        (0.6, 0.3),
        "z",
        room,
        "basement",
        "concrete",
        counted=False,
    )

# --- sill: gasket and treated plate on the foundation ---------------------
JOIST_TOP = -FLOOR
JOIST_BOTTOM = JOIST_TOP - JOIST
SILL_TOP = JOIST_BOTTOM
for item, top, height, material in (
    ("pressure_treated_lumber", SILL_TOP, PLY, "treated"),
    ("sill_gasket", SILL_TOP - PLY, 0.006, "gasket"),
):
    y = top - height / 2
    for z in (Z0 + STUD_2X6 / 2, Z1 - STUD_2X6 / 2):
        member(
            "sill",
            item,
            (X0, y, z),
            (X1, y, z),
            (STUD_2X6, height),
            "z",
            room_at(X1 / 2, z, BASEMENT_ROOMS),
            "basement",
            material,
        )
    for x in (X0 + STUD_2X6 / 2, X1 - STUD_2X6 / 2):
        member(
            "sill",
            item,
            (x, y, Z0 + STUD_2X6),
            (x, y, Z1 - STUD_2X6),
            (STUD_2X6, height),
            "x",
            room_at(x, Z1 / 2, BASEMENT_ROOMS),
            "basement",
            material,
        )

# --- ground floor ---------------------------------------------------------
y_joist = (JOIST_TOP + JOIST_BOTTOM) / 2
for z in (Z0 + PLY / 2, Z1 - PLY / 2):  # rim joists
    member(
        "rim_joist",
        "floor_joist_lumber",
        (X0, y_joist, z),
        (X1, y_joist, z),
        (PLY, JOIST),
        "z",
        room_at(X1 / 2, z, GROUND_ROOMS),
        "ground",
    )
beam_y = JOIST_TOP - BEAM_H / 2
member(
    "beam",
    "lvl_beam",
    (X0 + STUD_2X6, beam_y, BEAM_Z),
    (X1 - STUD_2X6, beam_y, BEAM_Z),
    (BEAM_W, BEAM_H),
    "z",
    room_at(X1 / 2, BEAM_Z, BASEMENT_ROOMS),
    "basement",
    "engineered",
)
for x in POSTS_X:
    member(
        "post",
        "adjustable_steel_post",
        (x, BASEMENT, BEAM_Z),
        (x, JOIST_TOP - BEAM_H, BEAM_Z),
        (0.09, 0.09),
        "x",
        room_at(x, BEAM_Z, BASEMENT_ROOMS),
        "basement",
        "steel",
    )

joist_xs = [X0 + PLY / 2]
x = SPACING
while x < X1 - 0.05:
    joist_xs.append(x)
    x = r3(x + SPACING)
joist_xs.append(X1 - PLY / 2)
north_span = (Z0 + PLY, BEAM_Z - BEAM_W / 2)
south_span = (BEAM_Z + BEAM_W / 2, Z1 - PLY)
for x in joist_xs:
    end = x in (joist_xs[0], joist_xs[-1])
    for z0, z1 in (north_span, south_span):
        if z0 > BEAM_Z and STAIRWELL[0] < x < STAIRWELL[1]:
            continue  # the stairwell
        room = room_at(x, (z0 + z1) / 2, GROUND_ROOMS)
        member(
            "joist",
            "floor_joist_lumber",
            (x, y_joist, z0),
            (x, y_joist, z1),
            (PLY, JOIST),
            "x",
            room,
            "ground",
        )
        if not end:  # hung on the beam
            count(room, "joist_hanger", 1)
for edge, side in ((STAIRWELL[0], -1), (STAIRWELL[1], 1)):
    for ply in (0.5, 1.5):  # doubled trimmers on each side of the stairwell
        x = edge + side * PLY * ply
        room = room_at(x, sum(south_span) / 2, GROUND_ROOMS)
        member(
            "trimmer",
            "floor_joist_lumber",
            (x, y_joist, south_span[0]),
            (x, y_joist, south_span[1]),
            (PLY, JOIST),
            "x",
            room,
            "ground",
        )
        count(room, "joist_hanger", 1)

# --- ground-floor walls ---------------------------------------------------


def wall_lines() -> dict[tuple[str, float], list[list[float]]]:
    spans: dict[tuple[str, float], list[tuple[float, float]]] = {}
    for r in GROUND_ROOMS:
        x, z, w, d = r["x"], r["z"], r["width"], r["depth"]
        for key, span in (
            (("h", r3(z)), (x, x + w)),
            (("h", r3(z + d)), (x, x + w)),
            (("v", r3(x)), (z, z + d)),
            (("v", r3(x + w)), (z, z + d)),
        ):
            spans.setdefault(key, []).append(span)
    merged: dict[tuple[str, float], list[list[float]]] = {}
    for key, items in spans.items():
        out: list[list[float]] = []
        for a, b in sorted(items):
            if out and a <= out[-1][1] + 1e-6:
                out[-1][1] = max(out[-1][1], b)
            else:
                out.append([a, b])
        merged[key] = out
    return merged


LINES = wall_lines()


def exterior(key: tuple[str, float]) -> bool:
    axis, at = key
    return at in ((Z0, Z1) if axis == "h" else (X0, X1))


def depth_of(key: tuple[str, float]) -> float:
    return STUD_2X6 if exterior(key) else STUD_2X4


def bearing(key: tuple[str, float]) -> bool:
    return exterior(key) and key[0] == "h" or key == ("h", BEAM_Z)


def crossing(key: tuple[str, float], end: float) -> float:
    """How far a wall running across this line's end reaches over it, if one does:
    half its depth, or all of it for an outside wall, whose outer face is on the line."""
    axis, at = key
    other = "v" if axis == "h" else "h"
    for (a2, at2), spans in LINES.items():
        if (
            a2 == other
            and abs(at2 - end) < 1e-6
            and any(lo - 1e-6 <= at <= hi + 1e-6 for lo, hi in spans)
        ):
            d = depth_of((a2, at2))
            return d if exterior((a2, at2)) else d / 2
    return 0.0


def centre_of(key: tuple[str, float]) -> float:
    """Where the wall's centre sits: an outside wall stands inside its line, on
    the edge of the floor; a partition is centred on its line."""
    axis, at = key
    if not exterior(key):
        return at
    low = X0 if axis == "v" else Z0
    return at + STUD_2X6 / 2 if abs(at - low) < 1e-6 else at - STUD_2X6 / 2


def point(key, along: float, y: float) -> tuple[float, float, float]:
    axis, _ = key
    at = centre_of(key)
    return (along, y, at) if axis == "h" else (at, y, along)


def wall_room(key, along: float) -> str:
    axis, at = key
    for off in (-0.1, 0.1):
        x, z = (along, at + off) if axis == "h" else (at + off, along)
        if X0 < x < X1 and Z0 < z < Z1:
            return room_at(x, z, GROUND_ROOMS)
    return GROUND_ROOMS[0]["id"]


def side_key(o: dict) -> tuple[str, float]:
    r = next(r for r in GROUND_ROOMS if r["id"] == o["room"])
    return {
        "north": ("h", r3(r["z"])),
        "south": ("h", r3(r["z"] + r["depth"])),
        "west": ("v", r3(r["x"])),
        "east": ("v", r3(r["x"] + r["width"])),
    }[o["side"]]


OPENINGS: dict[tuple[str, float], list[dict]] = {}
for o in LAYOUT["openings"]:
    if any(r["id"] == o["room"] for r in GROUND_ROOMS):
        OPENINGS.setdefault(side_key(o), []).append(o)

PLATE_LOW = (0.0, PLY)
TOP_PLATES = (WALL_H - 2 * PLY, WALL_H)
STUD_Y = (PLY, WALL_H - 2 * PLY)


def frame_wall(key: tuple[str, float], lo: float, hi: float) -> None:
    """Frame one run of wall: plates, studs, and each opening's framing."""
    axis = key[0]
    depth = depth_of(key)
    ext = exterior(key)
    stud_item = "lumber_2x6" if ext else "framing_stud"
    across = "z" if axis == "h" else "x"
    if ext and axis == "h":  # the long walls run through; the end walls fit between
        start, end = lo, hi
    else:
        start, end = lo + crossing(key, lo), hi - crossing(key, hi)
    openings = sorted(
        (o for o in OPENINGS.get(key, []) if lo <= o["centre"] <= hi), key=lambda o: o["centre"]
    )
    rough = [
        (o, o["centre"] - o["width"] / 2 - 0.01, o["centre"] + o["width"] / 2 + 0.01)
        for o in openings
    ]
    # plates: the bottom plate stops at a door or an opening down to the floor
    gaps = [(a, b) for o, a, b in rough if o.get("sill", 0) == 0]
    pieces, cursor = [], start
    for a, b in gaps:
        pieces.append((cursor, a - PLY))
        cursor = b + PLY
    pieces.append((cursor, end))

    def plate(p0: float, p1: float, y: float) -> None:
        # in lengths a store sells (8 ft), so each piece is counted in its room
        n = max(1, math.ceil((p1 - p0) / PLATE_LENGTH - 1e-6))
        for i in range(n):
            q0, q1 = p0 + (p1 - p0) * i / n, p0 + (p1 - p0) * (i + 1) / n
            member(
                "plate",
                stud_item,
                point(key, q0, y),
                point(key, q1, y),
                (depth, PLY),
                across,
                wall_room(key, (q0 + q1) / 2),
                "ground",
            )

    for p0, p1 in pieces:
        if p1 - p0 > 0.01:
            plate(p0, p1, sum(PLATE_LOW) / 2)
    for ply in (0, 1):
        plate(start, end, TOP_PLATES[0] + PLY * (ply + 0.5))

    def stud(along: float, y0: float, y1: float, kind: str = "stud") -> None:
        member(
            kind,
            stud_item,
            point(key, along, y0),
            point(key, along, y1),
            (PLY, depth),
            "z" if axis == "v" else "x",
            wall_room(key, along),
            "ground",
        )

    busy = [(start, start + PLY), (end - PLY, end)]
    stud(start + PLY / 2, *STUD_Y)
    stud(end - PLY / 2, *STUD_Y)
    for o, a, b in rough:
        sill = o.get("sill", 0.0)
        head = sill + o["height"] + 0.01
        header_h = HEADER if (bearing(key) or ext) else PLY
        header_item = "floor_joist_lumber" if header_h == HEADER else stud_item
        for along in (a - PLY / 2, b + PLY / 2):  # jacks
            stud(along, PLY, head, "jack")
        for along in (a - 1.5 * PLY, b + 1.5 * PLY):  # kings
            stud(along, *STUD_Y, kind="king")
        busy.append((a - 2 * PLY, b + 2 * PLY))
        for ply in (-0.25, 0.25) if header_h == HEADER else (0,):
            y = head + header_h / 2
            p0, p1 = point(key, a - PLY, y), point(key, b + PLY, y)
            if header_h == HEADER:  # two plies side by side across the wall
                off = ply * depth
                p0 = (
                    p0[0] + (off if axis == "v" else 0),
                    y,
                    p0[2] + (off if axis == "h" else 0),
                )
                p1 = (
                    p1[0] + (off if axis == "v" else 0),
                    y,
                    p1[2] + (off if axis == "h" else 0),
                )
            member(
                "header",
                header_item,
                p0,
                p1,
                (PLY if header_h == HEADER else depth, header_h),
                across,
                wall_room(key, o["centre"]),
                "ground",
            )
        top_of_header = head + header_h
        cripple_at = a + SPACING / 2
        while cripple_at < b:
            if STUD_Y[1] - top_of_header > 0.05:
                stud(cripple_at, top_of_header, STUD_Y[1], "cripple")
            if sill > 0:
                stud(cripple_at, PLY, sill - 0.01 - PLY, "cripple")
            cripple_at += SPACING
        if sill > 0:
            y = sill - 0.01 - PLY / 2
            member(
                "rough_sill",
                stud_item,
                point(key, a, y),
                point(key, b, y),
                (depth, PLY),
                across,
                wall_room(key, o["centre"]),
                "ground",
            )
    along = lo + SPACING
    while along < end - PLY:
        if not any(b0 - PLY / 2 < along < b1 + PLY / 2 for b0, b1 in busy):
            stud(along, *STUD_Y)
        along = r3(along + SPACING)
    if ext:  # sheathing over the outside face, less the openings, by the room behind it
        along = start
        while along < end - 1e-6:
            step = min(0.1, end - along)
            count(wall_room(key, along + step / 2), "osb_sheathing", step * WALL_H / SHEET)
            along += step
        for o in openings:
            count(wall_room(key, o["centre"]), "osb_sheathing", -o["width"] * o["height"] / SHEET)


for key, spans in sorted(LINES.items()):
    for lo, hi in spans:
        frame_wall(key, lo, hi)


# --- ceiling joists, beside each rafter ------------------------------------
y = WALL_H + CEILING_JOIST / 2
x = X0 + 0.02 + 0.04 + PLY / 2
while x < X1 - 0.02:
    for z0, z1 in ((Z0 + STUD_2X6, BEAM_Z), (BEAM_Z, Z1 - STUD_2X6)):
        member(
            "ceiling_joist",
            "lumber_2x6",
            (x, y, z0),
            (x, y, z1),
            (PLY, CEILING_JOIST),
            "x",
            "attic",
            "attic",
        )
    x += RAFTER_SPACING

# --- the roof build_house.py draws: rafters and the deck -------------------
pitch, overhang = LAYOUT["roof"]["pitch"], LAYOUT["roof"]["overhang"]
rafter = ((Z1 - Z0) / 2 + overhang) * math.sqrt(1 + pitch * pitch)
rafters = len([0 for i in range(100) if X0 + 0.02 + RAFTER_SPACING * i < X1])
count("attic", "lumber_2x6", 2 * rafters * rafter)
count("attic", "osb_sheathing", 2 * (X1 - X0 + 2 * overhang) * rafter / SHEET)

out = {
    "_comment": (
        "The framing and foundation of the example house, written by "
        "tools/house-model/structure.py from layout.json. Each member runs from a to b "
        "(plan metres: x east, y up, z south) with a cross-section size = [w, h], w "
        "along the plan axis named by across. counted: false members are drawn but not "
        "bought by the piece (footings are poured from ready-mix). counts are items "
        "with no member of their own: joist hangers, sheathing panels, and the rafters "
        "build_house.py draws. Sizes are typical; span tables size a real house."
    ),
    "materials": {
        "lumber": {"color": "#d1ad73"},
        "treated": {"color": "#8f9a62"},
        "engineered": {"color": "#b8874a"},
        "steel": {"color": "#5d6670"},
        "concrete": {"color": "#a3a29c"},
        "gasket": {"color": "#3d73b8"},
    },
    "members": members,
    "counts": [
        {"room": room, "item": item, "count": r3(n) if item == "lumber_2x6" else math.ceil(n)}
        for (room, item), n in sorted(counts.items())
    ],
}
(HOUSE / "structure.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
print(f"{len(members)} members, {len(out['counts'])} counts")
