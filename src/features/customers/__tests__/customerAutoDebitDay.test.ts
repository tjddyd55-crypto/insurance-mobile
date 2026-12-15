import {
  autoDebitDayFromFormValue,
  autoDebitDayToFormValue,
  buildAutoDebitDaySelectOptions,
  formatAutoDebitDayDisplay,
  normalizeAutoDebitDay,
} from '../customerAutoDebitDay';
import { customerBasicFormToPayload, customerToForm } from '../customerForm';
import { normalizeCustomerNotes } from '../customerModel';
import type { CustomerRecord } from '../types';

describe('customerAutoDebitDay', () => {
  it('normalizes valid day and rejects invalid API values', () => {
    expect(normalizeAutoDebitDay(15)).toBe(15);
    expect(normalizeAutoDebitDay('20')).toBe(20);
    expect(normalizeAutoDebitDay(null)).toBeNull();
    expect(normalizeAutoDebitDay('')).toBeNull();
    expect(normalizeAutoDebitDay(0)).toBeNull();
    expect(normalizeAutoDebitDay(32)).toBeNull();
    expect(normalizeAutoDebitDay('abc')).toBeNull();
  });

  it('formats display and select options', () => {
    expect(formatAutoDebitDayDisplay(15)).toBe('매월 15일');
    expect(formatAutoDebitDayDisplay(null)).toBe('—');
    const options = buildAutoDebitDaySelectOptions();
    expect(options[0]).toEqual({ value: '', label: '미설정' });
    expect(options).toHaveLength(32);
    expect(options[15]).toEqual({ value: '15', label: '15일' });
  });

  it('maps form values to save payload null', () => {
    expect(autoDebitDayToFormValue(7)).toBe('7');
    expect(autoDebitDayToFormValue(null)).toBe('');
    expect(autoDebitDayFromFormValue('')).toBeNull();
    expect(autoDebitDayFromFormValue('31')).toBe(31);
  });
});

describe('customer notes autoDebitDay integration', () => {
  const existing: CustomerRecord = {
    id: 1,
    userId: 'u1',
    name: '테스트',
    ssn: '',
    gender: null,
    phone: '',
    isDriver: null,
    carType: '',
    carNumber: '',
    carModel: '',
    carYear: '',
    renewalDate: '',
    nextAgeDate: null,
    insuranceAge: null,
    carrier: '',
    address: '',
    height: '',
    weight: '',
    job: '',
    driving: '',
    medical: '',
    notes: {
      items: [],
      insuranceHistory: '',
      accountNumber: '국민 123',
      autoDebitDay: 15,
      treatmentHistoryNote: '',
      medicationHistoryNote: '',
    },
    isFavorite: false,
    smsOptOut: false,
    createdAt: '',
  };

  it('round-trips through normalize and basic save payload', () => {
    expect(normalizeCustomerNotes({ autoDebitDay: 15 }).autoDebitDay).toBe(15);

    const form = customerToForm(existing);
    expect(form.autoDebitDay).toBe('15');

    form.autoDebitDay = '';
    const payload = customerBasicFormToPayload(form, existing);
    expect(payload.notes?.autoDebitDay).toBeNull();
    expect(payload.notes?.accountNumber).toBe('국민 123');
  });
});