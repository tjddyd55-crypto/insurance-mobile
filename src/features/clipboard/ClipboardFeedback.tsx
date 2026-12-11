import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Card } from '../../design-system';
import { subscribeCopyFeedback } from './copyFeedback';

export function ClipboardFeedback() {
  const [message, setMessage] = useState('');
  const { bottom } = useSafeAreaInsets();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeCopyFeedback((next) => {
      clearTimeout(timer);
      setMessage(next);
      timer = setTimeout(() => setMessage(''), 1500);
    });
    return () => { unsubscribe(); clearTimeout(timer); };
  }, []);
  return message ? (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={[styles.toast, { bottom: bottom + 20 }]}>
      <Card variant="filled"><AppText>{message}</AppText></Card>
    </View>
  ) : null;
}

const styles = StyleSheet.create({ toast: { position: 'absolute', alignItems: 'center', left: 16, right: 16, zIndex: 100 } });
