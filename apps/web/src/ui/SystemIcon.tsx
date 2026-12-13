import type { MaterialSystem } from "../materialSystems";

/** A small line icon for each system of the house, drawn in the system's colour,
 * so a list never tells the systems apart by colour alone. */
const PATHS: Record<MaterialSystem, string> = {
  // a drop
  water: "M12 3c-3 4.5-6 7.6-6 11a6 6 0 0 0 12 0c0-3.4-3-6.5-6-11z",
  // a pipe going down into a trap
  drain: "M8 3v8a4 4 0 0 0 8 0V9m0 0h4M8 3h-2m10 6V6",
  // a lightning bolt
  power: "M13 2 5 13h6l-1 9 8-12h-6z",
  // air: three wind lines
  air: "M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8",
  // a flame
  heat: "M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z",
  // a wall frame: studs between plates
  structure: "M3 4h18M3 20h18M6 4v16M12 4v16M18 4v16",
  // a house outline
  envelope: "M3 11 12 4l9 7M5 10v10h14V10",
  // a paint roller
  finish: "M4 4h13v5H4zM17 6.5h3v5h-8v3M11 14.5h2V21h-2z",
  // a tree
  outdoor: "M12 3 6 12h3l-3 5h12l-3-5h3zM12 17v4",
  // a wrench
  tools: "M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z",
};

export function SystemIcon({ system, color }: { system: MaterialSystem; color: string }) {
  return (
    <svg
      className="system-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[system]} />
    </svg>
  );
}
