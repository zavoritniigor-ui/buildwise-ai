/**
 * Who is using the app: a tradesperson goes straight to the materials, a
 * beginner is guided step by step. Chosen on the first visit and kept on the
 * device, since the app has no accounts.
 */
export type Mode = "pro" | "beginner";

export const MODES: readonly Mode[] = ["pro", "beginner"];

export const MODE_KEY = "buildwise:mode";

/** A saved mode, or null before the person has chosen one. */
export const isMode = (value: unknown): value is Mode | null =>
  value === null || value === "pro" || value === "beginner";
