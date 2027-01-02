import { apiRequest } from "../../api/client";

type Person = { customerId?: number | null; name: string; ssn: string; phone: string; birthDate?: string };
export type ClaimGuardian = {
  name: string;
  ssn: string;
  phone: string;
  relationToInsured?: string;
  customerId?: number | null;
};
export type CommonData = {
  insured: Person;
  contractor: Person;
  beneficiary: Person;
  contractorMode: "same" | "different";
  beneficiaryMode: "insured" | "contractor" | "custom";
  guardianMode?: "contractor" | "custom";
  guardianConfirmedAsContractor?: boolean;
  guardian?: ClaimGuardian | null;
  guardian2?: ClaimGuardian | null;
  claimData: Record<string, string>;
  paymentData: Record<string, string>;
};
export type Attachment = { id: string; fileName: string; contentType: string; rotation?: number; customerFileId?: number };
export type Request = { id: number; insuranceCompanyId: number; companyName: string | null; generated: boolean; pdfStale?: boolean; generatedDocumentMetadata?: { documents?: { kind?: string; type?: string; fileName?: string }[] } };
export type ClaimCase = {
  id: number;
  customerId: number | null;
  customerClaimRequestId?: number | null;
  entryType?: string;
  status?: string;
  editable?: boolean;
  commonData: CommonData;
  attachments: Attachment[];
  requests: Request[];
};
export type Company = { id: number; companyName: string; companyType: string; ready: boolean; reason: string };

export type ClaimEntry =
  | { kind: "legacy_reclaim"; requestId: number }
  | { kind: "new"; customerId: number }
  | { kind: "resume" | "reclaim"; caseId: number }
  | { kind: "customer_app"; customerId: number; requestId: number };

export async function openClaimEntry(token: string, entry: ClaimEntry) {
  if (entry.kind === "legacy_reclaim") {
    return apiRequest<{ case: ClaimCase }>(`/api/insurance-claim/requests/${entry.requestId}/reclaim-as-case`, { token, method: "POST" });
  }
  if (entry.kind === "resume" || entry.kind === "reclaim") {
    const path = `/api/insurance-claim/cases/${entry.caseId}`;
    return apiRequest<{ case: ClaimCase }>(entry.kind === "reclaim" ? `${path}/reclaim` : path, {
      token, method: entry.kind === "reclaim" ? "POST" : "GET",
    });
  }
  if (entry.kind === "new") {
    const { commonData } = await apiRequest<{ commonData: CommonData }>(
      `/api/insurance-claim/customers/${entry.customerId}/new-draft`, { token },
    );
    return { case: { id: 0, customerId: entry.customerId, commonData, attachments: [], requests: [] } };
  }
  if (entry.kind !== "customer_app") throw new Error("고객을 선택해 주세요.");
  return apiRequest<{ case: ClaimCase }>("/api/insurance-claim/cases", {
    token, method: "POST",
    body: JSON.stringify({
      customerId: entry.customerId, entryType: entry.kind, customerClaimRequestId: entry.requestId,
    }),
  });
}
