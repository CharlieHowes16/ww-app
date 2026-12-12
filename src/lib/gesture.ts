/**
 * A horizontal swipe across a card.
 * Right (`prev`) steps to the earlier period. Left (`next`) steps toward the present.
 * A vertical move wins, so the page can keep scrolling.
 */
export function horizontalSwipe(dx: number, dy: number, threshold = 48): "prev" | "next" | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (Math.abs(dx) < threshold) return null;
  if (Math.abs(dx) <= Math.abs(dy)) return null;
  return dx > 0 ? "prev" : "next";
}
