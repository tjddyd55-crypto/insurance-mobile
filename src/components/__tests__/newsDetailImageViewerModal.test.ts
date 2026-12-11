// @ts-nocheck
import * as fs from 'node:fs';
import * as path from 'node:path';

function readSource(fileName: string): string {
  return fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8');
}

describe('NewsDetailImageViewerModal', () => {
  it('wraps modal content with GestureHandlerRootView for pinch gestures', () => {
    const source = readSource('NewsDetailImageViewerModal.tsx');
    expect(source).toMatch(/GestureHandlerRootView/);
    expect(source).toMatch(/Gesture\.Pinch/);
    expect(source).toMatch(/Gesture\.Pan/);
    expect(source).toMatch(/Gesture\.Simultaneous/);
  });

  it('resets transform when image url changes', () => {
    const source = readSource('NewsDetailImageViewerModal.tsx');
    expect(source).toMatch(/resetTransform/);
    expect(source).toMatch(/const uri = String\(imageUrl .+?\.trim\(\)/);
    expect(source).toMatch(/useEffect\(\(\) => \{\s*resetTransform\(\);[\s\S]+?\}, \[resetTransform, uri\]\)/);
  });

  it('clamps pan using contain rendered size and viewport bounds', () => {
    const source = readSource('NewsDetailImageViewerModal.tsx');
    expect(source).toMatch(/calculateContainRenderedSize/);
    expect(source).toMatch(/calculatePanBounds/);
    expect(source).toMatch(/clampTranslation/);
    expect(source).toMatch(/hasValidGeometry/);
    expect(source).toMatch(/Image\.getSize/);
    expect(source).toMatch(/resizeMode="contain"/);
  });

  it('does not commit the saved pan offset during pan updates', () => {
    const source = readSource('NewsDetailImageViewerModal.tsx');
    expect(source).toMatch(
      /savedTranslateX\.value \+ event\.translationX,[\s\S]*savedTranslateY\.value \+ event\.translationY,[\s\S]*false/,
    );
    expect(source).toMatch(
      /\.onEnd\(\(\) => \{[\s\S]*applyClampedTranslation\(translateX\.value, translateY\.value, true\)/,
    );
  });
});

it('commits the last displayed scale without a release animation', () => {
 const source = readSource('NewsDetailImageViewerModal.tsx');
 expect(source).toContain('continuousNewsPinchScale');
 expect(source).not.toContain('withTiming');
 const finalize = source.slice(source.indexOf('.onFinalize'), source.indexOf('const panGesture'));
 expect(finalize).toContain('savedScale.set(scale.value)');
 expect(finalize).not.toMatch(/scale\.value\s*=/);
});
