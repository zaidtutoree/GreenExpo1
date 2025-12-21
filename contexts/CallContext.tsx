import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { Platform } from 'react-native';
import { getTwilioAccessToken } from '../lib/twilioService';

// Twilio SDK will be loaded dynamically when available
let Voice: any = null;
let Call: any = null;
let twilioLoadAttempted = false;

const loadTwilioSdk = () => {
  if (twilioLoadAttempted) return;
  twilioLoadAttempted = true;
  
  if (Platform.OS === 'web') {
    console.log('Twilio Voice SDK not available on web');
    return;
  }
  
  // Only try to load if native modules are available
  try {
    // Check if native modules exist before requiring
    const TwilioVoice = require('@twilio/voice-react-native-sdk');
    if (TwilioVoice && TwilioVoice.Voice) {
      Voice = TwilioVoice.Voice;
      Call = TwilioVoice.Call;
      console.log('Twilio Voice SDK loaded successfully');
    }
  } catch (e: any) {
    console.log('Twilio Voice SDK not available:', e?.message || 'Native module not linked');
  }
};

export type CallStatus = 'idle' | 'connecting' | 'ringing' | 'connected' | 'on_hold' | 'ended';
export type CallDirection = 'outbound' | 'inbound';

interface CallState {
  status: CallStatus;
  direction: CallDirection | null;
  phoneNumber: string;
  callerName: string | null;
  duration: number;
  isMuted: boolean;
  isOnHold: boolean;
  startTime: Date | null;
}

interface CallContextType {
  callState: CallState;
  startCall: (phoneNumber: string, callerName?: string) => void;
  answerCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleHold: () => void;
  sendDTMF: (digit: string) => void;
  transferCall: (targetNumber: string) => void;
  incomingCall: (phoneNumber: string, callerName?: string) => void;
  isInitialized: boolean;
}

const initialCallState: CallState = {
  status: 'idle',
  direction: null,
  phoneNumber: '',
  callerName: null,
  duration: 0,
  isMuted: false,
  isOnHold: false,
  startTime: null,
};

const CallContext = createContext<CallContextType | undefined>(undefined);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const [callState, setCallState] = useState<CallState>(initialCallState);
  const [isInitialized, setIsInitialized] = useState(false);
  const durationInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceRef = useRef<any>(null);
  const activeCallRef = useRef<any>(null);

  useEffect(() => {
    initializeTwilio();
    return () => {
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, []);

  const initializeTwilio = async () => {
    // Try to load Twilio SDK
    loadTwilioSdk();
    
    if (Platform.OS === 'web' || !Voice) {
      console.log('Twilio Voice not available on web');
      setIsInitialized(true);
      return;
    }

    try {
      voiceRef.current = new Voice();

      voiceRef.current.on('callInvite', (callInvite: any) => {
        console.log('Incoming call:', callInvite);
        setCallState({
          status: 'ringing',
          direction: 'inbound',
          phoneNumber: callInvite.from || 'Unknown',
          callerName: callInvite.customParameters?.callerName || null,
          duration: 0,
          isMuted: false,
          isOnHold: false,
          startTime: null,
        });
      });

      voiceRef.current.on('registered', () => {
        console.log('Twilio Voice registered');
      });

      voiceRef.current.on('error', (error: any) => {
        console.error('Twilio Voice error:', error);
      });

      const tokenData = await getTwilioAccessToken();
      if (tokenData?.token) {
        await voiceRef.current.register(tokenData.token);
        console.log('Twilio Voice initialized and registered');
      }

      setIsInitialized(true);
    } catch (error) {
      console.error('Failed to initialize Twilio Voice:', error);
      setIsInitialized(true);
    }
  };

  useEffect(() => {
    if (callState.status === 'connected' && callState.startTime) {
      durationInterval.current = setInterval(() => {
        setCallState(prev => ({
          ...prev,
          duration: Math.floor((Date.now() - prev.startTime!.getTime()) / 1000),
        }));
      }, 1000);
    } else {
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
        durationInterval.current = null;
      }
    }

    return () => {
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, [callState.status, callState.startTime]);

  const startCall = useCallback(async (phoneNumber: string, callerName?: string) => {
    setCallState({
      status: 'connecting',
      direction: 'outbound',
      phoneNumber,
      callerName: callerName || null,
      duration: 0,
      isMuted: false,
      isOnHold: false,
      startTime: null,
    });

    if (Platform.OS === 'web' || !voiceRef.current) {
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'ringing' }));
      }, 1000);
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'connected', startTime: new Date() }));
      }, 3000);
      return;
    }

    try {
      const tokenData = await getTwilioAccessToken();
      if (!tokenData?.token) {
        console.error('Failed to get Twilio token');
        setCallState(initialCallState);
        return;
      }

      const call = await voiceRef.current.connect(tokenData.token, {
        params: {
          To: phoneNumber,
        },
      });

      activeCallRef.current = call;

      call.on('ringing', () => {
        setCallState(prev => ({ ...prev, status: 'ringing' }));
      });

      call.on('connected', () => {
        setCallState(prev => ({ ...prev, status: 'connected', startTime: new Date() }));
      });

      call.on('disconnected', () => {
        setCallState(prev => ({ ...prev, status: 'ended' }));
        setTimeout(() => setCallState(initialCallState), 500);
        activeCallRef.current = null;
      });

      call.on('connectFailure', (error: any) => {
        console.error('Call connect failure:', error);
        setCallState(initialCallState);
        activeCallRef.current = null;
      });

    } catch (error) {
      console.error('Failed to start call:', error);
      setCallState(initialCallState);
    }
  }, []);

  const incomingCall = useCallback((phoneNumber: string, callerName?: string) => {
    setCallState({
      status: 'ringing',
      direction: 'inbound',
      phoneNumber,
      callerName: callerName || null,
      duration: 0,
      isMuted: false,
      isOnHold: false,
      startTime: null,
    });
  }, []);

  const answerCall = useCallback(async () => {
    if (activeCallRef.current) {
      try {
        await activeCallRef.current.accept();
        setCallState(prev => ({
          ...prev,
          status: 'connected',
          startTime: new Date(),
        }));
      } catch (error) {
        console.error('Failed to answer call:', error);
      }
    } else {
      setCallState(prev => ({
        ...prev,
        status: 'connected',
        startTime: new Date(),
      }));
    }
  }, []);

  const endCall = useCallback(async () => {
    setCallState(prev => ({ ...prev, status: 'ended' }));

    if (activeCallRef.current) {
      try {
        await activeCallRef.current.disconnect();
      } catch (error) {
        console.error('Failed to end call:', error);
      }
      activeCallRef.current = null;
    }

    setTimeout(() => {
      setCallState(initialCallState);
    }, 500);
  }, []);

  const toggleMute = useCallback(async () => {
    if (activeCallRef.current) {
      try {
        const newMuteState = !callState.isMuted;
        await activeCallRef.current.mute(newMuteState);
        setCallState(prev => ({ ...prev, isMuted: newMuteState }));
      } catch (error) {
        console.error('Failed to toggle mute:', error);
      }
    } else {
      setCallState(prev => ({ ...prev, isMuted: !prev.isMuted }));
    }
  }, [callState.isMuted]);

  const toggleHold = useCallback(async () => {
    if (activeCallRef.current) {
      try {
        const newHoldState = !callState.isOnHold;
        await activeCallRef.current.hold(newHoldState);
        setCallState(prev => ({
          ...prev,
          isOnHold: newHoldState,
          status: newHoldState ? 'on_hold' : 'connected',
        }));
      } catch (error) {
        console.error('Failed to toggle hold:', error);
      }
    } else {
      setCallState(prev => ({
        ...prev,
        isOnHold: !prev.isOnHold,
        status: prev.isOnHold ? 'connected' : 'on_hold',
      }));
    }
  }, [callState.isOnHold]);

  const sendDTMF = useCallback(async (digit: string) => {
    if (activeCallRef.current) {
      try {
        await activeCallRef.current.sendDigits(digit);
      } catch (error) {
        console.error('Failed to send DTMF:', error);
      }
    }
    console.log('Sending DTMF:', digit);
  }, []);

  const transferCall = useCallback((targetNumber: string) => {
    console.log('Transferring call to:', targetNumber);
  }, []);

  return (
    <CallContext.Provider
      value={{
        callState,
        startCall,
        answerCall,
        endCall,
        toggleMute,
        toggleHold,
        sendDTMF,
        transferCall,
        incomingCall,
        isInitialized,
      }}
    >
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  const context = useContext(CallContext);
  if (context === undefined) {
    throw new Error('useCall must be used within a CallProvider');
  }
  return context;
}
