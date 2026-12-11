/**
 * Plain text order for `sort()`: by character code, exactly what `sort()` does when it is given
 * nothing. Passing it says the order is meant, and keeps anything built from a sorted list
 * (fingerprints, price notes) the same on every computer, whatever its language settings.
 */
export function byText(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}
