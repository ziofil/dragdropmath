import { describe, expect, it } from "vitest";
import { createDeck, PRACTICE, shapeIdAt, type Level } from "./practice";
import { rng } from "./write";

describe("anti-repeat deck", () => {
  it("cycles through every shape in a level before repeating and never repeats back-to-back", () => {
    const r = rng(42);
    const deck = createDeck(() => r.int(1, 1_000_000_000));

    for (const mode of ["practice", "predict"] as const) {
      for (const [chapterId, levels] of Object.entries(PRACTICE)) {
        for (const level of ["easy", "medium", "hard"] as Level[]) {
          const shapes = levels[level];
          if (shapes.length < 2) continue;

          // Deal two full cycles + 2 extra.
          const picked: string[] = [];
          let seed = deck.next(mode, chapterId, level);
          for (let i = 0; i < shapes.length * 2 + 2; i++) {
            const id = shapeIdAt(chapterId, level, seed, mode)!;
            picked.push(id);
            seed = deck.next(mode, chapterId, level, seed);
          }

          // First full cycle covers every shape exactly once.
          expect(new Set(picked.slice(0, shapes.length)).size).toBe(shapes.length);
          // Second full cycle covers every shape exactly once.
          expect(new Set(picked.slice(shapes.length, shapes.length * 2)).size).toBe(shapes.length);
          // Never two identical shapes in a row (including across cycle boundaries).
          for (let i = 1; i < picked.length; i++) {
            expect(picked[i]).not.toBe(picked[i - 1]);
          }
        }
      }
    }
  });
});
