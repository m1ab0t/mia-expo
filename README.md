# Mia Mobile Client

AI assistant mobile app built with React Native and Expo.

## Features

- **P2P Communication**: Connect to Mia agent via peer-to-peer topic keys
- **Real-time Chat**: Interactive chat interface with markdown support
- **Token Usage Indicator**: Visual display of context window usage with progress bar
- **Tool Monitoring**: View tool calls and execution in real-time
- **Logs Viewer**: Debug worklet logs and events
- **E2E Encryption**: Secure communication via Hyperswarm

## Development

```bash
# Install dependencies
npm install

# Build backend bundle
npm run build:backend

# Start development server
npm start

# Run on Android
npm run android

# Run on iOS
npm run ios
```

## Architecture

- `App.tsx` - Root component entry point
- `app/index.tsx` - Main application UI and logic
- `backend/backend.mjs` - Bare worklet backend (P2P communication)
- `app.bundle.mjs` - Compiled backend bundle (auto-generated)

## Design System

Dark theme with indigo accents:

- **Primary**: #6366F1 (Indigo)
- **Background**: #0A0A0F (Dark Navy)
- **Surface**: #12121A (Elevated Dark)
- **Text**: Light gray scale

## Dependencies

- React Native + Expo
- Hyperswarm (P2P networking)
- Bare worklets (background processing)
- Markdown rendering
