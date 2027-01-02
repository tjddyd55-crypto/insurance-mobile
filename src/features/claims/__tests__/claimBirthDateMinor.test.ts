import { claimBirthDate, isMinorInsured, isSameClaimPerson } from "../claimBirthDate";

describe("isMinorInsured", () => {
  const ref = new Date("2026-01-02T00:00:00+09:00");

  test("KST 기준 19세 생일 전날까지 미성년", () => {
    expect(isMinorInsured({ birthDate: "2007-01-03" }, ref)).toBe(true);
    expect(isMinorInsured({ birthDate: "2007-01-02" }, ref)).toBe(false);
    expect(isMinorInsured({ birthDate: "2007-01-01" }, ref)).toBe(false);
  });

  test("주민번호 7번째 자리 세기로 생년을 계산한다", () => {
    expect(isMinorInsured({ ssn: "100101-3000000" }, ref)).toBe(true);
    expect(isMinorInsured({ ssn: "070102-3000000" }, ref)).toBe(false);
  });

  test("생년 정보가 없으면 false", () => {
    expect(isMinorInsured({ ssn: "880102" }, ref)).toBe(false);
    expect(isMinorInsured({}, ref)).toBe(false);
  });
});

test("isSameClaimPerson은 이름과 주민번호 숫자를 비교한다", () => {
  expect(isSameClaimPerson({ name: " 홍길동 ", ssn: "900101-1234567" }, { name: "홍길동", ssn: "9001011234567" })).toBe(true);
  expect(isSameClaimPerson({ name: "홍길동", ssn: "9001011234567" }, { name: "김철수", ssn: "9001011234567" })).toBe(false);
  expect(isSameClaimPerson({ name: "홍길동" }, { name: "홍길동" })).toBe(true);
  expect(isSameClaimPerson({ name: "홍길동", ssn: "1" }, { name: "홍길동" })).toBe(false);
  expect(claimBirthDate({ ssn: "1001013000000" })).toBe("2010-01-01");
});