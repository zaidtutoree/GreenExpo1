# GreenCaller - Expo Mobile Application

## Overview

GreenCaller is a cross-platform business communication mobile application built with Expo and React Native. The app provides VoIP calling functionality via Telnyx, contact management, call history tracking, voicemail management, and PBX (Private Branch Exchange) features for business users. It targets iOS, Android, and web platforms using a single codebase with file-based routing through Expo Router. Priority platform is Android.

## Recent Changes (February 2026)

- Connected to separate Supabase project (wofpxloehneavpoiqpal.supabase.co)
- Fixed call history saving with correct database columns (from_number, to_number, direction, status, duration)
- Call history saves on both user-initiated and remote hang-ups
- Activity tab shows correct phone number based on call direction
- Fixed contacts to show team members from same company via profiles table
- Fixed PBX to load departments via department_members join table
- Added audio playback for voicemails and recordings using expo-av
- Implemented queue pick-up functionality with call initiation
- App identifiers: `com.greencaller.app` (iOS/Android)

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: Expo SDK 54 with React Native 0.81
- **Routing**: Expo Router with file-based routing (`app/` directory structure)
- **Navigation**: Tab-based navigation using `@react-navigation/bottom-tabs` with 5 main tabs (Home, Keypad, Contacts, Activity, PBX)
- **State Management**: React Context API for authentication state (`AuthContext`) and call state (`CallContext`)
- **Styling**: Custom theme system with centralized design tokens in `lib/theme.ts` (colors, spacing, fontSize, borderRadius)

### Authentication Flow
- Supabase Auth with email/password login
- Session persistence using `@react-native-async-storage/async-storage`
- Auth state managed through React Context with login/signup/logout capabilities
- Protected routes redirect unauthenticated users to login screen

### Screen Structure
```
app/
├── _layout.tsx          # Root layout with AuthProvider wrapper
├── index.tsx            # Login/signup screen
├── call-screen.tsx      # In-call screen with timer and controls
└── (tabs)/              # Authenticated tab navigation
    ├── _layout.tsx      # Tab navigator configuration
    ├── index.tsx        # Home dashboard
    ├── dialpad.tsx      # Phone keypad for making calls
    ├── contacts.tsx     # Team contacts (same company profiles)
    ├── pbx.tsx          # PBX departments and live queue
    ├── activity.tsx     # Call history, voicemails, recordings
    └── explore.tsx      # Example/help content
```

### Supabase Database Tables (wofpxloehneavpoiqpal.supabase.co)

**profiles** - User profiles (id = auth user id)
- id, full_name, email, avatar_url, company_name, account_type, onesignal_player_id, is_company_admin, created_at, updated_at

**phone_numbers** - Phone numbers assigned to users/companies
- id, phone_number, provider, assigned_to (user id), company_name, is_active, created_at, updated_at

**call_history** - Call records
- id, from_number, to_number, direction, duration, status, user_id, created_at, call_sid, rate, cost, billing_group, rate_type

**voicemails** - Voicemail messages with audio
- id, user_id, from_number, to_number, recording_url, recording_sid, duration, status ('new'|'listened'), transcription, created_at, updated_at

**call_recordings** - Call recordings with audio
- id, user_id, call_sid, recording_sid, recording_url, from_number, to_number, direction, duration, transcription, created_at, updated_at

**departments** - PBX departments (company-level)
- id, name, description, company_name, phone_number_id (FK to phone_numbers.id), created_by, created_at, updated_at

**department_members** - Links users to departments
- id, department_id, user_id, added_at

**call_queue** - Live call queue for departments
- id, call_sid, from_number, to_number, company_name, department_id, status, picked_up_by, picked_up_at, connected_at, created_at

### Key Relationships
- Contacts = profiles filtered by same company_name as logged-in user
- Departments shown to user = joined via department_members table
- Department phone numbers resolved via phone_numbers table using phone_number_id
- Queue items filtered by user's department memberships and status='waiting'

## External Dependencies

### Backend Services
- **Supabase**: Auth + database - stores all app data. Configured via EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
- **Telnyx**: VoIP calling via WebRTC. SIP credentials fetched from server/index.ts

### Key Libraries
- **expo-router**: File-based navigation
- **@supabase/supabase-js**: Backend-as-a-Service client
- **@telnyx/react-native**: Telnyx WebRTC SDK for VoIP calls
- **expo-av**: Audio playback for voicemails and recordings
- **react-native-reanimated**: Animations
- **react-native-gesture-handler**: Touch gestures
- **@expo/vector-icons**: Icon sets (Ionicons, MaterialIcons)

### Environment Configuration
- `EXPO_PUBLIC_SUPABASE_URL`: Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`: Supabase anonymous key
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key for admin operations
