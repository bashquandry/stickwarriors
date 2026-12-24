import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bashquandry.stickwarriors',
  appName: 'Stick Warriors',
  webDir: 'dist',
  // The splash screen's paper, so there is no flash of white before the page draws
  backgroundColor: '#fdfaf1',
  plugins: {
    // Each platform's own project hides the system bars, because each needs more than this can do
    SystemBars: { initialViewportFitValueHint: 'cover', style: 'LIGHT' },
  },
};

export default config;
