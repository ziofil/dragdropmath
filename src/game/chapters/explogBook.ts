/**
 * Exponentials and logarithms as textbook exercises have them: evaluating
 * exact logs, ln of e-powers, roots inside logs, cancelling constants across
 * log differences, and e-to-a-log quotients that collapse cleanly. Letters
 * are positive.
 */
import type { Stage } from "../generate/way";
import { gcd, one, type Draft, type Level, type Rng, type Shape } from "../generate/write";

const letter = (r: Rng) => (r.next() < 0.75 ? "x" : one(r, ["y", "a"]));

/** Build a positive-letters expression Draft with coarse milestones and stages. */
function exprDraft(shape: string, start: string, legs: [Stage | Stage[], string][], goal: string, last: Stage | Stage[] = "solve"): Draft {
  const stages = [...legs.map(([k]) => k), last].map((k) => (Array.isArray(k) ? k : [k]));
  return { shape, start, via: legs.map(([, s]) => s), goal, stages, positive: true };
}

/** log_b(b^k) ± log_c(c^m) → clean integer (actually uses power-of-base + evaluate-log). */
export const logEvalSum: Shape = {
  id: "log-eval-sum",
  name: "two logs that work out to whole numbers",
  make: (r): Draft | null => {
    const pairs: [number, number][] = [
      [2, 2], [2, 3], [2, 4], [2, 5],
      [3, 2], [3, 3], [3, 4],
      [4, 2], [4, 3],
      [5, 2], [5, 3],
    ];
    const [b, k] = one(r, pairs);
    const [c, m] = one(r, pairs);
    if (b === c && k === m) return null;
    const sub = r.next() < 0.4 && k > m;
    const ans = sub ? k - m : k + m;
    const op = sub ? "-" : "+";
    return exprDraft(
      "log-eval-sum",
      `log_${b}(${b ** k}) ${op} log_${c}(${c ** m})`,
      [["solve", `${k} ${op} ${m}`]],
      `${ans}`,
    );
  },
};

/** ln(e^k · x) → k + ln(x): split product, pull power out, ln(e) = 1. */
export const lnEProduct: Shape = {
  id: "ln-e-product",
  name: "ln of e to a power times a letter",
  make: (r): Draft | null => {
    const x = letter(r);
    const k = r.int(2, 6);
    return exprDraft(
      "ln-e-product",
      `ln(e^${k}*${x})`,
      [["solve", `ln(e^${k}) + ln(${x})`]],
      `${k} + ln(${x})`,
    );
  },
};

/** ln(x^a · √x) → ((2a + 1)/2)ln(x) (combining log rules, roots, and fractions). */
export const lnRootPower: Shape = {
  id: "ln-root-power",
  name: "ln of a power times a root",
  make: (r): Draft | null => {
    const x = letter(r);
    const a = r.int(1, 5);
    const xa = a === 1 ? x : `${x}^${a}`;
    const num = 2 * a + 1;
    return exprDraft(
      "ln-root-power",
      `ln(${xa}*√${x})`,
      [
        ["solve", `ln(${xa}) + ln(√${x})`],
        ["solve", `${a === 1 ? "" : a}ln(${x}) + (1/2)ln(${x})`],
      ],
      `(${num}/2)ln(${x})`,
    );
  },
};

/** ln(a·x^p) − ln(a·x^q) → (p − q)ln(x): the constant a cancels out. */
export const logCancelConst: Shape = {
  id: "log-cancel-const",
  name: "difference of two logs where the number cancels",
  make: (r): Draft | null => {
    const x = letter(r);
    const a = one(r, [2, 3, 5, 7]);
    const q = r.int(1, 3);
    const diff = r.int(2, 5);
    const p = q + diff;
    const xq = q === 1 ? x : `${x}^${q}`;
    return exprDraft(
      "log-cancel-const",
      `ln(${a}${x}^${p}) - ln(${a}${xq})`,
      [
        ["solve", `ln((${a}${x}^${p})/(${a}${xq}))`],
        ["solve", `ln(${x}^${diff})`],
      ],
      `${diff}ln(${x})`,
    );
  },
};

/** log_b(b^k · x^m) − m·log_b(x) → k: the x terms cancel completely, leaving a number. */
export const logBaseCancel: Shape = {
  id: "log-base-cancel",
  name: "a log expression where the letter cancels out",
  make: (r): Draft | null => {
    const x = letter(r);
    const [b, k] = one(r, [[2, 2], [2, 3], [2, 4], [3, 2], [3, 3], [5, 2]] as const);
    const m = r.int(2, 5);
    return exprDraft(
      "log-base-cancel",
      `log_${b}(${b ** k}*${x}^${m}) - ${m}log_${b}(${x})`,
      [
        ["solve", `log_${b}(${b ** k}) + log_${b}(${x}^${m}) - ${m}log_${b}(${x})`],
        ["solve", `log_${b}(${b ** k}) + ${m}log_${b}(${x}) - ${m}log_${b}(${x})`],
        ["solve", `log_${b}(${b ** k})`],
      ],
      `${k}`,
    );
  },
};

/** e^(a·ln(x) + ln(c)) / (c·x^b) → x^(a − b): looks intimidating, collapses cleanly. */
export const eLogQuotient: Shape = {
  id: "e-log-quotient",
  name: "e to a sum of logs over a term, collapsing cleanly",
  make: (r): Draft | null => {
    const x = letter(r);
    const c = one(r, [2, 3, 5, 7]);
    const b = r.int(1, 3);
    const diff = r.int(1, 4);
    const a = b + diff;
    const xb = b === 1 ? x : `${x}^${b}`;
    const goal = diff === 1 ? x : `${x}^${diff}`;
    if (gcd(a, c) === 0) return null;
    return exprDraft(
      "e-log-quotient",
      `e^(${a}ln(${x}) + ln(${c}))/(${c}${xb})`,
      [
        ["solve", `e^(ln(${x}^${a}) + ln(${c}))/(${c}${xb})`],
        ["solve", `e^(ln(${x}^${a}*${c}))/(${c}${xb})`],
        ["solve", `(${x}^${a}*${c})/(${c}${xb})`],
      ],
      goal,
    );
  },
};

export const EXPLOG_BOOK: Partial<Record<Level, Shape[]>> = {
  easy: [logEvalSum, lnEProduct],
  medium: [lnRootPower, logCancelConst],
  hard: [logBaseCancel, eLogQuotient],
};
