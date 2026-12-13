import { useRef } from "react";
import { WebView } from "react-native-webview";

import { View } from "react-native";
import { lightTheme, spacing } from "../../design-system";


const HTML = `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>html,body{margin:0;overflow:hidden;background:${lightTheme.colors.surfaceSubtle}}.hint[hidden]{display:none}.hint{position:absolute;inset:0;display:grid;place-items:center;color:${lightTheme.colors.textSecondary};pointer-events:none;font:${lightTheme.typography.body.fontSize}px sans-serif}canvas{width:100vw;height:100vh;touch-action:none;display:block}</style>
</head><body><div class="hint">이곳에 직접 서명해 주세요</div><canvas width="720" height="360" aria-label="서명 입력"></canvas>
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
  document.querySelector('.hint').hidden = true;
};
canvas.onpointerup = canvas.onpointercancel = e => { if (pointer === e.pointerId) { pointer = null; window.ReactNativeWebView.postMessage("idle"); window.exportSignature(); } };
window.clearSignature = () => { pointer = null; drawn = false; ctx.clearRect(0,0,canvas.width,canvas.height); };
window.exportSignature = () => window.ReactNativeWebView.postMessage(drawn ? canvas.toDataURL('image/png') : '');
</script></body></html>`;

export function ClaimSignaturePad({ busy, disabled = false, onChange, onDrawingChange }: {
  busy: boolean;
  disabled?: boolean;
  onChange: (base64: string) => void;
  onDrawingChange?: (drawing: boolean) => void;
}) {
  const web = useRef<WebView>(null);
  return (
    <View pointerEvents={busy || disabled ? "none" : "auto"} accessibilityState={{ disabled: busy || disabled }}>
      <WebView
        ref={web}
        source={{ html: HTML }}
        originWhitelist={["about:blank"]}
        onShouldStartLoadWithRequest={(request) => request.url === "about:blank"}
        domStorageEnabled={false}
        scrollEnabled={false}
        style={{ height: spacing.xxxl * 4, flex: 0, borderRadius: lightTheme.radius.md, overflow: "hidden" }}
        onMessage={({ nativeEvent }) => {
          if (nativeEvent.data === "drawing" || nativeEvent.data === "idle") {
            onDrawingChange?.(nativeEvent.data === "drawing");
            return;
          }
          if (busy || disabled) return;
          const png = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(nativeEvent.data)?.[1];
          if (png && png.length <= 1_400_000) onChange(png);
        }}
      />
    </View>
  );
}
