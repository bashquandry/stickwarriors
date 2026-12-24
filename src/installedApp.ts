import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/** True in the iPhone and Android apps, false on any web page. */
export const isInstalledApp = Capacitor.isNativePlatform();

/** Runs `onBack` for Android's back button or gesture, which would otherwise leave the game. */
export function onAndroidBack(onBack: () => void): void {
  if (Capacitor.getPlatform() === 'android') {
    void App.addListener('backButton', onBack);
  }
}
