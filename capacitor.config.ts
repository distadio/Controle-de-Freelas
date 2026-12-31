
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.pulodogatoead.controlefreelas',
  appName: 'Controle & Freela',
  webDir: 'dist', // gerada por `npm run build:nativo`
  server: {
    androidScheme: 'https'
  },
  android: {
    // Android 15+ desenha o app atrás das barras do sistema: isto mantém o app entre elas
    adjustMarginsForEdgeToEdge: 'auto',
  },
  ios: {
    backgroundColor: '#0d0d0d', // sem clarão branco entre a abertura do sistema e a do app
    // O login do iPhone é próprio (ios/App/App/LoginNativoPlugin.swift): o @capgo/capacitor-social-login
    // traria junto o SDK do Facebook, que declara rastreamento na App Store. Plugin novo entra nesta lista.
    includePlugins: ['@capacitor/filesystem', '@capacitor/local-notifications', '@capacitor/share'],
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#FFBF05',
    },
    // Login nativo: só o Google entra no pacote (sem o componente do Facebook, que traria permissões de anúncio)
    SocialLogin: {
      providers: { google: true, facebook: false, apple: true, twitter: false },
    },
  }
};

export default config;
