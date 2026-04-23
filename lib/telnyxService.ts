import { getSupabaseClient } from './supabase';

const TELNYX_TOKEN_URL = 'https://wofpxloehneavpoiqpal.supabase.co/functions/v1/telnyx-generate-token';

// Fallback SIP credentials (used when Edge Function is unavailable)
const FALLBACK_SIP_USERNAME = process.env.EXPO_PUBLIC_TELNYX_SIP_USERNAME || 'j72rhlxi';
const FALLBACK_SIP_PASSWORD = process.env.EXPO_PUBLIC_TELNYX_SIP_PASSWORD || 'jrkjzjpvei';

export interface TelnyxCredentials {
  login?: string;
  password?: string;
  loginToken?: string;
  callerIdName?: string;
  callerIdNumber?: string;
}

export async function getTelnyxCredentials(): Promise<TelnyxCredentials | null> {
  // Mobile always uses the connection-level SIP credentials (j72rhlxi).
  // This is intentional: the telnyx-generate-token Edge Function creates per-session
  // credentials for the desktop app and registers them in telnyx_webrtc_registrations.
  // The mobile must use different (connection-level) credentials so the incoming call
  // function can dial BOTH desktop (per-session from DB) and mobile (connection-level
  // from TELNYX_SIP_USERNAME env var) simultaneously.
  console.log('Using connection-level SIP credentials for mobile');
  return getFallbackCredentials();
}

function getFallbackCredentials(): TelnyxCredentials {
  console.log('Using fallback SIP credentials');
  return {
    login: FALLBACK_SIP_USERNAME,
    password: FALLBACK_SIP_PASSWORD,
  };
}
