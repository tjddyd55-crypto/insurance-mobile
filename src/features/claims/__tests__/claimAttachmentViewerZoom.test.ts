import {
  CLAIM_ATTACHMENT_ZOOM_MAX,
  CLAIM_ATTACHMENT_ZOOM_MIN,
  claimAttachmentQuarterTurn,
  claimAttachmentRotatedFrame,
  stepClaimAttachmentZoom,
} from "../claimAttachmentViewerZoom";

describe("claimAttachmentViewerZoom", () => {
  it("확대·축소 단계는 범위 안에서만 변한다", () => {
    expect(stepClaimAttachmentZoom(1, "in")).toBe(1.25);
    expect(stepClaimAttachmentZoom(CLAIM_ATTACHMENT_ZOOM_MIN, "out")).toBe(CLAIM_ATTACHMENT_ZOOM_MIN);
    expect(stepClaimAttachmentZoom(CLAIM_ATTACHMENT_ZOOM_MAX, "in")).toBe(CLAIM_ATTACHMENT_ZOOM_MAX);
  });

  it("90/270도 회전 시 프레임 가로·세로를 맞바꾼다", () => {
    expect(claimAttachmentQuarterTurn(90)).toBe(true);
    expect(claimAttachmentQuarterTurn(180)).toBe(false);
    expect(claimAttachmentRotatedFrame(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(claimAttachmentRotatedFrame(400, 300, 0)).toEqual({ width: 400, height: 300 });
  });
});