# GreenCaller - Expo Mobile Application

## Overview

GreenCaller is a cross-platform business communication mobile application built with Expo and React Native. The app provides VoIP calling functionality via Telnyx, contact management, call history tracking, voicemail management, and PBX (Private Branch Exchange) features for business users. It targets iOS, Android, and web platforms using a single codebase with file-based routing through Expo Router. Priority platform is Android.

## Recent Changes (January 2026)

- Connected to separate Supabase project (wofpxloehneavpoiqpal.supabase.co)
- Fixed call history saving with correct database columns (from_number, to_number, direction, status, duration)
- Call history saves on both user-initiated and remote hang-ups
- Activity tab shows correct phone number based on call direction
- App identifiers: `com.greencaller.app` (iOS/Android)

### Call History Table Schema (call_history)
- id, from_number, to_number, direction, duration, status, user_id, created_at, call_sid, rate, cost, billing_group, rate_type

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: Expo SDK 54 with React Native 0.81
- **Routing**: Expo Router with file-based routing (`app/` directory structure)
- **Navigation**: Tab-based navigation using `@react-navigation/bottom-tabs` with 5 main tabs (Home, Keypad, Contacts, Activity, PBX)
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
- All data (calls, voicemails, recordings, contacts, departments, queue) fetched from Supabase

### Supabase Database Tables
The app uses the following tables in Supabase:
- `call_history` - Call history (user_id, caller_number, caller_name, direction, status, duration, created_at)
- `voicemails` - Voicemail messages (user_id, caller_number, caller_name, duration, is_read, created_at)
- `call_recordings` - Call recordings (user_id, call_id, caller_number, caller_name, duration, created_at)
- `profiles` - User contacts/profiles (user_id, full_name, email, phone_number)
- `departments` - PBX departments (user_id, name, phone_number, description)
- `call_queue` - Live call queue (user_id, caller_number, caller_name, department_name, created_at)
- `phone_numbers` - User phone numbers (user_id, phone_number, is_primary)

## External Dependencies

### Backend Services
- **Authentication API**: External REST API at configurable URL for login/signup endpoints (`/api/auth/login`, `/api/auth/signup`)
- **Supabase**: Required for database operations - stores all app data including calls, voicemails, recordings, contacts, departments, and call queue. Configured via environment variables (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`)

### Key Libraries
- **expo-router**: File-based navigation
- **@supabase/supabase-js**: Backend-as-a-Service client (optional, gracefully degrades if not configured)
- **react-native-reanimated**: Animations
- **react-native-gesture-handler**: Touch gestures
- **expo-haptics**: Haptic feedback on iOS
- **expo-blur**: iOS blur effects for tab bar
- **@expo/vector-icons**: Icon sets (Ionicons, MaterialIcons)

### Environment Configuration
The app requires these environment variables:
- `EXPO_PUBLIC_SUPABASE_URL`: Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: Supabase anonymous key

The Supabase client is SSR-safe and works on both web and native platforms (iOS/Android).