import { lightTheme } from "../../../design-system";
import { claimEditorChoiceLabelStyle, claimEditorChoiceSurface } from "../claimEditorChoiceStyle";

describe("claimEditorChoiceSurface", () => {
  it("unchecked는 추가 스타일 없음", () => {
    expect(claimEditorChoiceSurface(lightTheme, false)).toEqual({});
  });

  it("checked는 연한 표면과 진한 테두리", () => {
    const style = claimEditorChoiceSurface(lightTheme, true);
    expect(style.backgroundColor).toBe(lightTheme.colors.surface);
    expect(style.borderColor).toBe(lightTheme.colors.text);
    expect(style.backgroundColor).not.toBe(lightTheme.colors.primarySoft);
    expect(style.borderColor).not.toBe(lightTheme.colors.primary);
  });

  it("선택된 라벨은 더 굵게 표시한다", () => {
    expect(claimEditorChoiceLabelStyle(true).fontWeight).toBe("700");
    expect(claimEditorChoiceLabelStyle(false).fontWeight).toBe("500");
  });
});