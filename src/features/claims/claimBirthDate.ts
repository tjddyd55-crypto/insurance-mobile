export function claimBirthDate(row: { birthDate?: string | null; ssn?: string | null }): string | undefined {
  const explicit = row.birthDate?.trim().match(/^(\d{4})[-.]?(\d{2})[-.]?(\d{2})(?:T.*)?$/);
  if (explicit) return explicit.slice(1).join("-");
  const digits = row.ssn?.trim().replace(/[\s-]/g, "");
  if (!digits || !/^\d{7}(?:\d{6})?$/.test(digits)) return undefined;
  const century = "3478".includes(digits[6]) ? 2000 : "1256".includes(digits[6]) ? 1900 : 1800;
  const year = century + Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const day = Number(digits.slice(4, 6));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return date.toISOString().slice(0, 10);
}
