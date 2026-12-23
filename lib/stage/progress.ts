/**
 * Position in the shape sequence: 0 is the first shape, 1 the second, and so on.
 * A chapter's shape assembles while its top edge crosses the viewport.
 */
export function stageProgress(scrollY: number, viewport: number, tops: readonly number[]): number {
  let progress = 0;

  for (let i = 1; i < tops.length; i++) {
    progress += Math.min(1, Math.max(0, (scrollY + viewport * 0.95 - tops[i]) / (viewport * 0.8)));
  }

  return progress;
}
