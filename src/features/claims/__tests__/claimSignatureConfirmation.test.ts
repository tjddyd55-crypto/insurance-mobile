import { signatureBlockers, verifyUploadedSignatures, type SignatureStatus } from "../claimStrokeTargets";

const signer = {role:"contractor",label:"계약자",personName:"테스트",personKey:"contractor-key"};
const row: SignatureStatus = {requestId:1, documentRevision:"v1", documentsReady:true,
  requiredSigners:[{...signer,state:"signed"}]};
const uploads = [{person:{...signer,targets:[]},targets:[{requestId:1,revision:"v1",state:"missing"}]}];

test("서버가 같은 문서와 서명자를 확인한 경우에만 입력을 비울 수 있다", () => {
  expect(() => verifyUploadedSignatures([row],uploads)).not.toThrow();
  expect(() => verifyUploadedSignatures([],uploads)).toThrow();
  expect(() => verifyUploadedSignatures([{...row,documentRevision:"v2"}],uploads)).toThrow();
  expect(() => verifyUploadedSignatures([{...row,requiredSigners:[{...signer,personKey:"other",state:"signed"}]}],uploads)).toThrow();
});
test("보험사별 누락 서명과 문서 변경을 구분한다", () => {
  const companies = [{id:2,companyName:"테스트손보"}];
  expect(signatureBlockers([row],companies)).toBe("");
  expect(signatureBlockers([row,{...row,requestId:2,requiredSigners:[{...signer,state:"missing"}]}],companies)).toBe("테스트손보 · 계약자 서명 미완료");
  expect(signatureBlockers([{...row,requiredSigners:[{...signer,state:"stale"}]}],companies)).toBe("계약자 문서 변경으로 재서명 필요");
});
