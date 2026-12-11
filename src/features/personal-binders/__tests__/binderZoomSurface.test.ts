// @ts-nocheck
import * as fs from 'node:fs';
import * as path from 'node:path';

const source = fs.readFileSync(
  path.join(__dirname, '../BinderZoomSurface.tsx'),
  'utf8',
);

describe('BinderZoomSurface zoom layout', () => {
  it('keeps scroll content padding stable while zooming', () => {
    expect(source).toMatch(/paddingVertical: verticalPadding/);
    expect(source).not.toMatch(/scrollEnabled \? height : undefined/);
    expect(source).not.toMatch(/scrollEnabled && !pageTallerThanViewport/);
  });

  it('uses focal-point pinch math and scroll offset compensation', () => {
    expect(source).toMatch(/translationForFocalPinch/);
    expect(source).toMatch(/focalPointToPageLocal/);
    expect(source).toMatch(/translateY\.set\(translateY\.get\(\) \+ scrollComp\)/);
    expect(source).toMatch(/disableScrollForPinch/);
  });
});
