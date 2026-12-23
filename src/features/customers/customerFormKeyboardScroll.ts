import type { NativeSyntheticEvent, TextInputFocusEventData } from 'react-native';

/** 고객 폼 입력 포커스 시 키보드·레이아웃이 잡힌 뒤 포커스 입력을 스크롤 영역 안으로 옮긴다. */
export function mergeRevealOnInputFocus(
  scheduleReveal: () => void,
  userOnFocus?: (event: NativeSyntheticEvent<TextInputFocusEventData>) => void,
) {
  return (event: NativeSyntheticEvent<TextInputFocusEventData>) => {
    userOnFocus?.(event);
    scheduleReveal();
  };
}