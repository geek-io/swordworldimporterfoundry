/** Power ratings. The results for a 2d roll of 3..12 identify the rating a printed Power Table belongs to. */
export const POWER_ROWS = {
  0: [0, 0, 0, 1, 2, 2, 3, 3, 4, 4], 10: [1, 1, 2, 3, 3, 4, 5, 5, 6, 7], 11: [1, 2, 2, 3, 3, 4, 5, 6, 6, 7], 17: [1, 2, 3, 4, 5, 5, 6, 7, 7, 8],
  20: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 27: [2, 3, 4, 6, 6, 8, 8, 9, 9, 10], 30: [2, 4, 4, 6, 7, 8, 9, 10, 10, 10],
};
/** Rating whose printed row matches `values`, or null. `known` adds rows learned from earlier imports. */
export function ratingOf(values, known = {}) {
  if (!Array.isArray(values) || values.length !== 10) return null;
  const k = values.join();
  const hit = Object.entries({ ...POWER_ROWS, ...known }).find(([, row]) => Array.isArray(row) && row.join() === k);
  return hit ? Number(hit[0]) : null;
}
