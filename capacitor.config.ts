import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.snackmovil.app',
  appName: 'Snack Movil',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#F6F3EE',
  },
  backgroundColor: '#F6F3EE',
};

export default config;