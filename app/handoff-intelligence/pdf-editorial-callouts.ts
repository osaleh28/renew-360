import { OPS } from "pdfjs-dist";
import type { PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";

type Operators = Awaited<ReturnType<PDFPageProxy["getOperatorList"]>>;
type Bounds = readonly [number, number, number, number];

function contains(outer: Bounds, inner: Bounds): boolean {
  return inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3];
}

function pathBounds(value: unknown): Bounds | undefined {
  if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return;
  const numbers = Array.from(value as ArrayLike<number>);
  if (numbers.length !== 4 || !numbers.every(Number.isFinite)) return;
  return [numbers[0], numbers[1], numbers[2], numbers[3]];
}

function isLeaderCallout(path: ArrayLike<number>): boolean {
  // This form paints the arrowed, rounded callout as a compound outline. Ordinary table boxes use straight lines.
  const expected = [0, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 4];
  let index = 0;
  for (const operation of expected) {
    if (path[index] !== operation) return false;
    index += operation === 2 ? 7 : operation === 4 ? 1 : 3;
  }
  return index === path.length;
}

/** Use the callout's inner text clip, excluding its arrow and any underlying clinical text. */
export function excludeDischargeEditorialCallouts(items: TextItem[], { fnArray, argsArray }: Operators): TextItem[] {
  const clips: Bounds[] = [];
  for (let index = 0; index < fnArray.length; index++) {
    const outline = argsArray[index];
    if (fnArray[index] !== OPS.constructPath || outline?.[0] !== OPS.stroke ||
        !outline[1]?.[0] || !isLeaderCallout(outline[1][0])) continue;
    const bounds = pathBounds(outline[2]);
    if (!bounds) continue;
    // The fill color and outline can differ across callouts on the same form.
    const clipOffset = fnArray.slice(index + 1, index + 7).findIndex((operation, offset) => {
      const next = index + 1 + offset;
      return operation === OPS.constructPath && fnArray[next - 1] === OPS.eoClip && argsArray[next]?.[0] === OPS.endPath;
    });
    if (clipOffset === -1) continue;
    const clip = pathBounds(argsArray[index + 1 + clipOffset][2]);
    if (clip && contains(bounds, clip)) clips.push(clip);
  }
  if (clips.length === 0) return items;
  return items.filter((item) => {
    const [, , , , x, y] = item.transform;
    return !clips.some((clip) => contains(clip, [x, y, x + item.width, y]));
  });
}
