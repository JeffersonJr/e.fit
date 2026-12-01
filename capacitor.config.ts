export interface EfitCapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: 'http' | 'https';
    cleartext?: boolean;
  };
  plugins?: {
    StatusBar?: {
      style?: 'DARK' | 'LIGHT' | 'DEFAULT';
      backgroundColor?: string;
    };
  };
}

const config: EfitCapacitorConfig = {
  appId: 'com.evolves.efit',
  appName: 'e.fit',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#09090B',
    },
  },
};

export default config;
