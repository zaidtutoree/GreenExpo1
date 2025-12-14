# GreenCaller - Expo Mobile Application

## Overview

GreenCaller is a cross-platform business communication mobile application built with Expo and React Native. The app provides VoIP calling functionality, contact management, call history tracking, voicemail management, and PBX (Private Branch Exchange) features for business users. It targets iOS, Android, and web platforms using a single codebase with file-based routing through Expo Router.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: Expo SDK 54 with React Native 0.81
- **Routing**: Expo Router with file-based routing (`app/` directory structure)
- **Navigation**: Tab-based navigation using `@react-navigation/bottom-tabs` with 6 main tabs (Home, Keypad, Contacts, PBX, Activity, Explore)
- **State Management**: React Context API for authentication state (`AuthContext`)
- **Styling**: Custom theme system with centralized design tokens in `lib/theme.ts` (colors, spacing, fontSize, borderRadius)

### Authentication Flow
- Custom authentication implemented via external API endpoint
- Session persistence using `@react-native-async-storage/async-storage`
- Auth state managed through React Context with login/signup/logout capabilities
- Protected routes redirect unauthenticated users to login screen

### Screen Structure
```
app/
├── _layout.tsx          # Root layout with AuthProvider wrapper
├── index.tsx            # Login/signup screen
└── (tabs)/              # Authenticated tab navigation
    ├── _layout.tsx      # Tab navigator configuration
    ├── index.tsx        # Home dashboard
    ├── dialpad.tsx      # Phone keypad for making calls
    ├── contacts.tsx     # Contact list management
    ├── pbx.tsx          # PBX departments and live queue
    ├── activity.tsx     # Call history, voicemails, recordings
    └── explore.tsx      # Example/help content
```

### Component Architecture
- **Themed Components**: `ThemedText` and `ThemedView` for light/dark mode support
- **Platform-Specific Components**: iOS-specific implementations (e.g., `IconSymbol.ios.tsx`, `TabBarBackground.ios.tsx`)
- **Reusable UI**: Collapsible sections, external links with in-app browser, haptic feedback tabs

### Design Patterns
- Path aliases configured (`@/*` maps to project root)
- TypeScript with strict mode enabled
- Typed routes experimental feature enabled for type-safe navigation
- Mock data currently used for contacts, call history, voicemails, and PBX features

## External Dependencies

### Backend Services
- **Authentication API**: External REST API at configurable URL for login/signup endpoints (`/api/auth/login`, `/api/auth/signup`)
- **Supabase**: Optional integration configured via environment variables (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) for database operations including calls, voicemails, and user profiles

### Key Libraries
- **expo-router**: File-based navigation
- **@supabase/supabase-js**: Backend-as-a-Service client (optional, gracefully degrades if not configured)
- **react-native-reanimated**: Animations
- **react-native-gesture-handler**: Touch gestures
- **expo-haptics**: Haptic feedback on iOS
- **expo-blur**: iOS blur effects for tab bar
- **@expo/vector-icons**: Icon sets (Ionicons, MaterialIcons)

### Environment Configuration
The app expects these optional environment variables:
- `EXPO_PUBLIC_SUPABASE_URL`: Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: Supabase anonymous key

When Supabase is not configured, the app operates with mock data and the custom auth API.