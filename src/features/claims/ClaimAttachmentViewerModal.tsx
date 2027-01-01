import { File, Paths } from "expo-file-system";
import Pdf from "react-native-pdf";
import { useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";

import { AppText, Button, Inline, Stack, spacing, useBottomSafeInset } from "../../design-system";
import { KeyboardAwareModal } from "../../design-system/components/KeyboardAwareModal";

import type { Attachment } from "./claimCaseApi";
import {
  CLAIM_ATTACHMENT_PDF_FIT,
  CLAIM_ATTACHMENT_ZOOM_MAX,
  CLAIM_ATTACHMENT_ZOOM_MIN,
  claimAttachmentQuarterTurn,
  claimAttachmentRotatedFrame,
  stepClaimAttachmentZoom,
} from "./claimAttachmentViewerZoom";

export type ClaimAttachmentViewerActions = {
  canRotate: boolean;
  canMoveUp: boolean;
  onRotate: () => void;
  onMoveUp: () => void;
};

type Props = {
  visible: boolean;
  file: Attachment;
  url: string;
  token: string;
  busy?: boolean;
  actions: ClaimAttachmentViewerActions;
  onClose: () => void;
};

export function ClaimAttachmentViewerModal({
  visible,
  file,
  url,
  token,
  busy = false,
  actions,
  onClose,
}: Props) {
  const bottomInset = useBottomSafeInset();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [pdfScale, setPdfScale] = useState(CLAIM_ATTACHMENT_PDF_FIT);
  const [imageScale, setImageScale] = useState(CLAIM_ATTACHMENT_PDF_FIT);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const isPdf = file.contentType === "application/pdf";
  const rotation = file.rotation ?? 0;
  const quarter = claimAttachmentQuarterTurn(rotation);

  useEffect(() => {
    if (!visible) {
      setLocalUri(null);
      setLoadError(false);
      setPdfScale(CLAIM_ATTACHMENT_PDF_FIT);
      setImageScale(CLAIM_ATTACHMENT_PDF_FIT);
      return;
    }
    setPdfScale(CLAIM_ATTACHMENT_PDF_FIT);
    setImageScale(CLAIM_ATTACHMENT_PDF_FIT);
    const controller = new AbortController();
    let local: File | undefined;
    const timer = setTimeout(() => controller.abort(), 30000);
    let disposed = false;

    async function load() {
      setLoadError(false);
      setLocalUri(null);
      try {
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("attachment");
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (disposed || !bytes.length) throw new Error("attachment");
        const ext =
          file.fileName.match(/\.([a-z0-9]{1,5})$/i)?.[1] ??
          (isPdf ? "pdf" : "jpg");
        local = new File(
          Paths.cache,
          `claim-attach-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`,
        );
        local.create();
        local.write(bytes);
        if (!disposed) setLocalUri(local.uri);
      } catch {
        if (!disposed) setLoadError(true);
      } finally {
        clearTimeout(timer);
      }
    }

    void load();
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller.abort();
      if (local?.exists) local.delete();
    };
  }, [visible, url, token, file.fileName, isPdf, loadAttempt]);

  const close = () => {
    if (busy) return;
    onClose();
  };

  const zoomIn = () => {
    if (isPdf) setPdfScale((current) => stepClaimAttachmentZoom(current, "in"));
    else setImageScale((current) => stepClaimAttachmentZoom(current, "in"));
  };
  const zoomOut = () => {
    if (isPdf) setPdfScale((current) => stepClaimAttachmentZoom(current, "out"));
    else setImageScale((current) => stepClaimAttachmentZoom(current, "out"));
  };
  const activeScale = isPdf ? pdfScale : imageScale;
  const canZoomOut = activeScale > CLAIM_ATTACHMENT_ZOOM_MIN + 0.01;
  const canZoomIn = activeScale < CLAIM_ATTACHMENT_ZOOM_MAX - 0.01;
  const imageZoomed = !isPdf && imageScale > CLAIM_ATTACHMENT_PDF_FIT + 0.01;

  const frameWidth =
    viewport.width ||
    Math.max(0, Math.min(windowWidth - spacing.lg * 2, windowWidth));
  const frameHeight = viewport.height || Math.max(280, windowHeight * 0.45);
  const rotated = claimAttachmentRotatedFrame(frameWidth, frameHeight, rotation);

  const footer = (
    <Stack gap="xs" style={{ paddingBottom: bottomInset }}>
      <Inline gap="sm" wrap justify="center">
        <Button
          label="축소"
          size="sm"
          variant="secondary"
          disabled={busy || !localUri || !canZoomOut}
          accessibilityLabel="축소"
          onPress={zoomOut}
        />
        <Button
          label="확대"
          size="sm"
          variant="secondary"
          disabled={busy || !localUri || !canZoomIn}
          accessibilityLabel="확대"
          onPress={zoomIn}
        />
        <Button
          label="회전"
          size="sm"
          variant="secondary"
          disabled={busy || !actions.canRotate || !localUri}
          onPress={actions.onRotate}
        />
        <Button
          label="위로"
          size="sm"
          variant="secondary"
          disabled={busy || !actions.canMoveUp}
          onPress={actions.onMoveUp}
        />
        <Button label="닫기" size="sm" variant="secondary" disabled={busy} onPress={close} />
      </Inline>
    </Stack>
  );

  return (
    <KeyboardAwareModal visible={visible} onRequestClose={close} footer={footer}>
      <Stack gap="sm" style={styles.body}>
        <AppText variant="heading" numberOfLines={2}>
          {file.fileName}
        </AppText>
        {!localUri && !loadError ? (
          <AppText>첨부 파일을 불러오는 중…</AppText>
        ) : null}
        {loadError ? (
          <Button
            label="다시 불러오기"
            variant="secondary"
            disabled={busy}
            onPress={() => setLoadAttempt((n) => n + 1)}
          />
        ) : null}
        <View
          style={styles.viewport}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            if (width > 0 && height > 0) setViewport({ width, height });
          }}
        >
          {localUri && isPdf ? (
            <View
              style={[
                styles.rotator,
                {
                  width: rotated.width,
                  height: rotated.height,
                  transform: [{ rotate: `${rotation}deg` }],
                },
              ]}
            >
              <Pdf
                key={localUri}
                source={{ uri: localUri }}
                style={styles.pdf}
                trustAllCerts={false}
                scale={pdfScale}
                minScale={CLAIM_ATTACHMENT_ZOOM_MIN}
                maxScale={CLAIM_ATTACHMENT_ZOOM_MAX}
                fitPolicy={2}
                enableDoubleTapZoom={false}
              />
            </View>
          ) : null}
          {localUri && !isPdf ? (
            <ScrollView
              testID="claim-attach-image-scroll-y"
              style={styles.imageScroll}
              contentContainerStyle={[
                styles.imageScrollContent,
                { minHeight: frameHeight },
                !imageZoomed && styles.imageScrollCentered,
              ]}
              showsVerticalScrollIndicator
              nestedScrollEnabled
            >
              <ScrollView
                testID="claim-attach-image-scroll-x"
                horizontal
                style={{ width: frameWidth }}
                contentContainerStyle={[
                  styles.imageScrollContent,
                  { minWidth: frameWidth },
                  !imageZoomed && styles.imageScrollCentered,
                ]}
                showsHorizontalScrollIndicator
                nestedScrollEnabled
              >
                <View
                  style={{
                    width: frameWidth * imageScale,
                    height: frameHeight * imageScale,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Image
                    source={{ uri: localUri }}
                    resizeMode="contain"
                    style={{
                      width: quarter ? frameHeight * imageScale : frameWidth * imageScale,
                      height: quarter ? frameWidth * imageScale : frameHeight * imageScale,
                      transform: [{ rotate: `${rotation}deg` }],
                    }}
                  />
                </View>
              </ScrollView>
            </ScrollView>
          ) : null}
        </View>
        {localUri ? (
          <AppText variant="caption" color="textSecondary" style={styles.zoomHint}>
            확대 {Math.round(activeScale * 100)}% · {isPdf ? "핀치 또는 확대·축소 버튼" : "확대·축소 버튼으로 조절"}
          </AppText>
        ) : null}
      </Stack>
    </KeyboardAwareModal>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: 280,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  viewport: {
    flex: 1,
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  rotator: {
    alignItems: "center",
    justifyContent: "center",
  },
  pdf: { flex: 1, width: "100%", height: "100%" },
  imageScroll: { flex: 1, width: "100%" },
  imageScrollContent: { flexGrow: 1 },
  imageScrollCentered: { alignItems: "center", justifyContent: "center" },
  zoomHint: { textAlign: "center" },
});