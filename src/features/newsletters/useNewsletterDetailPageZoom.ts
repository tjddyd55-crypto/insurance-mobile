import { useEffect } from 'react';
import type { ScrollView } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';

import {
  NEWS_DETAIL_ZOOM_MIN,
  continuousNewsPinchScale,
} from '../../components/newsDetailZoomMath';

type Options = {
  availableWidth: number;
  contentLeft: number;
  contentTop: number;
  resetKey: string | null;
  scrollGesture: ReturnType<typeof Gesture.Native>;
};

export function useNewsletterDetailPageZoom({
  availableWidth,
  contentLeft,
  contentTop,
  resetKey,
  scrollGesture,
}: Options) {
  const scrollRef = useAnimatedRef<ScrollView>();
  const scale = useSharedValue(NEWS_DETAIL_ZOOM_MIN);
  const startScale = useSharedValue(NEWS_DETAIL_ZOOM_MIN);
  const gestureStartScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const startTranslateX = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const focalContentX = useSharedValue(0);
  const focalContentY = useSharedValue(0);

  useEffect(() => {
    scale.set(NEWS_DETAIL_ZOOM_MIN);
    startScale.set(NEWS_DETAIL_ZOOM_MIN);
    translateX.set(0);
  }, [resetKey, scale, startScale, translateX]);

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  const pinchGesture = Gesture.Pinch()
    .simultaneousWithExternalGesture(scrollGesture)
    .onStart((event) => {
      'worklet';
      startScale.set(scale.value);
      gestureStartScale.set(event.scale > 0 ? event.scale : 1);
      const localFocalX = event.focalX - contentLeft;
      focalContentX.set((localFocalX - translateX.value) / scale.value);
      focalContentY.set((scrollY.value + event.focalY - contentTop) / scale.value);
    })
    .onUpdate((event) => {
      'worklet';
      if (event.numberOfPointers < 2 || !Number.isFinite(event.focalX) || !Number.isFinite(event.focalY)) return;
      const nextScale = continuousNewsPinchScale(startScale.value, gestureStartScale.value, event.scale);
      const localFocalX = event.focalX - contentLeft;
      const unclampedTranslateX = localFocalX - focalContentX.value * nextScale;
      const minTranslateX = availableWidth - availableWidth * nextScale;
      const nextTranslateX = Math.min(0, Math.max(minTranslateX, unclampedTranslateX));
      const nextScrollY =
        contentTop + focalContentY.value * nextScale - event.focalY;

      scale.set(nextScale);
      translateX.set(nextTranslateX);
      scrollTo(scrollRef, 0, Math.max(0, nextScrollY), false);
    })
    .onFinalize(() => {
      'worklet';
      // A release event may contain the remaining finger's focal point. Never apply it.
      // Preserve the last rendered fractional scale and scroll/translation.
      startScale.set(scale.value);
    });

  const horizontalPanGesture = Gesture.Pan()
    .maxPointers(1)
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .simultaneousWithExternalGesture(scrollGesture)
    .onStart(() => {
      'worklet';
      startTranslateX.set(translateX.value);
    })
    .onUpdate((event) => {
      'worklet';
      if (scale.value <= NEWS_DETAIL_ZOOM_MIN) {
        translateX.set(0);
        return;
      }

      const minTranslateX = availableWidth - availableWidth * scale.value;
      translateX.set(Math.min(
        0,
        Math.max(minTranslateX, startTranslateX.value + event.translationX),
      ));
    });

  const pageGesture = Gesture.Race(pinchGesture, horizontalPanGesture);

  return {
    pageGesture,
    scale,
    scrollHandler,
    scrollRef,
    translateX,
  };
}
