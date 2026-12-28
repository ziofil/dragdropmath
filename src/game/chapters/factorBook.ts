/**
 * Factoring as textbook exercises have it: difference of two squares, monic
 * and common-factor trinomials, biquadratics, and grouping that reveals a
 * difference of squares. Each shape gives coarse milestones and stages; the
 * move engine writes the exact way between them (generate/way.ts).
 */
import { fromAnswers, linear, mul, scale, written } from "../generate/poly";
import type { Stage } from "../generate/way";
import { gcd, one, type Draft, type Level, type Rng, type Shape } from "../generate/write";

const letter = (r: Rng) => (r.next() < 0.75 ? "x" : one(r, ["y", "a", "t"]));

/** (p·x + q) as written in brackets. */
const br = (p: number, q: number, x: string) => `(${written(linear(p, q, x))})`;

/** Build an expression Draft with coarse milestones and stages. */
function exprDraft(shape: string, start: string, legs: [Stage | Stage[], string][], goal: string, last: Stage | Stage[] = "factor"): Draft {
  const stages = [...legs.map(([k]) => k), last].map((k) => (Array.isArray(k) ? k : [k]));
  return { shape, start, via: legs.map(([, s]) => s), goal, stages };
}

/** a²x² − b² or b² − a²x² → (ax − b)(ax + b) or (b − ax)(b + ax). */
export const diffOfSquares: Shape = {
  id: "diff-of-squares",
  name: "a difference of two squares",
  make: (r): Draft | null => {
    const x = letter(r);
    const [a, b] = [one(r, [1, 1, 2, 3, 4]), r.int(2, 9)];
    if (gcd(a, b) !== 1) return null;
    const ax = a === 1 ? x : `${a}${x}`;
    const a2 = a === 1 ? "" : `${a * a}`;
    if (r.next() < 0.3) {
      return exprDraft("diff-of-squares", `${b * b} - ${a2}${x}^2`, [], `(${b} - ${ax})(${b} + ${ax})`);
    }
    return exprDraft("diff-of-squares", `${a2}${x}^2 - ${b * b}`, [], `(${ax} - ${b})(${ax} + ${b})`);
  },
};

/** x² + (u + v)x + uv → (x + u)(x + v), factored by splitting the middle term. */
export const trinomialMonic: Shape = {
  id: "trinomial-monic",
  name: "a quadratic trinomial",
  make: (r): Draft | null => {
    const x = letter(r);
    const [u, v] = [r.signed(1, 7), r.signed(1, 7)];
    // Ensure the second pair after split-term always shares a positive factor (u + v > 0, or both positive).
    if (u === v || u === -v || (u < 0 && v < 0) || (u * v < 0 && u + v < 0)) return null;
    const poly = fromAnswers(x, [-u, 1], [-v, 1]);
    return exprDraft("trinomial-monic", written(poly), [], `${br(1, u, x)}${br(1, v, x)}`);
  },
};

/** k·x² − k·a² → k(x − a)(x + a): take out the common factor first, then difference of squares. */
export const commonThenDiff: Shape = {
  id: "common-then-diff",
  name: "a common factor, then a difference of squares",
  make: (r): Draft | null => {
    const x = letter(r);
    const [k, a] = [r.int(2, 5), r.int(2, 6)];
    if (k * a * a > 80) return null;
    return exprDraft("common-then-diff", `${k}${x}^2 - ${k * a * a}`, [["factor", `${k}(${x}^2 - ${a * a})`]], `${k}(${x} - ${a})(${x} + ${a})`);
  },
};

/** k·x² + k(u + v)x + k·uv or x³ + (u + v)x² + uv·x → take out k (or x), then factor the trinomial. */
export const commonThenTrinomial: Shape = {
  id: "common-then-trinomial",
  name: "a common factor, then a quadratic trinomial",
  make: (r): Draft | null => {
    const x = letter(r);
    const [u, v] = [r.signed(1, 6), r.signed(1, 6)];
    // Ensure the second pair after split-term always shares a positive factor (u + v > 0, or both positive).
    if (u === v || u === -v || (u < 0 && v < 0) || (u * v < 0 && u + v < 0)) return null;
    const base = fromAnswers(x, [-u, 1], [-v, 1]);
    if (r.next() < 0.5) {
      const k = r.int(2, 4);
      const start = written(scale(base, k));
      return exprDraft("common-then-trinomial", start, [["factor", `${k}(${written(base)})`]], `${k}${br(1, u, x)}${br(1, v, x)}`);
    }
    const start = written(mul(linear(1, 0, x), base));
    return exprDraft("common-then-trinomial", start, [["factor", `${x}(${written(base)})`]], `${x}${br(1, u, x)}${br(1, v, x)}`);
  },
};

/** x⁴ − a⁴ → (x² − a²)(x² + a²) → (x − a)(x + a)(x² + a²). */
export const quarticDiff: Shape = {
  id: "quartic-diff",
  name: "a fourth power minus a fourth power",
  make: (r): Draft | null => {
    const x = letter(r);
    const a = one(r, [1, 2, 3]);
    return exprDraft(
      "quartic-diff",
      `${x}^4 - ${a ** 4}`,
      [["factor", `(${x}^2 - ${a * a})(${x}^2 + ${a * a})`]],
      `(${x} - ${a})(${x} + ${a})(${x}^2 + ${a * a})`,
    );
  },
};

/** x⁴ + (a² − b²)x² − a²b² → (x² + a²)(x² − b²) → (x² + a²)(x − b)(x + b). */
export const quarticTrinomial: Shape = {
  id: "quartic-trinomial",
  name: "a quadratic in x², factored all the way",
  make: (r): Draft | null => {
    const x = letter(r);
    // a > b so split-term puts −b²x² first and +a²x² second (both pairs share a positive factor).
    const [a, b] = one(r, [[2, 1], [3, 1], [3, 2], [4, 1], [4, 2], [4, 3], [5, 2], [5, 3]] as const);
    const a2 = a * a;
    const b2 = b * b;
    const mid = a2 - b2;
    const midStr = mid < 0 ? ` - ${-mid}` : ` + ${mid}`;
    return exprDraft(
      "quartic-trinomial",
      `${x}^4${midStr}${x}^2 - ${a2 * b2}`,
      [
        ["factor", `${x}^2(${x}^2 - ${b2}) + ${a2}(${x}^2 - ${b2})`],
        ["factor", `(${x}^2 - ${b2})(${x}^2 + ${a2})`],
      ],
      `(${x} - ${b})(${x} + ${b})(${x}^2 + ${a2})`,
    );
  },
};

/** x³ + c·x² − a²·x − c·a² → (x + c)(x² − a²) → (x + c)(x − a)(x + a). */
export const cubicPairsDiff: Shape = {
  id: "cubic-pairs-diff",
  name: "four terms in pairs, then a difference of squares",
  make: (r): Draft | null => {
    const x = letter(r);
    const [c, a] = [r.signed(1, 5), r.int(2, 4)];
    const a2 = a * a;
    const cs = c < 0 ? ` - ${-c}` : ` + ${c}`;
    const ca2 = c * a2;
    const tail = ca2 < 0 ? ` + ${-ca2}` : ` - ${ca2}`;
    return exprDraft(
      "cubic-pairs-diff",
      `${x}^3${cs}${x}^2 - ${a2}${x}${tail}`,
      [["factor", `${br(1, c, x)}(${x}^2 - ${a2})`]],
      `${br(1, c, x)}(${x} - ${a})(${x} + ${a})`,
    );
  },
};

export const FACTOR_BOOK: Partial<Record<Level, Shape[]>> = {
  medium: [diffOfSquares, trinomialMonic, commonThenDiff],
  hard: [commonThenTrinomial, quarticDiff, quarticTrinomial, cubicPairsDiff],
};
