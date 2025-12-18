import { getSupabaseClient, isSupabaseConfigured } from './supabase';

interface TwilioTokenResponse {
  token: string;
  identity: string;
  expiresIn: number;
  phoneNumber: string | null;
}

export async function getTwilioAccessToken(): Promise<TwilioTokenResponse | null> {
  if (!isSupabaseConfigured) {
    console.error('Supabase not configured');
    return null;
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    console.error('Supabase client not available');
    return null;
  }

  try {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
      console.error('No active session');
      return null;
    }

    const { data, error } = await supabase.functions.invoke('twilio-token', {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (error) {
      console.error('Error fetching Twilio token:', error);
      return null;
    }

    return data as TwilioTokenResponse;
  } catch (error) {
    console.error('Error getting Twilio access token:', error);
    return null;
  }
}

export async function refreshTokenIfNeeded(
  currentToken: string | null,
  tokenExpiry: Date | null
): Promise<TwilioTokenResponse | null> {
  if (!currentToken || !tokenExpiry) {
    return getTwilioAccessToken();
  }

  const now = new Date();
  const bufferTime = 5 * 60 * 1000;
  
  if (tokenExpiry.getTime() - now.getTime() < bufferTime) {
    return getTwilioAccessToken();
  }

  return null;
}
