import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { Platform } from 'react-native';
import { getTwilioAccessToken } from '../lib/twilioService';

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

  useEffect(() => {
    setIsInitialized(true);
    return () => {
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, []);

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
    console.log('Starting call to:', phoneNumber);
    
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

    // For now, simulate the call flow
    // Real Twilio calling will be added when APK is rebuilt with SDK
    try {
      const tokenData = await getTwilioAccessToken();
      console.log('Got Twilio token:', tokenData ? 'success' : 'failed');
      
      // Simulate call progression
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'ringing' }));
      }, 1000);
      
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'connected', startTime: new Date() }));
      }, 3000);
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

  const answerCall = useCallback(() => {
    setCallState(prev => ({
      ...prev,
      status: 'connected',
      startTime: new Date(),
    }));
  }, []);

  const endCall = useCallback(() => {
    setCallState(prev => ({ ...prev, status: 'ended' }));
    setTimeout(() => {
      setCallState(initialCallState);
    }, 500);
  }, []);

  const toggleMute = useCallback(() => {
    setCallState(prev => ({ ...prev, isMuted: !prev.isMuted }));
  }, []);

  const toggleHold = useCallback(() => {
    setCallState(prev => ({
      ...prev,
      isOnHold: !prev.isOnHold,
      status: prev.isOnHold ? 'connected' : 'on_hold',
    }));
  }, []);

  const sendDTMF = useCallback((digit: string) => {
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
