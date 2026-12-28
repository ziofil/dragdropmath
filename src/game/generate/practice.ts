/**
 * More practice: a fresh exercise for a chapter, at a level, made up on the
 * spot from a seed (so its link always gives the same one). No search runs
 * here (a few milliseconds an exercise): exercises built backwards
 * (unmove.ts) are right by construction, and every shape is checked with
 * the move engine in the tests (testing/practiceChecks.ts), quickly with the
 * moves each stretch says it takes, and fully.
 */
import { LEVELS, rng, type Draft, type Level, type Rng, type Shape } from "./write";
import { SHAPES } from "./served";
import { judge } from "./beauty";
import { parseState } from "../../expr/parse";
import { autoDecoys } from "../autoDecoys";

export { LEVELS, type Level };

/** An exercise as practice serves it: whether its letters are positive is always said. */
export type Exercise = Draft & { positive: boolean };

/** The chapters with practice, and the shapes at each level. */
export const PRACTICE = SHAPES;

export const hasPractice = (chapterId: string) => LEVELS.every((l) => (SHAPES[chapterId]?.[l].length ?? 0) > 0);

/** Drafts that pass the hard rules, among the best-scoring of which one is kept. */
const POOL = 12;
/** How far below the best a draft may score and still be picked: the best alone would nearly always be the same one. */
const NEAR_BEST = 10;

/**
 * The exercise for this seed: a shape of the level, the nicest of a few
 * tries. Which shape is drawn by weight from the seed and the shapes' ids
 * alone (each shape's draw is its own), and each shape's tries are seeded
 * by the seed and its id: adding or removing a shape leaves the other
 * shapes' links as they were. A shape that makes nothing usable from this
 * seed hands over to the next best drawn, so a level never comes up empty.
 */
export const practiceExercise = (chapterId: string, level: Level, seed: number): Exercise | null => exerciseOf(PRACTICE[chapterId]?.[level] ?? [], seed);

/** The mind's eye's exercise at a seed is practice's at another: one solved in practice would be a free point there. */
export const predictSeed = (seed: number) => (seed ^ 0x5bd1e995) >>> 0;

/** The shapes ordered by weighted rendezvous from `seed` (each shape's draw is its own). */
function drawnShapes(shapes: readonly Shape[], seed: number): Shape[] {
  return shapes
    .map((s) => ({ s, at: Math.log(rng(mix(seed, s.id)).next() || Number.MIN_VALUE) / (s.weight ?? 1) }))
    .sort((a, b) => b.at - a.at)
    .map((x) => x.s);
}

/** The exercise for this seed among these shapes (see practiceExercise). */
export function exerciseOf(shapes: readonly Shape[], seed: number): Exercise | null {
  for (const s of drawnShapes(shapes, seed)) {
    const d = nicest(s, rng(mix(seed, s.id) ^ 0x5bd1e995));
    if (d) return { ...d, positive: d.positive ?? false };
  }
  return null;
}

/** The shape id a seed picks first for a chapter/level/mode, without building the exercise. */
export function shapeIdAt(chapterId: string, level: Level, seed: number, mode: "practice" | "predict" = "practice"): string | null {
  const shapes = PRACTICE[chapterId]?.[level];
  if (!shapes?.length) return null;
  return drawnShapes(shapes, mode === "predict" ? predictSeed(seed) : seed)[0].id;
}

/**
 * A fresh seed whose shape isn't in `avoid`. When `avoid` already covers every
 * shape in the level, falls back to avoiding only `last` so two consecutive
 * exercises never share a shape.
 */
export function freshSeedAvoiding(
  chapterId: string,
  level: Level,
  mode: "practice" | "predict",
  avoid: ReadonlySet<string>,
  last?: string | null,
  draw: () => number = freshSeed,
): number {
  const shapes = PRACTICE[chapterId]?.[level] ?? [];
  if (shapes.length <= 1) return draw();
  const blocked = shapes.every((s) => avoid.has(s.id)) ? new Set(last ? [last] : []) : avoid;
  if (!blocked.size) return draw();
  const limit = Math.max(64, shapes.length * 24);
  for (let i = 0; i < limit; i++) {
    const seed = draw();
    const id = drawnShapes(shapes, mode === "predict" ? predictSeed(seed) : seed)[0].id;
    if (!blocked.has(id)) return seed;
  }
  return draw();
}

/**
 * Per-(mode, chapter, level) shuffle-bag of seen shapes: cycles through every
 * shape in a level before repeating, and never repeats the last shape across
 * a cycle boundary. Links stay deterministic (seeds only).
 */
export function createDeck(draw: () => number = freshSeed) {
  const seen = new Map<string, string[]>();
  const key = (mode: "practice" | "predict", chapterId: string, level: Level) => `${mode}/${chapterId}/${level}`;
  const mark = (mode: "practice" | "predict", chapterId: string, level: Level, seed: number): string | null => {
    const id = shapeIdAt(chapterId, level, seed, mode);
    if (!id) return null;
    const shapes = PRACTICE[chapterId]?.[level] ?? [];
    const k = key(mode, chapterId, level);
    const list = seen.get(k) ?? [];
    if (list.length >= shapes.length) seen.set(k, [id]);
    else seen.set(k, [...list.filter((x) => x !== id), id]);
    return id;
  };
  const next = (mode: "practice" | "predict", chapterId: string, level: Level, currentSeed?: number): number => {
    const k = key(mode, chapterId, level);
    const last = currentSeed !== undefined ? mark(mode, chapterId, level, currentSeed) : (seen.get(k)?.at(-1) ?? null);
    return freshSeedAvoiding(chapterId, level, mode, new Set(seen.get(k) ?? []), last, draw);
  };
  return { mark, next };
}

/** The seed mixed with a shape's id (FNV-1a), so each shape's draw is its own. */
function mix(seed: number, id: string): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export function nicest(s: Shape, r: Rng): Draft | null {
  const found: { d: Draft; score: number }[] = [];
  let tries = 0;
  // A pool of drafts, the nicest checked first; when every one fails its check, a fresh pool (within the tries).
  while (tries < 500) {
    for (; found.length < (s.pool ?? POOL) && tries < 500; tries++) {
      const d = s.make(r);
      if (!d) continue;
      const v = judge(d);
      if (!v.ok || !predictable(d)) continue;
      found.push({ d, score: v.score });
    }
    if (!found.length) return null;
    while (found.length) {
      const best = Math.max(...found.map((f) => f.score));
      const near = found.filter((f) => f.score >= best - NEAR_BEST);
      const pick = near[r.int(0, near.length - 1)];
      const passed = s.check ? s.check(pick.d) : pick.d;
      if (passed) return passed;
      found.splice(found.indexOf(pick), 1);
    }
    if (!s.check) return null;
  }
  return null;
}

/** It has two wrong answers to predict between (see autoDecoys). */
function predictable(d: Draft): boolean {
  try {
    return autoDecoys(parseState(d.start), parseState(d.goal)).length >= 2;
  } catch {
    return false;
  }
}

/** A new seed, for "another one". */
export const freshSeed = () => Math.floor(Math.random() * 1_000_000_000);
