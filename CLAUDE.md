# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Mia Mobile is a React Native/Expo mobile client for the Mia AI coding agent. It connects to a remote Mia daemon (at `../mia`) over Hyperswarm P2P encrypted connections. The app renders a real-time chat interface showing streaming AI responses, tool executions (bash, file read/write/edit, search), code diffs, and file trees.

## Common Commands

```bash
npm start              # Start Expo dev server
npm run android        # Run on Android device/emulator
npm run ios            # Run on iOS simulator
npm run build:backend  # Bundle backend worklet (bare-pack → app/app.bundle.mjs)
npm run build          # TypeScript type-check (tsc --noEmit)
npm run lint           # ESLint check
npm run lint:fix       # ESLint auto-fix
npm run format         # Prettier format
npm run format:check   # Prettier check
npm run build:apk      # Full release APK (cleans, bundles backend, Gradle assembleRelease)
npm run release        # Build APK + create GitHub release via gh CLI
```

After modifying anything in `backend/`, you must run `npm run build:backend` to regenerate `app/app.bundle.mjs`.

## Architecture

### Communication Stack

```
[React Native UI] ←bare-rpc IPC→ [Bare Worklet] ←Hyperswarm P2P→ [Mia CLI Daemon]
```

- **React Native UI** (`app/index.tsx`): Single-screen app with modals/sidebar, no router
- **Bare Worklet** (`backend/backend.mjs`): Runs in background thread via `react-native-bare-kit`, owns the Hyperswarm connection
- **Mia Daemon** (separate repo at `../mia`): Dispatches messages to coding plugins (Claude Code, OpenCode, Codex)

Messages are newline-delimited JSON (NDJSON) over the P2P stream. RPC between React and the worklet uses three command IDs defined in `rpc-commands.mjs`: `RPC_RESET=0`, `RPC_MESSAGE=1`, `RPC_LOG=2`.

### State Management

No external state library. All state lives in React Context + custom hooks:

- `useUIState` (hooks/useUIState.tsx): Central context provider wrapping the entire app — connection state, input, view mode, overlays, profiles, tokens, suggestions
- `useTimeline` (hooks/useTimeline.ts): Timeline entries (messages, tool calls, thinking) with streaming support
- `useSettings` (hooks/useSettings.ts): Persisted settings via `expo-secure-store`
- `useConnection` (hooks/useConnection.ts): Worklet init and RPC connection management
- `useConversationManager` (hooks/useConversationManager.ts): Conversation CRUD
- `useMessageQueue` (hooks/useMessageQueue.ts): Offline message queue persisted to filesystem

### Provider Hierarchy

```
KeyboardProvider → SafeAreaProvider → UIStateProvider → AppContent
```

### Key Files

- `app/index.tsx`: Monolithic main component (~1365 lines) orchestrating all hooks and UI
- `app/components/useRPCMessageHandler.ts`: Central message processor (~750 lines) handling all incoming RPC message types from the P2P connection
- `app/components/Types.ts`: Core type definitions (Message, ToolExecution, Conversation, etc.)
- `app/components/Colors.ts`: Design system — colors, spacing, typography, dimensions
- `backend/message-handler.mjs`: Parses incoming P2P messages and forwards to RPC
- `backend/heartbeat.mjs`: Ping/pong (30s interval, 120s timeout)
- `backend/reconnect.mjs`: Exponential backoff reconnection (2s–60s)

### Message Types (P2P ↔ Mobile)

Incoming from daemon: `raw_token`, `tool_call`, `tool_result`, `thinking`, `chat_message`, `response`, `history`, `conversations`, `plugins`, `plugin_switched`, `suggestions`, `scheduler_tasks`, `search_results`, `token_usage`, `route_info`, `status`, `error`, `server_restarting`, `ping`, `pong`

Types are defined independently in both repos (no shared package). The mobile types in `Types.ts` must stay structurally compatible with the backend's `src/p2p/ipc-types.ts`.

## Code Style

- TypeScript with strict mode, path alias `@/*` maps to project root
- No semicolons, single quotes, no trailing commas (Prettier)
- Print width: 88
- ESLint enforces no unused imports (`eslint-plugin-unused-imports`)
- Dark monochrome theme: background `#0A0A0A`, surface `#121212`/`#1A1A1A`, accent `#888888`

## Platform Notes

- React Native 0.81 + Expo SDK 54, new architecture enabled, Hermes runtime
- `react-native-bare-kit` provides the Bare.js background worklet runtime
- `app/app.bundle.mjs` is auto-generated (763KB) — never edit directly
- `scripts/link-addons.mjs` runs on postinstall to copy native Bare addon prebuilds
- Android foreground service (`MiaService` native module) keeps worklet alive in background
- No tests exist in the project
