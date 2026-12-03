import { formatPhone as formatInsuranceContactPhone } from './formatInsuranceContactPhone';
import type { CompanyDirectoryEntry, InsuranceCategory } from './types';
import { decodeGeneralRequest } from './generalRequestFields';

export { formatInsuranceContactPhone as formatPhone };

export function normalizeCompanyDirectoryEntry(value: unknown): CompanyDirectoryEntry | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const name = String(row.name ?? '').trim();
  if (!Number.isFinite(id) || !name) return null;
  const rawGeneral = row.general && typeof row.general === 'object' && !Array.isArray(row.general) ? row.general as Record<string, unknown> : null;
  return {
    ...(rawGeneral ? { general: { description: String(rawGeneral.description ?? ''), phone: String(rawGeneral.phone ?? ''), fax: String(rawGeneral.fax ?? ''), email: String(rawGeneral.email ?? '') } } : {}),
    id, name, companyCode: String(row.companyCode ?? row.company_code ?? ''), category: String(row.category ?? ''),
    customerCenter: String(row.customerCenter ?? row.customer_center ?? '').trim(),
    systemPhone: String(row.systemPhone ?? row.system_phone ?? '').trim(),
    incallNumber: String(row.incallNumber ?? row.incall_number ?? '').trim(),
    visitInfo: String(row.visitInfo ?? row.visit_info ?? '').trim(),
    contacts: Array.isArray(row.contacts) ? row.contacts.map((item) => {
      const contact = item as Record<string, unknown>;
      return { id: Number(contact.id) || 0, name: String(contact.name ?? '').trim(), position: String(contact.position ?? '').trim(), phone: String(contact.phone ?? '').trim() };
    }) : [],
  };
}

export function normalizePhone(value: string): string {
  return value.replace(/[^0-9+]/g, '');
}

export function buildTelHref(phone: string): string | null {
  const callable = normalizePhone(phone);
  return callable ? `tel:${callable}` : null;
}

export function categoryOf(entry: CompanyDirectoryEntry): InsuranceCategory {
  const raw = entry.category.toUpperCase();
  if (raw === 'NON_LIFE' || raw.includes('손해')) return 'NON_LIFE';
  if (raw === 'GENERAL' || raw.includes('일반')) return 'GENERAL';
  return 'LIFE';
}

export function companyMatches(entry: CompanyDirectoryEntry, query: string): boolean {
  const keyword = query.trim().toLowerCase().replace(/\s/g, '');
  if (!keyword) return true;
  const generalValues = categoryOf(entry) === 'GENERAL' && entry.general ? Object.values(decodeGeneralRequest(entry.general)) : [];
  return [entry.name, entry.customerCenter, entry.systemPhone, entry.incallNumber, ...generalValues, ...entry.contacts.flatMap((contact) => [contact.name, contact.position, contact.phone])]
    .some((value) => value.toLowerCase().replace(/\s/g, '').includes(keyword));
}
