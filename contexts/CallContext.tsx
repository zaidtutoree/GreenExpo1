import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { Platform } from 'react-native';
import { getTelnyxCredentials } from '../lib/telnyxService';
import { getSupabaseClient } from '../lib/supabase';
import { useAuth } from './AuthContext';

let TelnyxRTC: any = null;
let telnyxAvailable = false;

if (Platform.OS !== 'web') {
  try {
    const TelnyxVoice = require('@telnyx/react-native-voice-sdk');
    TelnyxRTC = TelnyxVoice.TelnyxRTC;
    telnyxAvailable = true;
    console.log('Telnyx Voice SDK loaded');
  } catch (e: any) {
    console.log('Telnyx Voice SDK not available:', e?.message);
  }
}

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
  isTelnyxAvailable: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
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
  const { user } = useAuth();
  const [callState, setCallState] = useState<CallState>(initialCallState);
  const [isInitialized, setIsInitialized] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [callerIdNumber, setCallerIdNumber] = useState<string | null>(null);
  const durationInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const clientRef = useRef<any>(null);
  const activeCallRef = useRef<any>(null);

  // Fetch user's phone number for caller ID
  useEffect(() => {
    const fetchUserPhoneNumber = async () => {
      if (!user) return;
      
      const supabase = getSupabaseClient();
      if (!supabase) return;
      
      try {
        const { data, error } = await supabase
          .from('phone_numbers')
          .select('phone_number')
          .eq('assigned_to', user.id)
          .maybeSingle();
        
        if (data?.phone_number) {
          console.log('User phone number for caller ID:', data.phone_number);
          setCallerIdNumber(data.phone_number);
        }
      } catch (error) {
        console.error('Failed to fetch user phone number:', error);
      }
    };
    
    fetchUserPhoneNumber();
  }, [user]);

  useEffect(() => {
    initializeTelnyx();
    return () => {
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
      if (clientRef.current) {
        clientRef.current.disconnect();
      }
    };
  }, []);

  const initializeTelnyx = async () => {
    if (!telnyxAvailable || !TelnyxRTC) {
      console.log('Telnyx not available, using simulated calls');
      setIsInitialized(true);
      return;
    }

    try {
      setConnectionStatus('connecting');
      
      const credentials = await getTelnyxCredentials();
      if (!credentials) {
        console.error('Failed to get Telnyx credentials');
        setConnectionStatus('error');
        setIsInitialized(true);
        return;
      }

      console.log('Initializing Telnyx client...');
      
      clientRef.current = new TelnyxRTC({
        login: credentials.login,
        password: credentials.password,
      });

      clientRef.current.on('telnyx.client.ready', () => {
        console.log('Telnyx client ready');
        setConnectionStatus('connected');
      });

      clientRef.current.on('telnyx.client.error', (error: any) => {
        console.error('Telnyx client error:', error);
        setConnectionStatus('error');
      });

      clientRef.current.on('telnyx.call.incoming', (call: any) => {
        console.log('Incoming call:', call);
        activeCallRef.current = call;
        
        setCallState({
          status: 'ringing',
          direction: 'inbound',
          phoneNumber: call.options?.remoteCallerNumber || 'Unknown',
          callerName: call.options?.remoteCallerName || null,
          duration: 0,
          isMuted: false,
          isOnHold: false,
          startTime: null,
        });

        setupCallEventListeners(call);
      });

      await clientRef.current.connect();
      console.log('Telnyx client connected');
      setIsInitialized(true);
    } catch (error) {
      console.error('Failed to initialize Telnyx:', error);
      setConnectionStatus('error');
      setIsInitialized(true);
    }
  };

  // Helper to save call history
  const saveCallToHistory = (currentState: CallState) => {
    if (!user || !currentState.phoneNumber) return;
    
    const saveAsync = async () => {
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const callDuration = currentState.startTime 
            ? Math.floor((Date.now() - currentState.startTime.getTime()) / 1000)
            : 0;
          
          const status = currentState.status === 'connected' || callDuration > 0 
            ? 'completed' 
            : 'missed';

          // For outbound: from_number is user's number, to_number is dialed number
          // For inbound: from_number is caller, to_number is user's number
          const isOutbound = currentState.direction === 'outbound';
          const insertData = {
            user_id: user.id,
            from_number: isOutbound ? (callerIdNumber || '') : currentState.phoneNumber,
            to_number: isOutbound ? currentState.phoneNumber : (callerIdNumber || ''),
            direction: currentState.direction || 'outbound',
            status: status,
            duration: callDuration,
            created_at: new Date().toISOString(),
          };
          console.log('Saving call to history:', insertData);
          
          const { error } = await supabase.from('call_history').insert(insertData);
          
          if (error) {
            console.error('Supabase insert error:', error.message, error.details, error.hint);
          } else {
            console.log('Call saved to history successfully');
          }
        }
      } catch (error) {
        console.error('Failed to save call history:', error);
      }
    };
    saveAsync();
  };

  const setupCallEventListeners = (call: any) => {
    // Listen for state changes
    call.on('telnyx.call.state', (callObj: any, state: string) => {
      console.log('Call state changed:', state);
      
      switch (state) {
        case 'ringing':
        case 'trying':
        case 'requesting':
        case 'early':
          setCallState(prev => ({ ...prev, status: 'ringing' }));
          break;
        case 'active':
          // When call becomes active, mark as connected
          setCallState(prev => {
            if (prev.status !== 'connected') {
              return { ...prev, status: 'connected', startTime: new Date() };
            }
            return prev;
          });
          break;
        case 'held':
          setCallState(prev => ({ ...prev, status: 'on_hold', isOnHold: true }));
          break;
        case 'hangup':
        case 'destroy':
        case 'ended':
          // Save call history before resetting
          setCallState(prev => {
            saveCallToHistory(prev);
            return { ...prev, status: 'ended' };
          });
          setTimeout(() => setCallState(initialCallState), 500);
          activeCallRef.current = null;
          break;
      }
    });

    // Listen for the answered event (when recipient picks up)
    call.on('telnyx.call.answered', () => {
      console.log('Call answered by remote party');
      setCallState(prev => {
        if (prev.status !== 'connected') {
          return { ...prev, status: 'connected', startTime: new Date() };
        }
        return prev;
      });
    });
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

    if (!telnyxAvailable || !clientRef.current) {
      console.log('Using simulated call (Telnyx not available)');
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'ringing' }));
      }, 1000);
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'connected', startTime: new Date() }));
      }, 3000);
      return;
    }

    try {
      console.log('Making Telnyx call with caller ID:', callerIdNumber);
      const call = await clientRef.current.newCall({
        destinationNumber: phoneNumber,
        callerIdName: callerName || 'GreenCaller',
        callerIdNumber: callerIdNumber || undefined,
      });

      activeCallRef.current = call;
      setupCallEventListeners(call);
      
    } catch (error) {
      console.error('Failed to start call:', error);
      setCallState(initialCallState);
    }
  }, [callerIdNumber]);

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
        await activeCallRef.current.answer();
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
    // Save call to history before resetting state
    const currentState = callState;
    
    setCallState(prev => ({ ...prev, status: 'ended' }));

    if (activeCallRef.current) {
      try {
        await activeCallRef.current.hangup();
      } catch (error) {
        console.error('Failed to end call:', error);
      }
      activeCallRef.current = null;
    }

    // Save to call history (run in background, don't block)
    saveCallToHistory(currentState);

    setTimeout(() => {
      setCallState(initialCallState);
    }, 500);
  }, [callState, user]);

  const toggleMute = useCallback(async () => {
    if (activeCallRef.current) {
      try {
        const newMuteState = !callState.isMuted;
        if (newMuteState) {
          await activeCallRef.current.mute();
        } else {
          await activeCallRef.current.unmute();
        }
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
      const newHoldState = !callState.isOnHold;
      try {
        if (newHoldState) {
          await activeCallRef.current.hold();
        } else {
          await activeCallRef.current.unhold();
        }
      } catch (error) {
        // Telnyx SDK has a bug where unhold throws "Invalid hold response" 
        // even though the action succeeds. We still update the state.
        console.log('Hold toggle caught error (may still succeed):', error);
      }
      // Always update state since the action typically succeeds despite errors
      setCallState(prev => ({
        ...prev,
        isOnHold: newHoldState,
        status: newHoldState ? 'on_hold' : 'connected',
      }));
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
        await activeCallRef.current.dtmf(digit);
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
        isTelnyxAvailable: telnyxAvailable,
        connectionStatus,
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
