export const CLAIM_ATTACHMENT_ZOOM_MIN = 0.5;
export const CLAIM_ATTACHMENT_ZOOM_MAX = 3;
export const CLAIM_ATTACHMENT_ZOOM_STEP = 0.25;
export const CLAIM_ATTACHMENT_PDF_FIT = 1;

export function clampClaimAttachmentZoom(scale: number): number {
  if (!Number.isFinite(scale)) return CLAIM_ATTACHMENT_PDF_FIT;
  return Math.min(CLAIM_ATTACHMENT_ZOOM_MAX, Math.max(CLAIM_ATTACHMENT_ZOOM_MIN, scale));
}

export function stepClaimAttachmentZoom(scale: number, direction: "in" | "out"): number {
  const delta = direction === "in" ? CLAIM_ATTACHMENT_ZOOM_STEP : -CLAIM_ATTACHMENT_ZOOM_STEP;
  return clampClaimAttachmentZoom(Number((scale + delta).toFixed(2)));
}

export function claimAttachmentQuarterTurn(rotation: number): boolean {
  const normalized = ((rotation % 360) + 360) % 360;
  return normalized === 90 || normalized === 270;
}

/** Swap viewport width/height when a PDF is rotated 90° or 270° so content fits inside the viewer. */
export function claimAttachmentRotatedFrame(
  width: number,
  height: number,
  rotation: number,
): { width: number; height: number } {
  if (!width || !height) return { width: width || 1, height: height || 1 };
  return claimAttachmentQuarterTurn(rotation)
    ? { width: height, height: width }
    : { width, height };
}