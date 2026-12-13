/**
 * The frame of the example house as it would be built new today, for the 3D
 * framing view when the start menu says the house is new.
 *
 * It starts from the house's own frame (house/structure.json) and changes what
 * a new house does differently:
 * - the roof is carried by factory-built trusses 600 mm apart, with 2x4 chords,
 *   a raised heel over each outside wall and W-shaped webs, in place of the
 *   ceiling joists and rafters (NBC 2020, 9.23.14.11, p. 970: the trusses are
 *   engineered to TPIC 2019 and braced as their drawings show);
 * - the floor joists are wood I-joists, sized by their maker's design
 *   (9.23.4.2.(2), p. 952), drawn as two flanges and a web; the rim stays a
 *   solid rim board.
 *
 * The walls already follow today's rules and stay as they are: 2x6 studs
 * 400 mm apart where the code allows up to 600 under a roof and one floor
 * (Table 9.23.10.1, p. 959), two top plates and one bottom plate (9.23.11),
 * and doubled studs beside each opening (9.23.10.6, p. 960).
 *
 * Truss webs, flange and web sizes are typical: the truss and I-joist makers
 * size the real ones. Quebec's amendments to the code are not checked yet.
 */
import layout from "./house/layout.json";
import { FOOTPRINT } from "./house/model";
import type { SectionKind } from "./knowledge";
import type { RoomId } from "./house/model";
import {
  type FrameCount,
  MEMBERS,
  type Member,
  type Point,
  STRUCTURE_COUNTS,
  STRUCTURE_MATERIALS,
  frameAmounts,
} from "./structure";

/** Which part of the frame a member is, for its colour and its line in the legend. */
export type FramePart = "studs" | "plates" | "openings" | "joists" | "trusses" | "other";

export interface FrameMember extends Member {
  part: FramePart;
}

const PART_OF: Record<string, FramePart> = {
  stud: "studs",
  plate: "plates",
  jack: "openings",
  king: "openings",
  header: "openings",
  cripple: "openings",
  rough_sill: "openings",
  joist: "joists",
  trimmer: "joists",
  rim_joist: "joists",
};

/** The colour of each part in 3D and in the legend; the rest keep their material's colour. */
export const PART_COLOURS: Record<Exclude<FramePart, "other">, string> = {
  studs: "#d9b26f",
  plates: "#c46a2f",
  openings: "#7b5ea7",
  joists: "#3a8ca3",
  trusses: "#c2453f",
};

export const colourOf = (m: FrameMember): string =>
  m.part === "other" ? (STRUCTURE_MATERIALS[m.material]?.color ?? "#999999") : PART_COLOURS[m.part];

/** Dimension lumber is 38 mm thick; a 2x4 is 89 mm wide. */
const PLY = 0.038;
const CHORD = 0.089;
/** Typical I-joist flange (38 x 63 mm) and OSB web (9.5 mm). */
const FLANGE_W = 0.063;
const WEB = 0.0095;

/** Trusses are 600 mm apart, where the rafters stand in the model. */
export const TRUSS_SPACING = 0.6;
/** The studs of the model's walls, 400 mm apart. */
export const STUD_SPACING = 0.4;
/** The floor I-joists, 400 mm apart like the joists they replace. */
export const JOIST_SPACING = 0.4;

const WALL_TOP = layout.levels.find((l) => l.id === "ground")?.wallHeight ?? 2.6;
/** The raised heel the model's roof sits on: room for attic insulation over the walls. */
const HEEL = 0.3;
const { pitch: PITCH, overhang: OVERHANG } = layout.roof;
const Z0 = FOOTPRINT.z;
const Z1 = FOOTPRINT.z + FOOTPRINT.depth;
const X0 = FOOTPRINT.x;
const X1 = FOOTPRINT.x + FOOTPRINT.width;
const RIDGE_Z = (Z0 + Z1) / 2;

/** Height of the top of the roof's structure over plan z, as the model draws the roof deck. */
export const deckY = (z: number) => WALL_TOP + HEEL + PITCH * Math.min(z - Z0, Z1 - z);

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const at = (x: number, y: number, z: number): Point => [r3(x), r3(y), r3(z)];

function frameMember(
  part: FramePart,
  kind: string,
  item: string,
  a: Point,
  b: Point,
  size: readonly [number, number],
  across: "x" | "z",
  room: string,
  level: string,
): FrameMember {
  return { part, kind, item, a, b, size, across, room, level, material: "lumber" };
}

/** One W (Fink) truss at x: bottom chord, two top chords, two heels and four webs. */
export function truss(x: number): FrameMember[] {
  // the centre line of a top chord lies half a chord below the roof deck, measured square to it
  const drop = CHORD / 2 / Math.cos(Math.atan(PITCH));
  const top = (z: number) => deckY(z) - drop;
  const bottom = WALL_TOP + CHORD / 2;
  const span = Z1 - Z0;
  // a truss is bought whole: its bottom chord stands for it in the count
  const piece = (kind: string, a: Point, b: Point) => ({
    ...frameMember("trusses", kind, "roof_truss", a, b, [PLY, CHORD], "x", "attic", "attic"),
    ...(kind === "bottom_chord" ? {} : { counted: false }),
  });
  const eave = (z: number) => deckY(z) - PITCH * OVERHANG - drop;
  const [third1, third2] = [Z0 + span / 3, Z0 + (2 * span) / 3];
  const [quarter1, quarter2] = [Z0 + span / 4, Z0 + (3 * span) / 4];
  return [
    piece("bottom_chord", at(x, bottom, Z0), at(x, bottom, Z1)),
    piece("top_chord", at(x, eave(Z0), Z0 - OVERHANG), at(x, top(RIDGE_Z), RIDGE_Z)),
    piece("top_chord", at(x, top(RIDGE_Z), RIDGE_Z), at(x, eave(Z1), Z1 + OVERHANG)),
    piece("heel", at(x, bottom, Z0 + PLY / 2), at(x, top(Z0 + PLY / 2), Z0 + PLY / 2)),
    piece("heel", at(x, bottom, Z1 - PLY / 2), at(x, top(Z1 - PLY / 2), Z1 - PLY / 2)),
    piece("web", at(x, top(quarter1), quarter1), at(x, bottom, third1)),
    piece("web", at(x, bottom, third1), at(x, top(RIDGE_Z), RIDGE_Z)),
    piece("web", at(x, top(RIDGE_Z), RIDGE_Z), at(x, bottom, third2)),
    piece("web", at(x, bottom, third2), at(x, top(quarter2), quarter2)),
  ];
}

/** Where the trusses stand: one for each rafter the model draws, 600 mm apart. */
export function trussPositions(): number[] {
  const xs: number[] = [];
  for (let x = X0 + 0.04; x < X1; x = r3(x + TRUSS_SPACING)) xs.push(x);
  return xs;
}

/** An I-joist in place of a solid joist: a top and bottom flange and the web between. */
function iJoist(m: Member): FrameMember[] {
  const h = m.size[1];
  const shift = (p: Point, dy: number): Point => at(p[0], p[1] + dy, p[2]);
  // an I-joist is bought by length: its web stands for it in the count
  const piece = (dy: number, size: readonly [number, number]): FrameMember => ({
    ...m,
    part: "joists",
    item: "i_joist",
    a: shift(m.a, dy),
    b: shift(m.b, dy),
    size,
    ...(dy === 0 ? {} : { counted: false }),
  });
  const flange = h / 2 - PLY / 2;
  return [
    piece(flange, [FLANGE_W, PLY]),
    piece(-flange, [FLANGE_W, PLY]),
    piece(0, [WEB, r3(h - 2 * PLY)]),
  ];
}

/** The whole frame of a new house, member by member. */
export function newHouseFrame(members: readonly Member[] = MEMBERS): FrameMember[] {
  const out: FrameMember[] = [];
  for (const m of members) {
    if (m.kind === "ceiling_joist") continue; // the trusses' bottom chords take their place
    const part = PART_OF[m.kind] ?? "other";
    if (m.kind === "joist" || m.kind === "trimmer") out.push(...iJoist(m));
    else out.push({ ...m, part });
  }
  for (const x of trussPositions()) out.push(...truss(x));
  return out;
}

export const NEW_HOUSE_FRAME = newHouseFrame();

/**
 * The counts with no member of their own, for a new house: joist hangers and
 * the wall and roof sheathing stay; the rafters' lumber goes, as the trusses
 * carry the roof.
 */
export const NEW_HOUSE_COUNTS: readonly FrameCount[] = STRUCTURE_COUNTS.filter(
  (c) => !(c.room === "attic" && c.item === "lumber_2x6"),
);

/** What the frame of a new house takes, for the rooms asked about. */
export function newFrameAmounts(rooms: readonly RoomId[]): Map<string, number> {
  return frameAmounts(NEW_HOUSE_FRAME, NEW_HOUSE_COUNTS, rooms);
}

/**
 * The legend of the framing view: each colour, the framing part of today's
 * assembly it stands for (data/buildups.yaml, era new, by its part name) and
 * its spacing in the model. The size and the code page come from that part.
 */
export interface FrameLegendLine {
  part: Exclude<FramePart, "other">;
  kind: SectionKind;
  name: string;
  spacingM?: number;
}

export const FRAME_LEGEND: readonly FrameLegendLine[] = [
  { part: "studs", kind: "exterior-wall", name: "Studs", spacingM: STUD_SPACING },
  { part: "plates", kind: "exterior-wall", name: "Top plates" },
  { part: "plates", kind: "exterior-wall", name: "Bottom plate" },
  { part: "openings", kind: "exterior-wall", name: "Studs beside openings" },
  { part: "joists", kind: "floor", name: "Floor joists", spacingM: JOIST_SPACING },
  { part: "trusses", kind: "roof", name: "Roof trusses", spacingM: TRUSS_SPACING },
];

type Vec = [number, number, number];
const sub = (p: Point, q: Point): Vec => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const scale = (v: Vec, k: number): Vec => [v[0] * k, v[1] * k, v[2] * k];
const cross = (p: Vec, q: Vec): Vec => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
const unit = (v: Vec): Vec => scale(v, 1 / Math.hypot(...v));

/**
 * Where a unit box goes to become this member, as the 16 numbers of a 4x4
 * matrix in column order (three.js's Matrix4.fromArray): its length along a
 * to b, its size[0] across the plan axis named by across, and size[1] square
 * to both. grow makes it a little larger all round, to outline it.
 */
export function memberMatrix(m: Member, grow = 0): number[] {
  const d = sub(m.b, m.a);
  const length = Math.hypot(...d);
  const along = unit(d);
  const across: Vec = m.across === "x" ? [1, 0, 0] : [0, 0, 1];
  const up = unit(cross(along, across));
  const [ex, ey, ez] = [
    scale(across, m.size[0] + grow),
    scale(up, m.size[1] + grow),
    scale(along, length + grow),
  ];
  const mid = scale([m.a[0] + m.b[0], m.a[1] + m.b[1], m.a[2] + m.b[2]], 0.5);
  return [...ex, 0, ...ey, 0, ...ez, 0, ...mid, 1];
}

/** Width, depth and height of a member in centimetres, as the item panel shows a size. */
export function memberSize(m: Member): [number, number, number] {
  const cm = (v: number) => Math.round(v * 100);
  const length = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1], m.b[2] - m.a[2]);
  const upright = Math.abs(m.b[1] - m.a[1]) > 0.9 * length;
  const [w, h] = m.size;
  return upright
    ? ([cm(Math.max(w, h)), cm(Math.min(w, h)), cm(length)] as [number, number, number])
    : [cm(length), cm(w), cm(h)];
}
