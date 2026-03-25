/** @type {import('@expo/config').ExpoConfig} */
const config = {
  name: 'Mia',
  slug: 'mia-agent',
  version: '0.0.4',
  newArchEnabled: true,
  orientation: 'portrait',
  scheme: 'ai.mia.agent',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  splash: {
    image: './assets/images/splash.png',
    resizeMode: 'contain',
    backgroundColor: '#0A0A0A'
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'ai.mia.agent',
    infoPlist: {
      UIBackgroundModes: ['fetch', 'remote-notification', 'processing']
    }
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/images/icon-m.png',
      backgroundColor: '#000000'
    },
    versionCode: 5,
    package: 'ai.mia.agent'
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 29
        }
      }
    ],
    [
      'expo-camera',
      {
        cameraPermission:
          'Allow Mia to use the camera to scan QR codes for P2P connection.'
      }
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#6366F1',
        defaultChannel: 'mia-messages'
      }
    ],
    'expo-secure-store',
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Allow Mia to use Face ID to unlock the app.'
      }
    ],
    './plugins/withMiaService'
  ],
  extra: {
    miaApiUrl: process.env.MIA_API_URL ?? 'http://localhost:3000'
  }
}

module.exports = { expo: config }
