import { useState } from 'react';
import { Image, Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Button, AppText } from '../../design-system';
import { themes, type Theme } from './mobileCard';

// Captured from WEB AdvisorProfileHero + buildHeroPreviewProps (452c6ffa).
const samples = {
  classic: require('./classic.png'),
  brand: require('./brand.png'),
  premium: require('./premium.png'),
};
export function ThemePicker({
  value,
  select,
  busy,
}: {
  value: Theme;
  select: (theme: Theme) => void;
  busy: boolean;
}) {
  return (
    <>
      <AppText variant="heading">명함 디자인</AppText>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {themes.map((theme, i) => (
          <Button
            key={theme}
            style={{ flex: 1 }}
            variant={theme === value ? 'primary' : 'secondary'}
            label={i + 1 + '안'}
            onPress={() => select(theme)}
            disabled={busy}
          />
        ))}
      </View>
      <Image
        source={samples[value]}
        accessibilityLabel={themes.indexOf(value) + 1 + '안 디자인 예시'}
        resizeMode="contain"
        style={{ width: '100%', height: 245 }}
      />
    </>
  );
}

export function PublicCard({ url, share }: { url: string; share: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <View style={{ padding: 16 }}>
        <AppText>공개 명함을 불러오지 못했습니다.</AppText>
        <Button label="다시 시도" onPress={() => setFailed(false)} />
      </View>
    );
  return (
    <WebView
      source={{ uri: url }}
      style={{ flex: 1 }}
      cacheEnabled={false}
      setSupportMultipleWindows={false}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url: next }) => {
        if (next === url || next.startsWith(url + '#') || next === 'about:blank') return true;
        if (/^(https:\/\/|tel:|sms:|mailto:|kakaotalk:)/i.test(next))
          void Linking.openURL(next).catch(() => setFailed(true));
        return false;
      }}
      onError={() => setFailed(true)}
      onHttpError={(e) => {
        if (e.nativeEvent.url === url) setFailed(true);
      }}
      injectedJavaScript={`if(!navigator.share){navigator.share=async()=>window.ReactNativeWebView.postMessage('share');}true;`}
      onMessage={(e) => {
        if (e.nativeEvent.data === 'share' && e.nativeEvent.url === url) share();
      }}
    />
  );
}
