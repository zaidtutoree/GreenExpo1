import Constants from 'expo-constants';

const TELNYX_TOKEN_SERVER_URL = process.env.EXPO_PUBLIC_TELNYX_TOKEN_SERVER_URL || 
  'https://expo--zaidsafaa.replit.app';

export interface TelnyxCredentials {
  login: string;
  password: string;
  callerIdName?: string;
  callerIdNumber?: string;
}

export async function getTelnyxCredentials(): Promise<TelnyxCredentials | null> {
  try {
    const response = await fetch(`${TELNYX_TOKEN_SERVER_URL}/telnyx-credentials`);
    
    if (!response.ok) {
      console.error('Failed to get Telnyx credentials:', response.status);
      return null;
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error fetching Telnyx credentials:', error);
    return null;
  }
}
