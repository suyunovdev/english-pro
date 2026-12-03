/**
 * Adaptiv lug‘at testi ("zinapoya" usuli).
 * So‘zlar chastota bo‘yicha tartiblangan: to‘g‘ri javob — qiyinroq (kamroq uchraydigan) so‘zga,
 * xato — osonroq so‘zga o‘tkazadi; qadam har savolda qisqaradi va bilim chegarasiga yaqinlashadi.
 */
export type Trial = { idx: number; ok: boolean };

export const TEST_LEN = 20;

function replay(n: number, trials: Trial[]): number[] {
  let pos = n * 0.3;
  let step = n * 0.25;
  const path = [pos];
  for (const tr of trials) {
    pos = Math.min(n - 1, Math.max(0, pos + (tr.ok ? step : -step)));
    step = Math.max(step * 0.72, n * 0.03);
    path.push(pos);
  }
  return path;
}

/** Navbatdagi savol uchun so‘z indeksi (hali so‘ralmagan eng yaqin so‘z). */
export function nextIndex(n: number, trials: Trial[]): number {
  const path = replay(n, trials);
  const want = Math.round(path[path.length - 1]);
  const asked = new Set(trials.map((t) => t.idx));
  for (let d = 0; d < n; d++) {
    for (const i of [want - d, want + d]) if (i >= 0 && i < n && !asked.has(i)) return i;
  }
  return want;
}

/** Taxminan nechta so‘z ma’lum (0…n): oxirgi qadamlardagi o‘rtacha chegara. */
export function estimate(n: number, trials: Trial[]): number {
  if (!trials.length) return 0;
  if (trials.every((t) => t.ok)) return n;
  if (trials.every((t) => !t.ok)) return 0;
  const tail = replay(n, trials).slice(Math.max(1, trials.length - 8));
  const avg = tail.reduce((a, b) => a + b, 0) / tail.length;
  return Math.round(Math.min(n, Math.max(0, avg)));
}
