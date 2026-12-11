import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalCloseButton } from './ModalCloseButton';
import {
  NEWS_DETAIL_ZOOM_MIN,
  calculateContainRenderedSize,
  calculatePanBounds,
  continuousNewsPinchScale,
  clampTranslation,
} from './newsDetailZoomMath';
import { useAppTheme, useBottomSafeInset, type AppTheme } from '../design-system';

type Props = {
  visible: boolean;
  imageUrl: string | null;
  onClose: () => void;
};

export function NewsDetailImageViewerModal({ visible, imageUrl, onClose }: Props) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const bottomSafeInset = useBottomSafeInset();
  const { width, height } = useWindowDimensions();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const scale = useSharedValue(NEWS_DETAIL_ZOOM_MIN);
  const savedScale = useSharedValue(NEWS_DETAIL_ZOOM_MIN);
  const gestureStartScale = useSharedValue(1);
  const pinchActive = useSharedValue(false);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const renderedWidth = useSharedValue(0);
  const renderedHeight = useSharedValue(0);
  const viewportWidth = useSharedValue(0);
  const viewportHeight = useSharedValue(0);

  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });

  const resetTransform = useCallback(() => {
    scale.set(NEWS_DETAIL_ZOOM_MIN);
    savedScale.set(NEWS_DETAIL_ZOOM_MIN);
    gestureStartScale.set(1);
    pinchActive.set(false);
    translateX.set(0);
    translateY.set(0);
    savedTranslateX.set(0);
    savedTranslateY.set(0);
  }, [gestureStartScale, pinchActive, savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY]);

  const uri = String(imageUrl ?? '').trim();
  const imageLayoutWidth = width;
  const imageLayoutHeight = height * 0.72;

  useEffect(() => {
    if (!visible) {
      resetTransform();
      setNaturalSize({ width: 0, height: 0 });
    }
  }, [resetTransform, visible]);

  useEffect(() => {
    resetTransform();
    setNaturalSize({ width: 0, height: 0 });
    if (!uri) {
      return;
    }
    void Image.getSize(
      uri,
      (imageWidth, imageHeight) => {
        setNaturalSize({ width: imageWidth, height: imageHeight });
      },
      () => {
        setNaturalSize({ width: 0, height: 0 });
      },
    );
  }, [resetTransform, uri]);

  useEffect(() => {
    const rendered = calculateContainRenderedSize(
      imageLayoutWidth,
      imageLayoutHeight,
      naturalSize.width,
      naturalSize.height,
    );
    renderedWidth.set(rendered.width);
    renderedHeight.set(rendered.height);
    viewportWidth.set(imageLayoutWidth);
    viewportHeight.set(imageLayoutHeight);
  }, [imageLayoutWidth, imageLayoutHeight, naturalSize.width, naturalSize.height, renderedHeight, renderedWidth, viewportHeight, viewportWidth]);

  const applyClampedTranslation = (nextX: number, nextY: number, commit: boolean) => {
    'worklet';
    const hasValidGeometry =
      Number.isFinite(renderedWidth.value) &&
      Number.isFinite(renderedHeight.value) &&
      Number.isFinite(viewportWidth.value) &&
      Number.isFinite(viewportHeight.value) &&
      renderedWidth.value > 0 &&
      renderedHeight.value > 0 &&
      viewportWidth.value > 0 &&
      viewportHeight.value > 0;

    if (scale.value <= NEWS_DETAIL_ZOOM_MIN || !hasValidGeometry) {
      translateX.set(0);
      translateY.set(0);
      savedTranslateX.set(0);
      savedTranslateY.set(0);
      return;
    }

    const bounds = calculatePanBounds(
      renderedWidth.value,
      renderedHeight.value,
      scale.value,
      viewportWidth.value,
      viewportHeight.value,
    );
    const clamped = clampTranslation(nextX, nextY, bounds);
    translateX.set(clamped.x);
    translateY.set(clamped.y);
    if (commit) {
      savedTranslateX.set(clamped.x);
      savedTranslateY.set(clamped.y);
    }
  };

  const pinchGesture = Gesture.Pinch()
    .onStart((event) => {
      'worklet';
      pinchActive.set(true);
      savedScale.set(scale.value);
      gestureStartScale.set(event.scale > 0 ? event.scale : 1);
    })
    .onUpdate((event) => {
      'worklet';
      if (event.numberOfPointers < 2) return;
      scale.set(continuousNewsPinchScale(savedScale.value, gestureStartScale.value, event.scale));
      applyClampedTranslation(translateX.value, translateY.value, true);
    })
    .onFinalize(() => {
      'worklet';
      savedScale.set(scale.value);
      pinchActive.set(false);
      // Do not animate/snap to a discrete zoom value or recompute focal geometry on release.
    });

  const panGesture = Gesture.Pan()
    .maxPointers(1)
    .onUpdate((event) => {
      'worklet';
      if (pinchActive.value || scale.value <= NEWS_DETAIL_ZOOM_MIN) {
        return;
      }
      applyClampedTranslation(
        savedTranslateX.value + event.translationX,
        savedTranslateY.value + event.translationY,
        false,
      );
    })
    .onEnd(() => {
      'worklet';
      if (!pinchActive.value) applyClampedTranslation(translateX.value, translateY.value, true);
    });

  const composedGesture = Gesture.Simultaneous(pinchGesture, panGesture);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <Modal
      visible={visible && Boolean(uri)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <GestureHandlerRootView style={styles.gestureRoot}>
        <View style={[styles.backdrop, { paddingTop: insets.top, paddingBottom: bottomSafeInset }]}>
          <View style={styles.header}>
            <ModalCloseButton onPress={onClose} />
          </View>
          <GestureDetector gesture={composedGesture}>
            <Animated.View style={styles.stage}>
              {uri ? (
                <Animated.Image
                  source={{ uri }}
                  resizeMode="contain"
                  accessibilityLabel="확대된 소식지 이미지"
                  style={[
                    styles.image,
                    { width: imageLayoutWidth, height: imageLayoutHeight },
                    imageStyle,
                  ]}
                />
              ) : null}
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function makeStyles(theme: AppTheme) {
  return StyleSheet.create({
    gestureRoot: {
      flex: 1,
    },
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.92)',
    },
    header: {
      alignItems: 'flex-end',
      paddingHorizontal: theme.spacing.lg,
      paddingBottom: theme.spacing.sm,
    },
    stage: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    image: {
      backgroundColor: theme.colors.surfaceSubtle,
    },
  });
}
