import * as Clipboard from 'expo-clipboard';

const listeners = new Set<(message: string) => void>();

export function subscribeCopyFeedback(listener: (message: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function setStringAsync(value: string) {
  try {
    const copied = await Clipboard.setStringAsync(value);
    if (!copied) throw new Error('복사하지 못했습니다.');
    listeners.forEach((listener) => listener('복사하였습니다.'));
    return copied;
  } catch (error) {
    listeners.forEach((listener) => listener('복사하지 못했습니다.'));
    throw error;
  }
}
