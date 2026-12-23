import { appendPickedFiles, createExpoFetchFormDataPart } from "../formDataUploadPart";

jest.mock("expo-file-system", () => ({
  File: class MockFile {
    exists = true;
    bytes = jest.fn().mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46]));

    constructor(mockUri: string) {
      if (mockUri.startsWith("missing://")) {
        this.bytes = jest.fn().mockRejectedValue(new Error("ENOENT"));
      }
    }
  },
}));

describe("formDataUploadPart", () => {
  test("builds expo/fetch compatible parts with original filename and type", async () => {
    const part = createExpoFetchFormDataPart("file:///cache/test.pdf", "한글.pdf", "application/pdf") as {
      name: string; type: string; bytes: () => Promise<Uint8Array>; uri?: string;
    };
    expect(part.uri).toBeUndefined();
    expect(part.name).toBe("한글.pdf");
    expect(part.type).toBe("application/pdf");
    expect(typeof part.bytes).toBe("function");
    await expect(part.bytes()).resolves.toEqual(expect.any(Uint8Array));
  });

  test("rejects unreadable files with a Korean message", async () => {
    const part = createExpoFetchFormDataPart("missing://doc", "test.pdf", "application/pdf");
    await expect(part.bytes()).rejects.toThrow(/읽지 못했습니다/);
  });

  test("appendPickedFiles delegates to byte-backed parts", () => {
    const form = new FormData();
    const append = jest.spyOn(form, "append");
    appendPickedFiles(form, "files", [{ uri: "file:///a.jpg", name: "a.jpg", type: "image/jpeg" }]);
    expect(append).toHaveBeenCalledWith("files", expect.objectContaining({
      name: "a.jpg",
      type: "image/jpeg",
      bytes: expect.any(Function),
    }));
    const part = append.mock.calls[0]?.[1] as { uri?: string };
    expect(part?.uri).toBeUndefined();
    append.mockRestore();
  });
});