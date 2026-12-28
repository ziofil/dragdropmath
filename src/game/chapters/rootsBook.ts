/**
 * Roots as textbook exercises have them: rationalising denominators, adding
 * and subtracting surds that simplify to the same root, mixing rationalisation
 * with surd simplification, and nested roots that collapse to a clean power.
 * Letters are positive.
 */
import type { Stage } from "../generate/way";
import { gcd, one, type Draft, type Level, type Rng, type Shape } from "../generate/write";

const letter = (r: Rng) => (r.next() < 0.75 ? "x" : one(r, ["y", "a"]));
const FREE = [2, 3, 5, 6, 7];

/** Build a positive-letters expression Draft with coarse milestones and stages. */
function exprDraft(shape: string, start: string, legs: [Stage | Stage[], string][], goal: string, last: Stage | Stage[] = "solve"): Draft {
  const stages = [...legs.map(([k]) => k), last].map((k) => (Array.isArray(k) ? k : [k]));
  return { shape, start, via: legs.map(([, s]) => s), goal, stages, positive: true };
}

/** a/√m where m divides a → (a/m)√m (e.g. 6/√3 → 2√3). */
export const rationaliseClean: Shape = {
  id: "rationalise-clean",
  name: "rationalise a fraction that simplifies to a whole multiple",
  make: (r): Draft | null => {
    const m = one(r, FREE);
    const k = r.int(2, 5);
    const a = k * m;
    if (a > 30) return null;
    return exprDraft(
      "rationalise-clean",
      `${a}/√${m}`,
      [["solve", `(${a}√${m})/${m}`]],
      `${k}√${m}`,
    );
  },
};

/** √(a²m) + √(b²m) − √(c²m) → (a + b − c)√m (e.g. √18 + √50 − √8 → 6√2). */
export const sumOfSurds: Shape = {
  id: "sum-of-surds",
  name: "three roots that simplify to the same surd",
  make: (r): Draft | null => {
    const m = one(r, [2, 3, 5]);
    const [a, b, c] = [r.int(2, 5), r.int(2, 5), r.int(1, 4)];
    if (a === b || b === c || a === c) return null;
    const total = a + b - c;
    if (total < 2) return null;
    const [na, nb, nc] = [a * a * m, b * b * m, c * c * m];
    if (Math.max(na, nb, nc) > 125) return null;
    const cTerm = c === 1 ? `√${m}` : `${c}√${m}`;
    return exprDraft(
      "sum-of-surds",
      `√${na} + √${nb} - √${nc}`,
      [
        ["solve", `${a}√${m} + √${nb} - √${nc}`],
        ["solve", `${a}√${m} + ${b}√${m} - ${cTerm}`],
      ],
      `${total}√${m}`,
    );
  },
};

/** a/√(k²m) → simplify the root, then rationalise (e.g. 6/√8 → (3√2)/2 or 12/√18 → 2√2). */
export const rationaliseSimplify: Shape = {
  id: "rationalise-simplify",
  name: "simplify a root in the bottom, then rationalise",
  make: (r): Draft | null => {
    const m = one(r, [2, 3, 5]);
    const k = one(r, [2, 3]);
    const q = r.int(2, 4);
    const a = k * m * q;
    if (a > 48) return null;
    const km2 = k * k * m;
    return exprDraft(
      "rationalise-simplify",
      `${a}/√${km2}`,
      [
        ["solve", `${a}/(${k}√${m})`],
        ["solve", `${m * q}/√${m}`],
      ],
      `${q}√${m}`,
    );
  },
};

/** a/√m + √(b²m) → (a/m + b)√m (rationalise one term, simplify the other, then collect). */
export const rationaliseAndCollect: Shape = {
  id: "rationalise-and-collect",
  name: "rationalise one term and simplify another to combine them",
  make: (r): Draft | null => {
    const m = one(r, [2, 3, 5]);
    const k = r.int(2, 4);
    const b = r.int(2, 5);
    const a = k * m;
    const bm2 = b * b * m;
    if (a > 30 || bm2 > 100) return null;
    const sub = r.next() < 0.35 && k + b > 2 && k !== b;
    const total = sub ? Math.abs(k - b) : k + b;
    if (sub && k < b) {
      return exprDraft(
        "rationalise-and-collect",
        `√${bm2} - ${a}/√${m}`,
        [["solve", `${b}√${m} - ${k}√${m}`]],
        total === 1 ? `√${m}` : `${total}√${m}`,
      );
    }
    const op = sub ? "-" : "+";
    return exprDraft(
      "rationalise-and-collect",
      `${a}/√${m} ${op} √${bm2}`,
      [["solve", `${k}√${m} ${op} ${b}√${m}`]],
      total === 1 ? `√${m}` : `${total}√${m}`,
    );
  },
};

/** √(x^a · ∛(x^(3c))) → x^((a + c)/2) when a + c is even: a nested root collapses to a whole power. */
export const nestedRootCollapse: Shape = {
  id: "nested-root-collapse",
  name: "a nested root that collapses to a whole power",
  make: (r): Draft | null => {
    const x = letter(r);
    const [a, c] = one(r, [[1, 1], [3, 1], [1, 3], [2, 2], [4, 2], [2, 4], [3, 3], [5, 1]] as const);
    const k = (a + c) / 2;
    const xa = a === 1 ? x : `${x}^${a}`;
    const xc = c === 1 ? x : `${x}^${c}`;
    const goal = k === 1 ? x : `${x}^${k}`;
    if (gcd(a, c) === 0) return null;
    return exprDraft(
      "nested-root-collapse",
      `√(${xa}*root_3(${x}^${3 * c}))`,
      [
        ["solve", `√(${xa}*${xc})`],
        ["solve", `√(${x}^${a + c})`],
      ],
      goal,
    );
  },
};

export const ROOTS_BOOK: Partial<Record<Level, Shape[]>> = {
  easy: [rationaliseClean],
  medium: [sumOfSurds, rationaliseSimplify],
  hard: [rationaliseAndCollect, nestedRootCollapse],
};
