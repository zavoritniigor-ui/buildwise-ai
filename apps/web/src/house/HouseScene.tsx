import { CameraControls, Html, useGLTF } from "@react-three/drei";
import { type PipeSystem, pipeSystemOf } from "../materialSystems";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import {
  type RefObject,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Box3,
  Color,
  DoubleSide,
  type InstancedMesh,
  Matrix4,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  PMREMGenerator,
  Plane,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useI18n } from "../i18n";
import { type FrameMember, NEW_HOUSE_FRAME, colourOf, memberMatrix, memberSize } from "../newFrame";
import { DEFAULT_HEATING, type Heating, fitsHeating } from "../heating";
import type { Selection } from "../ui/ItemSheet";
import houseUrl from "./house.glb?url";
import {
  FOOTPRINT,
  type LevelId,
  OPENINGS,
  ROOMS,
  type Rect,
  type Room,
  type RoomId,
  type SurfaceId,
  WALL_THICKNESS,
  area,
  centre,
  findLevel,
  findRoom,
  floorHeightOf,
  roomOpenings,
  roomsOn,
  sideLine,
  wallLevel,
} from "./model";

export interface HouseSceneProps {
  /** The storey shown when no room is open. */
  level: LevelId;
  room: RoomId | null;
  surface: SurfaceId | null;
  /** The model object of the selected item, highlighted in the scene. */
  selected: string | null;
  /** Lower every wall and see through the floors, to show the pipes. */
  xray?: boolean;
  /** Take the walls away and see through the floors, to show the framing. */
  framing?: boolean;
  /** In the framing view, draw the frame of a new house built to today's code
   * (newFrame.ts) in place of the model's own frame. */
  newFrame?: boolean;
  /** How the house is heated: shows the furnace and its ducts, the baseboards
   * or both (heating.ts). */
  heating?: Heating;
  /** In the pipe view, show only these systems; null shows them all. */
  only?: readonly PipeSystem[] | null;
  onRoom: (room: RoomId) => void;
  onSurface: (surface: SurfaceId) => void;
  onItem: (selection: Selection) => void;
}

const ACCENT = "#2f7d6d";
/** Height of the floor's click plane: just above the floor, below rugs and mats. */
const FLOOR_HIT = 0.006;

useGLTF.preload(houseUrl);

function cursor(over: boolean) {
  document.body.style.cursor = over ? "pointer" : "auto";
}

/**
 * Labels are portalled into a layer next to the canvas so the first one does
 * not mount before the canvas is attached.
 */
const LabelLayer = createContext<RefObject<HTMLDivElement | null> | null>(null);

/** Height above its level's floor a wall is cut down to when it stands between
 * the camera and the room. */
const CUT_HEIGHT = 0.3;

interface WallLine {
  orient: "h" | "v";
  coord: number;
  level: LevelId;
}

interface WallPiece extends WallLine {
  plane: Plane;
  /** Heights the cut moves between: just above the floor, and over the wall's top. */
  low: number;
  high: number;
}

/** The wall line a Blender object belongs to, read from its name: wall__h_4500__…
 * on the main floor, wall__h_4500_basement__… on another level. */
function wallLine(node: Object3D | null): WallLine | null {
  for (let n = node; n; n = n.parent) {
    const match = /^wall__([hv])_(\d+)(?:_([a-z]+))?__/.exec(n.name);
    if (match)
      return {
        orient: match[1] as "h" | "v",
        coord: Number(match[2]) / 1000,
        level: (match[3] ?? "ground") as LevelId,
      };
  }
  return null;
}

/** The cut heights of a wall on a level; the attic's gable walls rise to the ridge. */
function cutRange(level: LevelId): Pick<WallPiece, "low" | "high"> {
  const { elevation, wallHeight } = findLevel(level);
  return { low: elevation + CUT_HEIGHT, high: elevation + (wallHeight || 3) + 0.1 };
}

/** The storeys drawn: the one in view, or from outside the whole house. */
function levelsShown(level: LevelId): ReadonlySet<LevelId> {
  return new Set<LevelId>(level === "outside" ? ["ground", "attic", "outside"] : [level]);
}

/** The level an object of the model belongs to, from its own or a parent's tag. */
function levelOf(node: Object3D | null): LevelId | null {
  for (let n = node; n; n = n.parent)
    if (typeof n.userData.level === "string") return n.userData.level as LevelId;
  return null;
}

/**
 * Lowers the walls between the camera and the focus point and raises the rest,
 * easing towards the target so the cut follows the camera smoothly.
 */
function moveCuts(
  walls: WallPiece[],
  eye: Vector3,
  focus: [number, number],
  overview: boolean,
  outside: boolean,
  xray: boolean,
  framing: boolean,
  delta: number,
) {
  const step = Math.min(1, delta * 6);
  for (const wall of walls) {
    const focusAt = wall.orient === "h" ? focus[1] : focus[0];
    const eyeAt = wall.orient === "h" ? eye.z : eye.x;
    const offset = wall.coord - focusAt;
    const toward = eyeAt - focusAt;
    const between =
      Math.abs(offset) > 0.3 && offset * toward > 0 && Math.abs(toward) > Math.abs(offset);
    // Over the whole house only the far outside walls stay up, so every room shows.
    const far = offset * toward < 0 && Math.abs(offset) > 0.3;
    // showing the pipes lowers every wall; over the whole house only the far
    // outside walls stay up, so every room shows
    // from outside the house every wall stands
    const keep = outside ? true : xray ? false : overview ? far && isOutside(wall) : !between;
    // the framing view takes the walls away entirely, so the studs show
    const target = framing ? wall.low - CUT_HEIGHT - 0.05 : keep ? wall.high : wall.low;
    wall.plane.constant += (target - wall.plane.constant) * step;
  }
}

function isOutside({ orient, coord }: WallPiece): boolean {
  const [low, high] =
    orient === "h"
      ? [FOOTPRINT.z, FOOTPRINT.z + FOOTPRINT.depth]
      : [FOOTPRINT.x, FOOTPRINT.x + FOOTPRINT.width];
  return Math.abs(coord - low) < 1e-3 || Math.abs(coord - high) < 1e-3;
}

/** Soft image-based light made on the spot, so metal, glass and mirrors read. */
function light(gl: WebGLRenderer, scene: Scene): () => void {
  gl.localClippingEnabled = true;
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const texture = pmrem.fromScene(room, 0.04).texture;
  scene.environment = texture;
  scene.environmentIntensity = 0.45;
  return () => {
    scene.environment = null;
    texture.dispose();
    room.dispose();
    pmrem.dispose();
  };
}

/** An object in the model that is sold as an item (data/items.yaml). */
interface ItemNode {
  node: Object3D;
  item: string;
  /** Rooms it belongs to: one for furniture, both sides for a door or window. */
  rooms: RoomId[];
  materials: MeshStandardMaterial[];
}

function itemRooms(data: Record<string, unknown>): RoomId[] {
  if (typeof data.room === "string") return [data.room as RoomId];
  const opening = OPENINGS.find((o) => o.id === data.opening);
  if (!opening) return [];
  return ROOMS.filter((r) => roomOpenings(r).includes(opening)).map((r) => r.id);
}

/** Width, depth (the larger first) and height of an object, in centimetres,
 * measured in its own frame so an open door still reads as its real size. */
function localSize(node: Object3D): [number, number, number] {
  const box = new Box3();
  node.traverse((n) => {
    const mesh = n as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox?.clone();
    if (!bounds) return;
    if (mesh !== node) bounds.applyMatrix4(mesh.matrix);
    box.union(bounds);
  });
  const size = box.getSize(new Vector3());
  const [wide, deep] = [size.x, size.z].sort((p, q) => q - p);
  return [wide ?? 0, deep ?? 0, size.y].map((m) => Math.round(m * 100)) as [number, number, number];
}

/** In the pipe view, shows the pipes, makes the floors nearly clear and the
 * pipes glow in their colours, so runs under the floor read as clearly as
 * those in the walls. */
function seeThrough(floors: Material[], pipes: MeshStandardMaterial[], on: boolean) {
  for (const material of floors) {
    material.transparent = on;
    material.opacity = on ? 0.12 : 1;
    material.depthWrite = !on;
    material.needsUpdate = true;
  }
  const white = new Color("#ffffff");
  for (const material of pipes) {
    // lighten dark ABS toward white so it shows on a dark floor; keep the
    // red and blue of the water lines saturated
    const dark = material.color.getHSL({ h: 0, s: 0, l: 0 }).l < 0.25;
    material.emissive.copy(material.color).lerp(white, dark ? 0.45 : 0);
    material.emissiveIntensity = on ? 0.7 : 0;
  }
}

/** The heating choices an object belongs to, written "central,both" in the model;
 * undefined when it is always there. */
const heatingTags = (node: Object3D): readonly string[] | undefined =>
  typeof node.userData.heating === "string" ? node.userData.heating.split(",") : undefined;

/** The attic's rafters are structure too, drawn with the roof. */
const isRafter = (node: Object3D) => /__rafters_/.test(node.name);

/** The storey under each one: the framing view shows its structure too, as the
 * floor joists and beam that carry the storey in view. */
const BELOW: Partial<Record<LevelId, LevelId>> = { ground: "basement", attic: "ground" };

/** Shows the objects of the storeys in view and hides the rest. Pipes live inside
 * walls and floors, so they show only in the pipe view; the framing shows only in
 * the framing view, which hides the finished fixtures so the structure stands
 * bare. */
function showLevels(
  tagged: { node: Object3D; level: LevelId }[],
  pipeNodes: ReadonlySet<Object3D>,
  structureNodes: ReadonlySet<Object3D>,
  view: LevelId,
  xray: boolean,
  framing: boolean,
  only: readonly PipeSystem[] | null,
  newFrame: boolean,
  heating: Heating,
) {
  const shown = levelsShown(view);
  const inFocus = (node: Object3D) => {
    if (only === null) return true;
    const system = pipeSystemOf(node.name);
    return system !== null && only.includes(system);
  };
  const below = BELOW[view];
  for (const { node, level } of tagged) {
    // the furnace and its ducts, or the baseboards, as the heating switch says
    if (!fitsHeating(heatingTags(node), heating)) node.visible = false;
    // a new house's frame is drawn on its own (NewFrame), trusses in place of the rafters
    else if (structureNodes.has(node))
      node.visible = framing && !newFrame && (shown.has(level) || level === below);
    else if (!shown.has(level)) node.visible = false;
    else if (pipeNodes.has(node)) node.visible = xray && !framing && inFocus(node);
    else
      node.visible =
        !framing || !/^(fixture|shower)__/.test(node.name) || (isRafter(node) && !newFrame);
  }
}

/** In the attic, hides the roof slope between the camera and the ridge, so the
 * attic shows from any side. */
function openRoof(slopes: Object3D[], eye: Vector3) {
  const facing = eye.z > centre(FOOTPRINT)[1] ? "south" : "north";
  for (const node of slopes) node.visible = node.userData.slope !== facing;
}

/** Clips the whole scene to one room's box, walls included, so a single room
 * stands alone; null clears it. */
function clipTo(gl: WebGLRenderer, rect: Rect | null): () => void {
  if (!rect) {
    gl.clippingPlanes = [];
    return () => undefined;
  }
  const m = WALL_THICKNESS / 2 + 0.01;
  gl.clippingPlanes = [
    new Plane(new Vector3(1, 0, 0), -(rect.x - m)),
    new Plane(new Vector3(-1, 0, 0), rect.x + rect.width + m),
    new Plane(new Vector3(0, 0, 1), -(rect.z - m)),
    new Plane(new Vector3(0, 0, -1), rect.z + rect.depth + m),
  ];
  return () => {
    gl.clippingPlanes = [];
  };
}

/** Whether a point lies in a room's box, walls included. */
function inside(rect: Rect, point: Vector3): boolean {
  const m = WALL_THICKNESS / 2 + 0.02;
  return (
    point.x >= rect.x - m &&
    point.x <= rect.x + rect.width + m &&
    point.z >= rect.z - m &&
    point.z <= rect.z + rect.depth + m
  );
}

/** A single room is shown alone only indoors; outside, the house stays around it. */
function clipRect(room: RoomId | null): Rect | null {
  if (!room) return null;
  const r = findRoom(room);
  return r.level === "outside" ? null : r.rect;
}

/** Tints the hovered and the selected object towards the accent colour; an
 * emissive glow would not show on white porcelain or paint. */
function paint(items: ItemNode[], hovered: string | null, selected: string | null) {
  const accent = new Color(ACCENT);
  for (const { node, materials } of items) {
    const level = node.name === selected ? 0.55 : node.name === hovered ? 0.3 : 0;
    for (const material of materials) {
      const base = (material.userData.base as Color | undefined) ?? material.color.clone();
      material.userData.base = base;
      material.color.copy(base).lerp(accent, level);
    }
  }
}

/** The item a pointer event hit, skipping walls cut away above the hit point and,
 * with a single room shown, anything outside it. */
function hitItem(
  event: ThreeEvent<PointerEvent | MouseEvent>,
  byNode: Map<Object3D, ItemNode>,
  bounds: Rect | null,
) {
  if (bounds && !inside(bounds, event.point)) return { hidden: true as const };
  for (let n: Object3D | null = event.object; n; n = n.parent) {
    // the raycaster also hits hidden objects, such as pipes outside the pipe view
    if (!n.visible) return { hidden: true as const };
    const cut = n.userData.cut as Plane | undefined;
    if (cut && event.point.y > cut.constant + 0.01) return { hidden: true as const };
  }
  for (let n: Object3D | null = event.object; n; n = n.parent) {
    const found = byNode.get(n);
    if (found) return { item: found };
  }
  return { wall: wallLine(event.object) };
}

/**
 * The Blender model. Every piece of furniture, fixture, door and window is an
 * object tagged with its item, so a click opens what it is and where to buy
 * it; a click on a room's wall opens its walls. Walls on the camera's side of
 * the room in view are cut down, as in a dollhouse, and rise again as the
 * camera moves round.
 */
function Model({
  view,
  room,
  focus,
  selected,
  xray,
  framing,
  newFrame,
  heating,
  only,
  onRoom,
  onSurface,
  onItem,
}: {
  /** the storey in view: the open room's, or the one chosen on the plan */
  view: LevelId;
  room: RoomId | null;
  focus: [number, number];
  selected: string | null;
  /** lower every wall and see through the floors, to show the pipes */
  xray: boolean;
  /** take the walls away and see through the floors, to show the framing */
  framing: boolean;
  /** the framing view draws a new house's frame on its own */
  newFrame: boolean;
  /** what the heating switch shows */
  heating: Heating;
  /** in the pipe view, only these systems; null for all */
  only: readonly PipeSystem[] | null;
  onRoom: (room: RoomId) => void;
  onSurface: (surface: SurfaceId) => void;
  onItem: (selection: Selection) => void;
}) {
  const { scene } = useGLTF(houseUrl);
  const [hovered, setHovered] = useState<string | null>(null);
  const { model, walls, items, floors, pipes, pipeNodes, structureNodes, tagged, slopes } =
    useMemo(() => {
      const clone = scene.clone(true);
      const pieces: WallPiece[] = [];
      const floorMaterials: Material[] = [];
      const pipeMaterials: MeshStandardMaterial[] = [];
      const pipeNodes = new Set<Object3D>();
      const structureNodes = new Set<Object3D>();
      const levelNodes: { node: Object3D; level: LevelId }[] = [];
      const slopeNodes: Object3D[] = [];
      const isItem = (n: Object3D | null): boolean =>
        !!n && (typeof n.userData.item === "string" || isItem(n.parent));
      clone.traverse((node) => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (/^(floor|shower)__/.test(mesh.name)) {
          const own = (m: Material) => {
            const copy = m.clone();
            floorMaterials.push(copy);
            return copy;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(own)
            : own(mesh.material);
          return;
        }
        const line = wallLine(mesh);
        if (!line && !isItem(mesh)) return;
        const range = line ? cutRange(line.level) : null;
        const plane = range ? new Plane(new Vector3(0, -1, 0), range.high) : null;
        // each object gets its own materials so it can be cut or tinted alone
        const own = (m: Material) => {
          const copy = m.clone();
          if (plane) {
            copy.clippingPlanes = [plane];
            copy.clipShadows = true;
            copy.side = DoubleSide;
          }
          return copy;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
        if (
          mesh.parent &&
          /__(plumbing|ventilation|services)_/.test(`${mesh.name} ${mesh.parent.name}`)
        )
          pipeMaterials.push(...([mesh.material].flat() as MeshStandardMaterial[]));
        if (line && plane && range) {
          mesh.userData.cut = plane;
          pieces.push({ ...line, plane, ...range });
        }
      });
      const found: ItemNode[] = [];
      clone.traverse((node) => {
        if (typeof node.userData.level === "string" && levelOf(node.parent) === null)
          levelNodes.push({ node, level: node.userData.level as LevelId });
        if (typeof node.userData.slope === "string") slopeNodes.push(node);
        if (
          /__(plumbing|ventilation|services)_/.test(node.name) &&
          typeof node.userData.item === "string"
        )
          pipeNodes.add(node);
        if (/__structure_/.test(node.name) && typeof node.userData.item === "string")
          structureNodes.add(node);
        if (typeof node.userData.item !== "string") return;
        const materials: MeshStandardMaterial[] = [];
        node.traverse((n) => {
          const mesh = n as Mesh;
          if (mesh.isMesh) materials.push(...([mesh.material].flat() as MeshStandardMaterial[]));
        });
        found.push({ node, item: node.userData.item, rooms: itemRooms(node.userData), materials });
      });
      return {
        model: clone,
        walls: pieces,
        items: found,
        floors: floorMaterials,
        pipes: pipeMaterials,
        pipeNodes,
        structureNodes,
        tagged: levelNodes,
        slopes: slopeNodes,
      };
    }, [scene]);
  const byNode = useMemo(() => new Map(items.map((i) => [i.node, i])), [items]);

  const outside = view === "outside";
  const bounds = clipRect(room);
  useFrame(({ camera }, delta) => {
    moveCuts(walls, camera.position, focus, !room, outside, xray, framing, delta);
    if (view === "attic") openRoof(slopes, camera.position);
  });
  useEffect(() => paint(items, hovered, selected), [items, hovered, selected]);
  useEffect(() => seeThrough(floors, pipes, xray || framing), [floors, pipes, xray, framing]);
  useEffect(
    () =>
      showLevels(tagged, pipeNodes, structureNodes, view, xray, framing, only, newFrame, heating),
    [tagged, pipeNodes, structureNodes, view, xray, framing, only, newFrame, heating],
  );
  useEffect(() => () => cursor(false), []);

  const roomWall = (line: WallLine | null, point: Vector3): boolean => {
    if (!room || !line) return false;
    const open = findRoom(room);
    if (!open.surfaces.includes("walls") || line.level !== wallLevel(open)) return false;
    const rect = open.rect;
    return (["north", "south", "west", "east"] as const).some((side) => {
      const s = sideLine(rect, side);
      const along = s.orient === "h" ? point.x : point.z;
      return (
        s.orient === line.orient &&
        Math.abs(s.coord - line.coord) < 1e-3 &&
        along >= s.from &&
        along <= s.to
      );
    });
  };

  return (
    <primitive
      object={model}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        const hit = hitItem(e, byNode, bounds);
        if ("hidden" in hit) return;
        e.stopPropagation();
        const name = "item" in hit && hit.item ? hit.item.node.name : null;
        if (name !== hovered) setHovered(name);
        cursor(!!name || roomWall(hit.wall ?? null, e.point));
      }}
      onPointerOut={() => {
        setHovered(null);
        cursor(false);
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const hit = hitItem(e, byNode, bounds);
        if ("hidden" in hit) return;
        if ("item" in hit && hit.item) {
          e.stopPropagation();
          const { node, item, rooms } = hit.item;
          // outside, whatever is clicked belongs to the part of the outside in view
          const here = room && (rooms.includes(room) || outside) ? room : null;
          const target =
            here ??
            rooms.find((r) => findRoom(r).level === view) ??
            (outside ? "facade" : undefined);
          if (!target) return;
          if (here) onItem({ item, object: node.name, room: here, size: localSize(node) });
          else onRoom(target);
        } else if (roomWall(hit.wall ?? null, e.point)) {
          e.stopPropagation();
          onSurface("walls");
        }
      }}
    />
  );
}

/** One colour of the new house's frame: a box per member, drawn as one instanced mesh. */
function FrameGroup({
  colour,
  members,
  onPick,
}: {
  colour: string;
  members: readonly FrameMember[];
  onPick: (member: FrameMember, point: Vector3) => void;
}) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new Matrix4();
    members.forEach((member, i) => m.setMatrixAt(i, matrix.fromArray(memberMatrix(member))));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [members]);
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, members.length]}
      castShadow
      receiveShadow
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        cursor(true);
      }}
      onPointerOut={() => cursor(false)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const member = e.instanceId === undefined ? undefined : members[e.instanceId];
        if (!member) return;
        e.stopPropagation();
        onPick(member, e.point);
      }}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={colour} roughness={0.8} />
    </instancedMesh>
  );
}

/**
 * The frame of a new house built to today's code (newFrame.ts), drawn on the
 * spot in the framing view: studs, plates, the framing round openings, the
 * I-joists and the roof trusses each in their own colour, as the legend shows.
 * Like the model's own frame, it shows the storeys in view and the floor that
 * carries them; a click opens the member's material.
 */
function NewFrame({
  view,
  room,
  selected,
  onRoom,
  onItem,
}: {
  view: LevelId;
  room: RoomId | null;
  selected: string | null;
  onRoom: (room: RoomId) => void;
  onItem: (selection: Selection) => void;
}) {
  const groups = useMemo(() => {
    const shown = levelsShown(view);
    const below = BELOW[view];
    const out = new Map<string, FrameMember[]>();
    for (const m of NEW_HOUSE_FRAME) {
      const level = m.level as LevelId;
      if (!shown.has(level) && level !== below) continue;
      const colour = colourOf(m);
      out.set(colour, [...(out.get(colour) ?? []), m]);
    }
    return out;
  }, [view]);
  const bounds = clipRect(room);
  const pick = (member: FrameMember, point: Vector3) => {
    if (bounds && !inside(bounds, point)) return;
    const here = room && member.room === room ? room : null;
    const target =
      here ?? ROOMS.find((r) => r.id === member.room && r.level === view)?.id ?? undefined;
    if (!target) return;
    if (here)
      onItem({
        item: member.item,
        object: `frame__${NEW_HOUSE_FRAME.indexOf(member)}`,
        room: here,
        size: memberSize(member),
      });
    else onRoom(target);
  };
  const chosen = selected?.startsWith("frame__")
    ? NEW_HOUSE_FRAME[Number(selected.slice("frame__".length))]
    : undefined;
  const chosenMatrix = useMemo(
    () => chosen && new Matrix4().fromArray(memberMatrix(chosen, 0.01)),
    [chosen],
  );
  return (
    <group>
      {[...groups].map(([colour, members]) => (
        <FrameGroup
          key={`${colour}-${members.length}`}
          colour={colour}
          members={members}
          onPick={pick}
        />
      ))}
      {chosenMatrix && (
        <mesh matrix={chosenMatrix} matrixAutoUpdate={false} raycast={() => undefined}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={ACCENT} roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => light(gl, scene), [gl, scene]);
  return null;
}

/** Shows a single room alone by clipping the scene to its box. */
function RoomClip({ room }: { room: RoomId | null }) {
  const gl = useThree((state) => state.gl);
  useEffect(() => clipTo(gl, clipRect(room)), [gl, room]);
  return null;
}

/**
 * An invisible plane over a floor rect that catches clicks and, when active or
 * hovered, tints the surface. The 3D model stays untouched.
 */
function Clickable({
  rect,
  y,
  active,
  onSelect,
}: {
  rect: Rect;
  y: number;
  active: boolean;
  onSelect: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [cx, cz] = centre(rect);
  useEffect(() => () => cursor(false), []);
  return (
    <mesh
      position={[cx, y, cz]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        setHovered(true);
        cursor(true);
      }}
      onPointerOut={() => {
        setHovered(false);
        cursor(false);
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <planeGeometry args={[rect.width, rect.depth]} />
      <meshBasicMaterial
        color={ACCENT}
        transparent
        opacity={active || hovered ? 0.28 : 0}
        depthWrite={false}
      />
    </mesh>
  );
}

function RoomLabel({ room, onSelect }: { room: Room; onSelect: () => void }) {
  const { t, language } = useI18n();
  const layer = useContext(LabelLayer);
  const [cx, cz] = centre(room.rect);
  // the outside walls' label floats over the house, the rest just above the floor
  const y = room.shell
    ? findLevel(room.shell).elevation + findLevel(room.shell).wallHeight + 0.6
    : floorHeightOf(room) + 0.3;
  return (
    <Html
      position={[cx, y, cz]}
      center
      zIndexRange={[10, 0]}
      portal={(layer ?? undefined) as RefObject<HTMLElement> | undefined}
    >
      <button type="button" className="room-label" onClick={onSelect}>
        <span>{t.rooms[room.id]}</span>
        <small>{t.area(area(room.rect).toLocaleString(language))}</small>
      </button>
    </Html>
  );
}

function Overview({ level, onRoom }: { level: LevelId; onRoom: (room: RoomId) => void }) {
  return (
    <group>
      {roomsOn(level).map((room) => (
        <group key={room.id}>
          <Clickable
            rect={room.rect}
            y={floorHeightOf(room) + FLOOR_HIT}
            active={false}
            onSelect={() => onRoom(room.id)}
          />
          <RoomLabel room={room} onSelect={() => onRoom(room.id)} />
        </group>
      ))}
    </group>
  );
}

function RoomView({
  room,
  surface,
  onSurface,
}: {
  room: Room;
  surface: SurfaceId | null;
  onSurface: (surface: SurfaceId) => void;
}) {
  const floor = floorHeightOf(room);
  return (
    <group>
      {room.surfaces.includes("floor") && (
        <Clickable
          rect={room.rect}
          y={floor + FLOOR_HIT}
          active={surface === "floor"}
          onSelect={() => onSurface("floor")}
        />
      )}
      {room.shower && room.surfaces.includes("shower") && (
        <Clickable
          rect={room.shower}
          y={floor + 0.05}
          active={surface === "shower"}
          onSelect={() => onSurface("shower")}
        />
      )}
    </group>
  );
}

function Camera({ level, room }: { level: LevelId; room: RoomId | null }) {
  const controls = useRef<CameraControls>(null);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (room) {
      const open = findRoom(room);
      const { rect } = open;
      const [cx, cz] = centre(rect);
      const y = floorHeightOf(open);
      const reach = Math.max(rect.width, rect.depth);
      void c.setLookAt(
        cx + reach * 1.2,
        y + reach * 1.5 + 1.5,
        cz + reach * 1.6,
        cx,
        y + 0.4,
        cz,
        true,
      );
    } else if (level === "outside") {
      const [cx, cz] = centre(FOOTPRINT);
      void c.setLookAt(cx + 11, 8, cz + 15, cx, 1, cz, true);
    } else {
      const [cx, cz] = centre(FOOTPRINT);
      const y = findLevel(level).elevation;
      void c.setLookAt(cx + 6, y + 11, cz + 10, cx, y, cz, true);
    }
  }, [level, room]);
  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={room ? 1.5 : 3}
      maxDistance={25}
      maxPolarAngle={Math.PI / 2.3}
    />
  );
}

export default function HouseScene({
  level,
  room,
  surface,
  selected,
  xray = false,
  framing = false,
  newFrame = false,
  heating = DEFAULT_HEATING,
  only = null,
  onRoom,
  onSurface,
  onItem,
}: HouseSceneProps) {
  const [cx, cz] = centre(FOOTPRINT);
  const labels = useRef<HTMLDivElement>(null);
  return (
    <div className="scene-stack">
      <LabelLayer.Provider value={labels}>
        <Canvas shadows camera={{ position: [cx + 6, 11, cz + 10], fov: 40 }} dpr={[1, 2]}>
          <Environment />
          <hemisphereLight args={["#ffffff", "#d9d2c5", 0.7]} />
          <directionalLight
            position={[cx - 6, 14, cz - 4]}
            intensity={1.7}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
          />
          <Camera level={level} room={room} />
          <RoomClip room={room} />
          <group>
            <Model
              view={room ? findRoom(room).level : level}
              room={room}
              focus={room ? centre(findRoom(room).rect) : centre(FOOTPRINT)}
              selected={selected}
              xray={xray}
              framing={framing}
              newFrame={newFrame}
              heating={heating}
              only={only}
              onRoom={onRoom}
              onSurface={onSurface}
              onItem={onItem}
            />
            {framing && newFrame && (
              <NewFrame
                view={room ? findRoom(room).level : level}
                room={room}
                selected={selected}
                onRoom={onRoom}
                onItem={onItem}
              />
            )}
            {room ? (
              <RoomView room={findRoom(room)} surface={surface} onSurface={onSurface} />
            ) : (
              <Overview level={level} onRoom={onRoom} />
            )}
          </group>
        </Canvas>
      </LabelLayer.Provider>
      <div ref={labels} className="label-layer" />
    </div>
  );
}
