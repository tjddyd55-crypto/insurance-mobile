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

function kstCalendar(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const read = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return { year: read("year"), month: read("month"), day: read("day") };
}

/** KST 기준 만 19세 미만(생일 당일부터 성인) 여부. 생년·주민번호 없으면 false */
export function isMinorInsured(
  person: { ssn?: string; birthDate?: string },
  referenceDate: Date = new Date(),
): boolean {
  const birth = claimBirthDate(person);
  if (!birth) return false;
  const [birthYear, birthMonth, birthDay] = birth.split("-").map(Number);
  const ref = kstCalendar(referenceDate);
  let age = ref.year - birthYear;
  if (ref.month < birthMonth || (ref.month === birthMonth && ref.day < birthDay)) age -= 1;
  return age < 19;
}

export function isSameClaimPerson(
  a: { name?: string; ssn?: string },
  b: { name?: string; ssn?: string },
): boolean {
  const nameA = a.name?.trim() ?? "";
  const nameB = b.name?.trim() ?? "";
  if (!nameA || !nameB || nameA !== nameB) return false;
  const ssnA = (a.ssn ?? "").replace(/\D/g, "");
  const ssnB = (b.ssn ?? "").replace(/\D/g, "");
  if (ssnA.length && ssnB.length) return ssnA === ssnB;
  if (ssnA.length || ssnB.length) return false;
  return true;
}
