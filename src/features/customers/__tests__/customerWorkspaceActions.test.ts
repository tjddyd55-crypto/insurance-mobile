import {
  buildCustomerWorkspaceActions,
  CUSTOMER_WORKSPACE_ACTIONS_HIDDEN_ON_MOBILE,
  resolveCustomerWorkspaceActionHref,
} from "../customerWorkspaceActions";
import { CUSTOMER_WORKSPACE_NAVIGATION_VARIANT } from "../customerFormChoices";

const MOBILE_ACTION_IDS = [
  "files",
  "consultations",
  "gaData",
  "personalMessage",
  "claimHistory",
  "claims",
  "memos",
  "copy",
  "coverageSimulations",
  "todos",
] as const;

describe("customerWorkspaceActions", () => {
  it("Native 고객 상세에서는 map/applications/premiumPayments를 숨긴다", () => {
    const actions = buildCustomerWorkspaceActions("홍길동");
    expect(actions.map((action) => action.id)).toEqual([...MOBILE_ACTION_IDS]);
    expect(actions.some((action) => action.id === "applications")).toBe(false);
    expect(CUSTOMER_WORKSPACE_ACTIONS_HIDDEN_ON_MOBILE).toEqual([
      "map",
      "applications",
      "premiumPayments",
    ]);
  });

  it("청구 내역과 청구 요청은 같은 행(연속)으로 노출된다", () => {
    const actions = buildCustomerWorkspaceActions("홍길동");
    const ids = actions.map((action) => action.id);
    const historyIdx = ids.indexOf("claimHistory");
    const claimsIdx = ids.indexOf("claims");
    expect(historyIdx).toBeGreaterThanOrEqual(0);
    expect(claimsIdx).toBe(historyIdx + 1);
    expect(actions.find((a) => a.id === "claimHistory")?.label).toBe("청구 내역");
    expect(actions.find((a) => a.id === "claims")?.label).toBe("청구 요청");
    expect(actions.find((a) => a.id === "claimHistory")?.accessibilityLabel).toBe(
      "홍길동 고객 청구 내역",
    );
    expect(actions.find((a) => a.id === "claims")?.accessibilityLabel).toBe(
      "홍길동 고객 청구 요청",
    );
  });

  it("includeMobileHidden 옵션으로 전체 action을 복구할 수 있다", () => {
    const actions = buildCustomerWorkspaceActions("홍길동", { includeMobileHidden: true });
    expect(actions.map((action) => action.id)).toEqual([
      "map",
      "files",
      "consultations",
      "applications",
      "gaData",
      "personalMessage",
      "claimHistory",
      "claims",
      "memos",
      "copy",
      "premiumPayments",
      "coverageSimulations",
      "todos",
    ]);
  });

  it("업무 바로가기는 모두 navigation secondary semantic을 사용한다", () => {
    const actions = buildCustomerWorkspaceActions("홍길동");
    expect(CUSTOMER_WORKSPACE_NAVIGATION_VARIANT).toBe("secondary");
    expect(actions).toHaveLength(10);
  });

  it("고객 컨텍스트 route를 유지한다", () => {
    expect(resolveCustomerWorkspaceActionHref(12, "files")).toBe("/customers/12/files");
    expect(resolveCustomerWorkspaceActionHref(12, "coverageSimulations")).toBe(
      "/customers/12/coverage-simulations",
    );
    expect(resolveCustomerWorkspaceActionHref(12, "claimHistory")).toEqual({
      pathname: "/customers/[customerId]/claim-history",
      params: { customerId: "12" },
    });
    expect(resolveCustomerWorkspaceActionHref(12, "claims")).toEqual({
      pathname: "/customers/[customerId]/claim-requests",
      params: { customerId: "12" },
    });
    expect(resolveCustomerWorkspaceActionHref(12, "applications")).toEqual({
      pathname: "/customers/[customerId]/application-documents",
      params: { customerId: "12" },
    });
    expect(resolveCustomerWorkspaceActionHref(12, "copy")).toBeNull();
    expect(resolveCustomerWorkspaceActionHref(12, "map")).toEqual({
      pathname: "/customers/[customerId]/map",
      params: { customerId: "12" },
    });
  });
});