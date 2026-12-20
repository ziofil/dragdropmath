// Random expressions, equations and inequalities, and every move on them (all moves, as in the
// sandbox), a few steps deep (run by fuzz.any.test.ts and fuzz.positive.test.ts, in parallel): an expression keeps its value, an equation keeps a solution it had,
// an inequality stays true where it was true. invariants.test.ts checks the states exercises
// reach; the moves found wrong by others (∛3·∛3 gave 3) were outside them. The pieces are often
// built twice (∛3·∛3, x²·x³, 2(x + 1) + 3(x + 1)), since equal pieces are where merges happen.
import { describe, expect, it } from "vitest";
import type { Expr, MathState } from "../../expr/types";
import { printState } from "../../expr/key";
import { parseState } from "../../expr/parse";
import { evaluate } from "../../expr/eval";
import { relOf } from "../../expr/build";
import { breaksAt } from "../../expr/conditions";
import { allNodes } from "../../expr/tree";
import { ALL_RULES, operatorMove, stepsFrom } from "..";
import { tidied } from "../../game/tidy";
import { assuming } from "../../expr/setting";
import { one, rng, type Rng } from "../../game/generate/write";
import { SLOW } from "../../game/testing/corpus";

/** How many: FUZZ=<n> times the usual; slow runs (npm run test:all) and CI take 5 (all four wrong moves it found showed by then). */
const SCALE = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ ?? (SLOW ? 5 : 1));
const WALK = 3;

type Env = Record<string, number>;
/** Letters standing for any number: negatives too. */
const ANY: Env[] = [
  { x: -1.7, y: 2.3, a: -0.6 },
  { x: 0.45, y: -3.1, a: 1.9 },
  { x: 2.7, y: 0.8, a: -2.2 },
];
const POSITIVE: Env[] = [
  { x: 0.45, y: 2.3, a: 1.9 },
  { x: 2.7, y: 0.8, a: 3.3 },
  { x: 1.3, y: 4.1, a: 0.7 },
];

/** An expression's source, `depth` levels of structure deep. */
function expression(r: Rng, depth: number): string {
  const letter = () => (r.next() < 0.6 ? "x" : one(r, ["y", "a"]));
  const n = () => String(r.int(1, 9));
  if (depth <= 0) return r.next() < 0.4 ? n() : r.next() < 0.6 ? letter() : `${n()}${letter()}`;
  const sub = () => expression(r, depth - 1);
  const b = (s: string) => `(${s})`;
  const exponent = () => one(r, ["2", "3", "(-1)", "(1/2)", "(1/3)", "(2/3)", "(3/2)"]);
  switch (r.int(0, 15)) {
    case 0:
      return `${sub()} + ${sub()}`;
    case 1:
      return `${sub()} - ${sub()}`;
    case 2:
      return `${b(sub())}${b(sub())}`;
    case 3:
      return `${b(sub())}/${b(sub())}`;
    case 4:
      return `${b(sub())}^${exponent()}`;
    case 5:
      return `sqrt(${sub()})`;
    case 6:
      return `root_${one(r, [3, 4])}(${sub()})`;
    case 7:
      return `ln(${sub()})`;
    case 8:
      return `log_${one(r, [2, 3, 10])}(${sub()})`;
    case 9:
      return `e^${b(sub())}`;
    // The same piece twice (or three times): a product, a quotient, a sum, powers of it, a shared factor.
    case 10: {
      const s = b(sub());
      return r.next() < 0.7 ? `${s}${s}` : `${s}${s}${s}`;
    }
    case 11: {
      const s = b(sub());
      return `${s}${b(sub())}/${s}`;
    }
    case 12: {
      const s = sub();
      return `${s} ${one(r, ["+", "-"])} ${s}`;
    }
    case 13: {
      const s = b(sub());
      return `${s}^${exponent()}${s}^${exponent()}`;
    }
    case 14: {
      const s = b(sub());
      return `${s}${b(sub())} ${one(r, ["+", "-"])} ${s}${b(sub())}`;
    }
    default: {
      const s = one(r, ["sqrt", "root_3", "root_4", "ln", "log_2"]);
      const inside = sub();
      return `${s}(${inside})${s}(${inside})`;
    }
  }
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
/** Its value, or NaN where floating point can't be trusted: some part of it undefined, huge, tiny, or underflowed to 0. */
const value = (e: Expr, env: Env) => {
  try {
    for (const n of allNodes(e)) {
      const v = evaluate(n, env);
      if (!Number.isFinite(v) || Math.abs(v) > 1e8 || (v !== 0 && Math.abs(v) < 1e-8)) return NaN;
      if (v === 0 && n.kind === "pow" && evaluate(n.base, env) !== 0) return NaN;
    }
    return evaluate(e, env);
  } catch {
    return NaN;
  }
};
/** Rows: sides 2k and 2k + 1 (one row when there are two sides). */
const rows = (s: MathState): [Expr, Expr][] => Array.from({ length: s.sides.length / 2 }, (_, k) => [s.sides[2 * k], s.sides[2 * k + 1]]);
const COMPARE = { "<": (d: number) => d < 0, ">": (d: number) => d > 0, "≤": (d: number) => d <= 0, "≥": (d: number) => d >= 0 } as const;
/** Is the state true at env: every row ("and"), or some row ("or"), with its conditions met? Null where it can't be told (undefined, or too near the edge). */
function truth(s: MathState, env: Env): boolean | null {
  if (breaksAt(s, env)) return false;
  const rel = relOf(s);
  const each = rows(s).map(([l, r]) => {
    const [a, b] = [value(l, env), value(r, env)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    if (rel === "=") return close(a, b);
    if (close(a, b)) return null;
    return COMPARE[rel](a - b);
  });
  if (each.includes(null)) return null;
  return s.join === "or" ? each.some(Boolean) : each.every(Boolean);
}

/** Every state one move (a drag, a tap, an operator tapped) away, by which rule. */
function next(s: MathState): { rule: string; state: MathState }[] {
  const out: { rule: string; state: MathState }[] = stepsFrom(s, ALL_RULES).map((st) => ({
    rule: st.ways[0].candidate.rule,
    state: st.state,
  }));
  for (const side of s.sides)
    for (const node of allNodes(side))
      if (node.kind === "sum" || node.kind === "prod")
        for (const item of (node.kind === "sum" ? node.terms : node.factors).slice(1)) {
          const c = operatorMove(s, item.id, ALL_RULES);
          if (c) out.push({ rule: `${c.rule} (operator)`, state: c.state });
        }
  return out;
}

type Check = (before: MathState, after: MathState) => string | null;

/** A random walk from `start`, checking every move from every state on the way (and tidying after it). */
function walk(r: Rng, start: MathState, check: Check, problems: Set<string>) {
  let s = start;
  for (let step = 0; step < WALK; step++) {
    const moves = next(s);
    if (!moves.length) return;
    const tidy = moves.map((m) => ({ ...m, state: tidied(s, m.state) }));
    for (const m of [...moves, ...tidy.map((t) => ({ ...t, rule: `${t.rule} (tidied)` }))]) {
      const wrong = check(s, m.state);
      if (wrong) problems.add(`${m.rule}: ${printState(s)} → ${printState(m.state)}  ${wrong}`);
    }
    s = one(r, tidy).state;
  }
}

const sameValue =
  (envs: Env[]): Check =>
  (a, b) => {
    for (const env of envs) {
      const [x, y] = [value(a.sides[0], env), value(b.sides[0], env)];
      if (Number.isFinite(x) && Number.isFinite(y) && !close(x, y)) return `(${x.toFixed(4)} vs ${y.toFixed(4)} at ${JSON.stringify(env)})`;
    }
    return null;
  };

/** Where an equation held, it still holds (a move may add answers, as squaring does, but never lose one). */
const keepsSolution =
  (env: Env): Check =>
  (_, b) =>
    truth(b, env) === false ? `(loses the solution ${JSON.stringify(env)})` : null;

/** True and false stay so wherever they can be told. */
const sameTruth =
  (envs: Env[]): Check =>
  (a, b) => {
    for (const env of envs) {
      const [x, y] = [truth(a, env), truth(b, env)];
      if (x !== null && y !== null && x !== y) return `(${x} before, ${y} after, at ${JSON.stringify(env)})`;
    }
    return null;
  };

const parsed = (src: string, positive: boolean): MathState | null => {
  try {
    return assuming(parseState(src), positive);
  } catch {
    return null;
  }
};

/** A nice number (a whole number or a fraction with a small bottom) as source, or null. */
function nice(v: number): string | null {
  for (let d = 1; d <= 12; d++) {
    const n = Math.round(v * d);
    if (Math.abs(v * d - n) < 1e-9) return d === 1 ? `${n}` : `(${n}/${d})`;
  }
  return null;
}

/** The checks, on letters that stand for any number or (`positive`) for positive ones only. */
export function fuzz(positive: boolean) {
  describe("random states: every move keeps what it must", () => {
    const envs = positive ? POSITIVE : ANY;
    const letters = positive ? "positive letters" : "any letters";

    it(
      `expressions keep their value (${letters})`,
      () => {
        const r = rng(positive ? 2 : 1);
        const problems = new Set<string>();
        for (let i = 0; i < 400 * SCALE; i++) {
          const s = parsed(expression(r, r.int(1, 3)), positive);
          if (s) walk(r, s, sameValue(envs), problems);
        }
        expect([...problems]).toEqual([]);
      },
      60_000 * SCALE,
    );

    it(
      `equations keep their solution (${letters})`,
      () => {
        const r = rng(positive ? 4 : 3);
        const problems = new Set<string>();
        for (let made = 0, tries = 0; made < 200 * SCALE && tries < 5000 * SCALE; tries++) {
          // A point, a left side, and a right side made to equal it there.
          const env: Env = {
            x: one(r, positive ? [1, 2, 3, 4, 9, 1 / 2] : [-3, -2, -1 / 2, 1, 2, 3, 4]),
            y: one(r, [1, 2, 5]),
            a: one(r, [2, 3]),
          };
          const [left, right] = [expression(r, r.int(1, 2)), expression(r, r.int(0, 2))];
          const l = parsed(left, positive);
          const m = parsed(right, positive);
          if (!l || !m) continue;
          const c = nice(value(l.sides[0], env) - value(m.sides[0], env));
          if (c === null) continue;
          const s = parsed(`${left} = ${c === "0" ? right : `${right} + ${c}`}`, positive);
          if (!s || truth(s, env) !== true) continue;
          made++;
          walk(r, s, keepsSolution(env), problems);
        }
        expect([...problems]).toEqual([]);
      },
      60_000 * SCALE,
    );

    it(
      `inequalities stay true where they were (${letters})`,
      () => {
        const r = rng(positive ? 6 : 5);
        const problems = new Set<string>();
        for (let i = 0; i < 150 * SCALE; i++) {
          const s = parsed(`${expression(r, r.int(1, 2))} ${one(r, ["<", ">", "<=", ">="])} ${expression(r, r.int(0, 2))}`, positive);
          if (s) walk(r, s, sameTruth(envs), problems);
        }
        expect([...problems]).toEqual([]);
      },
      60_000 * SCALE,
    );
  });
}
