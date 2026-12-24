/** Shared text-formatting helpers for chart labels. */

/** Truncates a label to fit a single line in a fixed-width chart axis,
 * keeping the full text available for tooltips. Long opening names
 * (e.g. "Indian Defense: Accelerated London System") would otherwise wrap
 * to multiple lines and collide with adjacent category labels. */
export function truncateLabel(text: string, max = 24): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}
