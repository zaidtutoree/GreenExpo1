import Constants from 'expo-constants';

const TOKEN_SERVER_URL = Constants.expoConfig?.extra?.tokenServerUrl || 
  process.env.EXPO_PUBLIC_TOKEN_SERVER_URL ||
  'https://6ccc14cc-38bc-42da-abff-ae3fa36352ed-00-1rle3ohqi33o4.picard.replit.dev';

interface TwilioTokenResponse {
  token: string;
  identity: string;
  expiresIn: number;
}

export async function getTwilioAccessToken(identity?: string): Promise<TwilioTokenResponse | null> {
  try {
    const url = new URL('/api/token', TOKEN_SERVER_URL);
    if (identity) {
      url.searchParams.set('identity', identity);
    }

    const response = await fetch(url.toString());
    
    if (!response.ok) {
      console.error('Failed to fetch Twilio token:', response.status);
      return null;
    }

    const data = await response.json();
    return data as TwilioTokenResponse;
  } catch (error) {
    console.error('Error getting Twilio access token:', error);
    return null;
  }
}

export async function refreshTokenIfNeeded(
  currentToken: string | null,
  tokenExpiry: Date | null,
  identity?: string
): Promise<TwilioTokenResponse | null> {
  if (!currentToken || !tokenExpiry) {
    return getTwilioAccessToken(identity);
  }

  const now = new Date();
  const bufferTime = 5 * 60 * 1000;
  
  if (tokenExpiry.getTime() - now.getTime() < bufferTime) {
    return getTwilioAccessToken(identity);
  }

  return null;
}
