/** Word cloud layout: the cloud shows every word the slider and the table count. */
import { describe, expect, it } from "vitest";
import { SHAPES, layoutCloud, type CloudDesign, type CloudWord, type ShapeId } from "./cloud";

// In Node there is no canvas, so words are measured at about 0.55 em per letter.
const words = (n: number): CloudWord[] =>
  Array.from({ length: n }, (_, i) => ({ word: ["nathanael", "descending", "baptizing", "interpreted", "answered", "preferred", "witness", "god"][i % 8] + (i >= 8 ? i : ""), value: 200 - i * 5, detail: "" }));
const design = (shape: ShapeId, count: number, vertical = true): CloudDesign => ({ theme: "parchment", shape, font: "display", vertical, count });

describe("layoutCloud", () => {
  for (const shape of Object.keys(SHAPES) as ShapeId[])
    for (const n of [18, 27, 36, 80])
      it(`places all ${n} words in a ${shape}`, () => {
        expect(layoutCloud(words(n), design(shape, 150)).placed).toHaveLength(n);
      });

  it("places only as many words as asked for", () => {
    expect(layoutCloud(words(40), design("rectangle", 25)).placed).toHaveLength(25);
  });

  it("keeps every word inside the shape, with a margin, and apart from the others", () => {
    const { placed, width, height } = layoutCloud(words(36), design("heart", 150));
    const inside = SHAPES.heart.inside;
    for (const p of placed) {
      for (let i = 0; i <= 10; i++)
        for (const [x, y] of [[p.x + (i / 10) * p.w, p.y], [p.x + (i / 10) * p.w, p.y + p.h], [p.x, p.y + (i / 10) * p.h], [p.x + p.w, p.y + (i / 10) * p.h]])
          expect(inside(x / width, y / height), `${p.word} at the outline`).toBe(true);
      for (const q of placed) if (q !== p) expect(p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y, `${p.word} on ${q.word}`).toBe(false);
    }
  });
});
