import { File } from "expo-file-system";

export type PickedLocalFile = { uri: string; name: string; type: string };

function readFileBytes(file: File, name: string): Promise<Uint8Array> {
  return file.bytes().catch(() => {
    throw new Error(
      `선택한 파일을 읽지 못했습니다. (${name}) PDF는 다른 앱에서 '파일로 저장'한 뒤 다시 선택하거나, 촬영·선택한 사진을 갤러리에 저장한 뒤 시도해 주세요.`,
    );
  });
}

/**
 * Expo SDK 57+ fetch는 FormData를 직렬화할 때 `{ uri, name, type }` RN 파트를 지원하지 않습니다.
 * `bytes()`를 제공하는 파트로 변환해 multipart 업로드가 동작하도록 합니다.
 */
export function createExpoFetchFormDataPart(uri: string, name: string, type: string) {
  let file: File;
  try {
    file = new File(uri);
  } catch {
    throw new Error(
      `파일 경로를 읽을 수 없습니다. (${name}) 다른 파일을 선택하거나, 갤러리에 저장된 사진을 사용해 주세요.`,
    );
  }
  const mime = type || "application/octet-stream";
  return {
    name,
    type: mime,
    bytes: () => readFileBytes(file, name),
    arrayBuffer: () => readFileBytes(file, name).then((data) => data.buffer as ArrayBuffer),
  };
}

export function appendPickedFiles(form: FormData, field: string, files: PickedLocalFile[]) {
  for (const { uri, name, type } of files) {
    form.append(field, createExpoFetchFormDataPart(uri, name, type) as unknown as Blob);
  }
}