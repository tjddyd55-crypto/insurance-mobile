import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type DeviceContactGroup = { id: string; name: string; contactIds: string[] };

const nativeModule = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ getGroups(): Promise<DeviceContactGroup[]> }>('OnefcContactGroups')
  : null;

export function readAndroidContactGroups(): Promise<DeviceContactGroup[]> | null {
  return nativeModule?.getGroups() ?? null;
}
