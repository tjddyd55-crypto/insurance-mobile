import { lightTheme } from "../../../design-system";
import { claimEditorChoiceLabelStyle, claimEditorChoiceSurface } from "../claimEditorChoiceStyle";

describe("claimEditorChoiceSurface", () => {
  it("미선택도 동일한 배경과 테두리 너비를 유지한다", () => {
    expect(claimEditorChoiceSurface(lightTheme, false)).toEqual({
      backgroundColor: lightTheme.colors.surface,
      borderColor: lightTheme.colors.border,
      borderWidth: 1,
    });
  });

  it("checked는 연한 표면과 진한 테두리", () => {
    const style = claimEditorChoiceSurface(lightTheme, true);
    expect(style.backgroundColor).toBe(lightTheme.colors.surface);
    expect(style.borderColor).toBe(lightTheme.colors.text);
    expect(style.backgroundColor).not.toBe(lightTheme.colors.primarySoft);
    expect(style.borderColor).not.toBe(lightTheme.colors.primary);
  });

  it("선택·미선택 라벨 모두 버튼 글꼴 두께 600을 쓴다", () => {
    expect(claimEditorChoiceLabelStyle(true).fontWeight).toBe("600");
    expect(claimEditorChoiceLabelStyle(false).fontWeight).toBe("600");
  });
});