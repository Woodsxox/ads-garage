/**
 * A small deterministic hash in [0, 1). Simulations use it so the same key (a campaign and a day,
 * say) always produces the same invented number.
 */
export function seeded(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}
