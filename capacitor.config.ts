import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.turfrush3d.game',
  appName: 'Turf Rush 3D',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#e8ecf2',
  },
};

export default config;
