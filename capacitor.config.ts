
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.pulodogatoead.controlefreelas',
  appName: 'Controle & Freela',
  webDir: 'dist', // gerada por `npm run build:nativo`
  server: {
    androidScheme: 'https'
  },
  plugins: {
    LocalNotifications: {
      iconColor: '#FFBF05',
    },
    GoogleAuth: {
      scopes: ["profile", "email", "https://www.googleapis.com/auth/drive.file", "https://www.googleapis.com/auth/calendar.app.created"],
      serverClientId: "165800758744-iagdlnets04qum5939s8bnpomqk1v4hm.apps.googleusercontent.com",
      forceCodeForRefreshToken: true
    }
  }
};

export default config;
