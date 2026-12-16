import { CUSTOMER_DETAIL_EMPTY_VALUE } from './customerDetailPresentation';
import type { SelectFieldOption } from '../../design-system/components/SelectField';

/** 폼 SelectField value — 빈 문자열은 미설정 */
export const AUTO_DEBIT_DAY_FORM_UNSET = '';

export function normalizeAutoDebitDay(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
    return null;
  }
  return parsed;
}

export function formatAutoDebitDayDisplay(day: number | null | undefined): string {
  if (day == null) {
    return CUSTOMER_DETAIL_EMPTY_VALUE;
  }
  return `매월 ${day}일`;
}

export function autoDebitDayToFormValue(day: number | null | undefined): string {
  return day == null ? AUTO_DEBIT_DAY_FORM_UNSET : String(day);
}

export function autoDebitDayFromFormValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return normalizeAutoDebitDay(trimmed);
}

export function buildAutoDebitDaySelectOptions(): SelectFieldOption[] {
  const days = Array.from({ length: 31 }, (_, index) => {
    const day = index + 1;
    return { value: String(day), label: `${day}일` };
  });
  return [{ value: AUTO_DEBIT_DAY_FORM_UNSET, label: '미설정' }, ...days];
}