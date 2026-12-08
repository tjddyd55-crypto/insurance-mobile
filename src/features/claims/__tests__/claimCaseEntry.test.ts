import { apiRequest } from "../../../api/client";
import { openClaimEntry } from "../ClaimCaseEditor";

jest.mock("../../../api/client", () => ({ apiRequest: jest.fn() }));

const request = jest.mocked(apiRequest);

beforeEach(() => request.mockClear());

test("creates a new draft through the common claim API", async () => {
  await openClaimEntry("fixture", { kind: "new", customerId: 12 });
  expect(request).toHaveBeenCalledWith("/api/insurance-claim/cases", {
    token: "fixture", method: "POST",
    body: JSON.stringify({ customerId: 12, entryType: "new" }),
  });
});

test("imports a customer app request by its original ID", async () => {
  await openClaimEntry("fixture", { kind: "customer_app", customerId: 12, requestId: 34 });
  expect(request).toHaveBeenCalledWith("/api/insurance-claim/cases", {
    token: "fixture", method: "POST",
    body: JSON.stringify({ customerId: 12, entryType: "customer_app", customerClaimRequestId: 34 }),
  });
});

test("resumes an existing draft without creating a duplicate", async () => {
  await openClaimEntry("fixture", { kind: "resume", caseId: 34 });
  expect(request).toHaveBeenCalledWith("/api/insurance-claim/cases/34", { token: "fixture", method: "GET" });
});

test("reclaims via the endpoint that preserves the original case", async () => {
  await openClaimEntry("fixture", { kind: "reclaim", caseId: 34 });
  expect(request).toHaveBeenCalledWith("/api/insurance-claim/cases/34/reclaim", { token: "fixture", method: "POST" });
});
