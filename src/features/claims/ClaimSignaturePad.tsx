import { useRef, useState } from "react";
import { WebView } from "react-native-webview";

import { View } from "react-native";

import { AppText, Button, Stack } from "../../design-system";

const HTML = `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>html,body{margin:0;overflow:hidden;background:#fff}canvas{width:100vw;height:100vh;touch-action:none;display:block}</style>
</head><body><canvas width="720" height="360" aria-label="서명 입력"></canvas>
<script>
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
ctx.lineWidth = 5;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
ctx.strokeStyle = '#172421';
let pointer = null;
let drawn = false;
const point = e => {
  const box = canvas.getBoundingClientRect();
  return [(e.clientX-box.left)*canvas.width/box.width,(e.clientY-box.top)*canvas.height/box.height];
};
canvas.onpointerdown = e => {
  if (pointer !== null) return;
  pointer = e.pointerId;
  canvas.setPointerCapture(pointer);
  window.ReactNativeWebView.postMessage("drawing");
  ctx.beginPath();
  ctx.moveTo(...point(e));
};
canvas.onpointermove = e => {
  if (e.pointerId !== pointer) return;
  ctx.lineTo(...point(e));
  ctx.stroke();
  drawn = true;
};
canvas.onpointerup = canvas.onpointercancel = e => { if (pointer === e.pointerId) { pointer = null; window.ReactNativeWebView.postMessage("idle"); } };
window.clearSignature = () => { pointer = null; drawn = false; ctx.clearRect(0,0,canvas.width,canvas.height); };
window.exportSignature = () => window.ReactNativeWebView.postMessage(drawn ? canvas.toDataURL('image/png') : '');
</script></body></html>`;

export function ClaimSignaturePad({ label, busy, disabled = false, consented = false, onSave, onDrawingChange }: {
  label: string;
  busy: boolean;
  onSave: (base64: string) => void;
  disabled?: boolean;
  consented?: boolean;
  onDrawingChange?: (drawing: boolean) => void;
}) {
  const web = useRef<WebView>(null);
  const [empty, setEmpty] = useState(false);
  return (
    <Stack gap="md">
      <AppText variant="heading">{label} 대면 서명</AppText>
      <AppText>아래 영역에 손가락 또는 터치펜으로 서명해 주세요.</AppText>
      <View pointerEvents={busy || disabled ? "none" : "auto"} accessibilityState={{ disabled: busy || disabled }}>
      <WebView
        ref={web}
        source={{ html: HTML }}
        originWhitelist={["about:blank"]}
        onShouldStartLoadWithRequest={(request) => request.url === "about:blank"}
        domStorageEnabled={false}
        scrollEnabled={false}
        style={{ height: 190, flex: 0, borderColor: "#56746a", borderWidth: 1 }}
        onMessage={({ nativeEvent }) => {
          if (nativeEvent.data === "drawing" || nativeEvent.data === "idle") {
            onDrawingChange?.(nativeEvent.data === "drawing");
            return;
          }
          if (busy || disabled || !consented) return;
          const png = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(nativeEvent.data)?.[1];
          if (png && png.length <= 1_400_000) onSave(png);
          else setEmpty(true);
        }}
      />
      </View>
      {empty ? <AppText color="textSecondary">서명을 입력해 주세요.</AppText> : null}
      <Button label="재작성" variant="secondary" disabled={busy || disabled} onPress={() => {
        web.current?.injectJavaScript("window.clearSignature(); true;");
        setEmpty(false);
      }} />
      <Button label="서명 완료" loading={busy} disabled={disabled || !consented} onPress={() => web.current?.injectJavaScript("window.exportSignature(); true;")} />
    </Stack>
  );
}
