import { autoDebitDayFromFormValue, autoDebitDayToFormValue } from "./customerAutoDebitDay";
import {
  EMPTY_ADDRESS_SEARCH,
  formatAddressForSave,
  parseAddressFromSave,
  type AddressSearchValue,
} from "./customerAddressSearch";
import { normalizeCustomerCarrierForSave } from "./customerCarrier";
import { resolveReferrerNameForSave } from "./customerInflowSource";
import type { SaveCustomerPayload } from "./customersApi";
import type { CustomerCarFormItem } from "./customerCarsModel";
import { customerRecordToCarFormItems } from "./customerCarsModel";
import {
  customerBusinessInfoToForm,
  emptyCustomerBusinessInfo,
  isCustomerBusinessInfoEmpty,
  type CustomerBusinessInfo,
} from "./customerBusinessInfo";
import {
  createEmptyFireInsuranceLocation,
  ensureFireInsuranceLocationFormItems,
  customerFireInsuranceLocationRecordToFormItem,
  type CustomerFireInsuranceLocationFormItem,
} from "./customerFireInsuranceLocationsApi";
import type { CustomerSpecialDateFormItem } from "./customerSpecialDatesApi";
import type { CustomerCustomFieldFormItem } from "./customerCustomFieldsApi";
import type { CustomerRecord } from "./types";
import {
  formatKoreanMobilePhone,
  formatKoreanResidentNumber,
  stripPhoneFormatting,
  stripResidentNumberFormatting,
} from "../../utils/inputFormatters";

export type CustomerFormState = {
  name: string;
  ssn: string;
  gender: "" | "male" | "female";
  phone: string;
  birthDate: string;
  carrier: string;
  height: string;
  weight: string;
  address: AddressSearchValue;
  job: string;
  driver: "" | "yes" | "no";
  carType: string;
  carNumber: string;
  carModel: string;
  carYear: string;
  renewalDate: string;
  cars: CustomerCarFormItem[];
  businessInfo: CustomerBusinessInfo;
  fireInsuranceLocations: CustomerFireInsuranceLocationFormItem[];
  specialDates: CustomerSpecialDateFormItem[];
  customFields: CustomerCustomFieldFormItem[];
  inflowSource: string;
  referrerName: string;
  insuranceHistory: string;
  accountNumber: string;
  /** SelectField value — 빈 문자열은 미설정 */
  autoDebitDay: string;
  treatmentHistoryNote: string;
  medicationHistoryNote: string;
  isFavorite: boolean;
  smsOptOut: boolean;
  contractStatus?: SaveCustomerPayload['contractStatus'];
};

export type CustomerFormErrors = Partial<Record<keyof CustomerFormState, string>>;

export const EMPTY_CUSTOMER_FORM: CustomerFormState = {
  name: "",
  ssn: "",
  gender: "",
  phone: "",
  birthDate: "",
  carrier: "",
  height: "",
  weight: "",
  address: { ...EMPTY_ADDRESS_SEARCH },
  job: "",
  driver: "",
  carType: "",
  carNumber: "",
  carModel: "",
  carYear: "",
  renewalDate: "",
  businessInfo: emptyCustomerBusinessInfo(),
  fireInsuranceLocations: [createEmptyFireInsuranceLocation()],
  cars: customerRecordToCarFormItems({
    id: 0,
    userId: "",
    name: "",
    ssn: "",
    gender: null,
    insuranceAge: null,
    nextAgeDate: null,
    isDriver: null,
    carType: "",
    notes: {
      items: [],
      insuranceHistory: "",
      accountNumber: "",
      autoDebitDay: null,
      treatmentHistoryNote: "",
      medicationHistoryNote: "",
    },
    phone: "",
    carrier: "",
    address: "",
    height: "",
    weight: "",
    job: "",
    driving: "",
    medical: "",
    carNumber: "",
    carModel: "",
    carYear: "",
    renewalDate: "",
    isFavorite: false,
    smsOptOut: false,
    createdAt: "",
  }),
  specialDates: [],
  customFields: [],
  inflowSource: "",
  referrerName: "",
  insuranceHistory: "",
  accountNumber: "",
  autoDebitDay: "",
  treatmentHistoryNote: "",
  medicationHistoryNote: "",
  isFavorite: false,
  smsOptOut: false,
};

function ymd(value: string | null | undefined): string {
  const head = String(value ?? "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(head) ? head : "";
}

export function customerToForm(customer: CustomerRecord): CustomerFormState {
  return {
    name: customer.name,
    ssn: formatKoreanResidentNumber(customer.ssn),
    gender: customer.gender ?? "",
    phone: formatKoreanMobilePhone(customer.phone),
    // birthDate는 UI 입력란을 쓰지 않고 기존 API 값만 유지한다(SSN 파생은 서버).
    birthDate: ymd(customer.birthDate),
    carrier: customer.carrier,
    height: customer.height,
    weight: customer.weight,
    address: parseAddressFromSave(customer.address),
    job: customer.job,
    driver:
      customer.isDriver === true ? "yes" : customer.isDriver === false ? "no" : "",
    carType: customer.carType,
    carNumber: customer.carNumber,
    carModel: customer.carModel,
    carYear: customer.carYear,
    renewalDate: ymd(customer.renewalDate),
    cars: customerRecordToCarFormItems(customer),
    businessInfo: customerBusinessInfoToForm(customer.businessInfo),
    fireInsuranceLocations: ensureFireInsuranceLocationFormItems(
      (customer.fireInsuranceLocations ?? []).map((item) =>
        customerFireInsuranceLocationRecordToFormItem({
          id: item.id,
          address: item.address,
          memo: item.memo,
          sortOrder: item.sortOrder ?? 0,
        }),
      ),
    ),
    specialDates: [],
    customFields: [],
    inflowSource: customer.inflowSource ?? "",
    referrerName: customer.referrerName ?? "",
    insuranceHistory: customer.notes.insuranceHistory,
    accountNumber: customer.notes.accountNumber,
    autoDebitDay: autoDebitDayToFormValue(customer.notes.autoDebitDay),
    treatmentHistoryNote: customer.notes.treatmentHistoryNote,
    medicationHistoryNote: customer.notes.medicationHistoryNote,
    isFavorite: customer.isFavorite,
    smsOptOut: customer.smsOptOut,
    contractStatus: customer.contractStatus,
  };
}

function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export type ValidateCustomerFormOptions = {
  mode?: "create" | "edit";
  /** Edit session original — preserves legacy unset fields that were never stored. */
  original?: CustomerFormState;
};

function isUnsetDriver(value: CustomerFormState["driver"]): boolean {
  return value !== "yes" && value !== "no";
}

function isUnsetGender(value: CustomerFormState["gender"]): boolean {
  return value !== "male" && value !== "female";
}

export function validateCustomerForm(
  form: CustomerFormState,
  options?: ValidateCustomerFormOptions,
): CustomerFormErrors {
  const errors: CustomerFormErrors = {};
  if (!form.name.trim()) {
    errors.name = "고객명을 입력해 주세요.";
  }
  const phoneDigits = form.phone.replace(/\D/g, "");
  if (phoneDigits && phoneDigits.length !== 10 && phoneDigits.length !== 11) {
    errors.phone = "연락처는 숫자 10~11자리로 입력해 주세요.";
  }
  const ssnDigits = form.ssn.replace(/\D/g, "");
  if (ssnDigits && ssnDigits.length !== 7 && ssnDigits.length !== 13) {
    errors.ssn =
      "주민등록번호는 생년월일과 성별번호 또는 전체 번호로 입력해 주세요.";
  }
  if (form.birthDate && !isValidYmd(form.birthDate)) {
    errors.birthDate = "생년월일을 YYYY-MM-DD 형식으로 입력해 주세요.";
  }
  if (isUnsetGender(form.gender)) {
    const legacyUnsetOnEdit =
      options?.mode === "edit" &&
      options.original &&
      isUnsetGender(options.original.gender) &&
      form.gender === options.original.gender;
    if (!legacyUnsetOnEdit) {
      errors.gender = "성별을 선택해 주세요.";
    }
  }
  if (isUnsetDriver(form.driver)) {
    const legacyUnsetOnEdit =
      options?.mode === "edit" &&
      options.original &&
      isUnsetDriver(options.original.driver) &&
      form.driver === options.original.driver;
    if (!legacyUnsetOnEdit) {
      errors.driver = "운전 여부를 선택해 주세요.";
    }
  }
  if (form.renewalDate && !isValidYmd(form.renewalDate)) {
    errors.renewalDate = "갱신 예정일을 YYYY-MM-DD 형식으로 입력해 주세요.";
  }
  if (form.carYear && !/^\d{4}$/.test(form.carYear.trim())) {
    errors.carYear = "연식은 4자리 연도로 입력해 주세요.";
  }
  return errors;
}

/** 기본 정보 수정 화면 — core customer PUT만 (child resource / business 제외). */
export function customerBasicFormToPayload(
  form: CustomerFormState,
  existing: CustomerRecord,
): Partial<SaveCustomerPayload> {
  return {
    name: form.name.trim(),
    ssn: stripResidentNumberFormatting(form.ssn),
    gender: form.gender || null,
    phone: stripPhoneFormatting(form.phone),
    birthDate: form.birthDate.trim() || ymd(existing.birthDate),
    carrier: normalizeCustomerCarrierForSave(form.carrier),
    height: form.height.trim(),
    weight: form.weight.trim(),
    address: formatAddressForSave(form.address),
    job: form.job.trim(),
    isDriver: form.driver === "yes" ? true : form.driver === "no" ? false : null,
    inflowSource: form.inflowSource.trim() || null,
    referrerName: resolveReferrerNameForSave(form.inflowSource, form.referrerName),
    notes: {
      items: existing.notes.items ?? [],
      insuranceHistory: form.insuranceHistory.trim(),
      accountNumber: form.accountNumber.trim(),
      autoDebitDay: autoDebitDayFromFormValue(form.autoDebitDay),
      treatmentHistoryNote: form.treatmentHistoryNote.trim(),
      medicationHistoryNote: form.medicationHistoryNote.trim(),
    },
    isFavorite: form.isFavorite,
    smsOptOut: form.smsOptOut,
    contractStatus: form.contractStatus,
  };
}

export function customerFormToPayload(
  form: CustomerFormState,
  existing?: CustomerRecord,
): SaveCustomerPayload {
  const primaryCar =
    form.cars.find((car) => car.isPrimary) ?? form.cars[0] ?? null;
  return {
    name: form.name.trim(),
    ssn: stripResidentNumberFormatting(form.ssn),
    gender: form.gender || null,
    phone: stripPhoneFormatting(form.phone),
    birthDate: form.birthDate.trim(),
    carrier: normalizeCustomerCarrierForSave(form.carrier),
    height: form.height.trim(),
    weight: form.weight.trim(),
    address: formatAddressForSave(form.address),
    job: form.job.trim(),
    isDriver: form.driver === "yes" ? true : form.driver === "no" ? false : null,
    carType: (primaryCar?.carType ?? form.carType).trim(),
    carNumber: (primaryCar?.carNumber ?? form.carNumber).trim(),
    carModel: (primaryCar?.carModel ?? form.carModel).trim(),
    carYear: (primaryCar?.carYear ?? form.carYear).trim(),
    renewalDate: (primaryCar?.renewalDate ?? form.renewalDate).trim(),
    inflowSource: form.inflowSource.trim() || null,
    referrerName: resolveReferrerNameForSave(form.inflowSource, form.referrerName),
    notes: {
      items: existing?.notes.items ?? [],
      insuranceHistory: form.insuranceHistory.trim(),
      accountNumber: form.accountNumber.trim(),
      autoDebitDay: autoDebitDayFromFormValue(form.autoDebitDay),
      treatmentHistoryNote: form.treatmentHistoryNote.trim(),
      medicationHistoryNote: form.medicationHistoryNote.trim(),
    },
    isFavorite: form.isFavorite,
    smsOptOut: form.smsOptOut,
    contractStatus: form.contractStatus,
    businessInfo: isCustomerBusinessInfoEmpty(form.businessInfo) ? null : form.businessInfo,
  };
}
