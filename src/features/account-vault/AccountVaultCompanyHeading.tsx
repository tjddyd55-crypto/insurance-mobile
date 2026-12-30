import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { AppText, Inline } from '../../design-system';

export function AccountVaultCompanyHeading({
  name,
  logoUrl,
}: {
  name: string;
  logoUrl: string | null;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = Boolean(logoUrl) && !logoFailed;

  if (!showLogo) {
    return <AppText variant="heading">{name}</AppText>;
  }

  return (
    <Inline align="center" style={styles.row}>
      <View style={styles.logoBox}>
        <Image
          source={{ uri: logoUrl! }}
          resizeMode="contain"
          style={styles.logo}
          onError={() => setLogoFailed(true)}
          accessibilityLabel={`${name} 로고`}
        />
      </View>
      <AppText variant="heading" style={styles.name}>
        {name}
      </AppText>
    </Inline>
  );
}

const styles = StyleSheet.create({
  row: { gap: 5, minWidth: 0 },
  logoBox: {
    width: 26,
    height: 26,
    flexShrink: 0,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 26, height: 26 },
  name: { flexShrink: 1, minWidth: 0 },
});