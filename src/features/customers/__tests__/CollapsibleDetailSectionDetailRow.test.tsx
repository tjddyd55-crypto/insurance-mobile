import type { ComponentProps } from 'react';
import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { DesignSystemProvider, fontWeight, getTheme } from '../../../design-system';
import { CUSTOMER_DETAIL_EMPTY_VALUE } from '../customerDetailPresentation';
import { DetailRow } from '../CollapsibleDetailSection';

const colors = getTheme('light').colors;

function renderRow(
  props: ComponentProps<typeof DetailRow>,
) {
  return render(
    <DesignSystemProvider>
      <DetailRow {...props} />
    </DesignSystemProvider>,
  );
}

function valueStyle(ui: ReturnType<typeof renderRow>, label: string, value: string) {
  return StyleSheet.flatten(
    ui.getByLabelText(`${label}, ${value}`).props.style,
  );
}

describe('DetailRow profileValueStyle', () => {
  it('기본: 미등록(—) 값도 bodyStrong·기본 텍스트 색', () => {
    const ui = renderRow({
      label: '메모',
      value: CUSTOMER_DETAIL_EMPTY_VALUE,
    });
    const style = valueStyle(ui, '메모', CUSTOMER_DETAIL_EMPTY_VALUE);
    expect(style.fontWeight).toBe(fontWeight.semibold);
    expect(style.color).toBe(colors.text);
  });

  it('profileValueStyle: 미등록(—)은 body·보조색', () => {
    const ui = renderRow({
      label: '주소',
      value: CUSTOMER_DETAIL_EMPTY_VALUE,
      profileValueStyle: true,
    });
    const style = valueStyle(ui, '주소', CUSTOMER_DETAIL_EMPTY_VALUE);
    expect(style.fontWeight).toBe(fontWeight.regular);
    expect(style.color).toBe(colors.textSecondary);
  });

  it('profileValueStyle: 등록값은 bodyStrong·기본 텍스트 색', () => {
    const ui = renderRow({
      label: '주소',
      value: '서울',
      profileValueStyle: true,
    });
    const style = valueStyle(ui, '주소', '서울');
    expect(style.fontWeight).toBe(fontWeight.semibold);
    expect(style.color).toBe(colors.text);
  });
});

describe('DetailRow — 기본정보 외 섹션 회귀', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('path');

  const read = (file: string) =>
    fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

  it('화재·사업자 섹션은 profileValueStyle을 넘기지 않는다', () => {
    expect(read('detail-sections/CustomerFireInsuranceDetailSection.tsx')).not.toMatch(
      /profileValueStyle/,
    );
    expect(read('detail-sections/CustomerBusinessDetailSection.tsx')).not.toMatch(
      /profileValueStyle/,
    );
  });
});