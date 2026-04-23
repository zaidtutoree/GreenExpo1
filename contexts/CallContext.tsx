import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { Platform, AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
  AndroidCategory,
  EventType,
} from '@notifee/react-native';
import { getTelnyxCredentials } from '../lib/telnyxService';
import { getSupabaseClient } from '../lib/supabase';
import { useAuth } from './AuthContext';

// Register the notifee foreground service (must be at module scope)
notifee.registerForegroundService(() => {
  // Return a promise that never resolves to keep the service alive
  return new Promise(() => {});
});

// Handle notification events when app is killed/background
notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type === EventType.ACTION_PRESS || type === EventType.PRESS) {
    // Notification tapped — app will be launched/foregrounded
    // The IncomingCallModal will show automatically because callState is 'ringing'
    console.log('Background notification tapped');
    if (detail.notification?.id === 'incoming-call') {
      await notifee.cancelNotification('incoming-call');
    }
  }
  if (type === EventType.DISMISSED) {
    console.log('Background notification dismissed');
  }
});

let TelnyxRTC: any = null;
let telnyxAvailable = false;

// Module-level variable to capture caller_id_number from raw WebSocket INVITE messages.
// The Telnyx SDK doesn't expose this field on the call object, but the raw JSON-RPC message has it.
let _lastInviteParams: any = null;

if (Platform.OS !== 'web') {
  try {
    const TelnyxVoice = require('@telnyx/react-native-voice-sdk');
    TelnyxRTC = TelnyxVoice.TelnyxRTC;
    telnyxAvailable = true;
    console.log('Telnyx Voice SDK loaded');
  } catch (e: any) {
    console.log('Telnyx Voice SDK not available:', e?.message);
  }

  // Monkey-patch WebSocketSelfSigned.onMessage to intercept incoming messages.
  // The SDK uses this library instead of the standard global WebSocket.
  try {
    const WebSocketSelfSigned = require('react-native-websocket-self-signed').default;
    if (WebSocketSelfSigned?.prototype?.onMessage) {
      const origOnMessage = WebSocketSelfSigned.prototype.onMessage;
      WebSocketSelfSigned.prototype.onMessage = function(callback: (message: string) => void) {
        origOnMessage.call(this, (message: string) => {
          try {
            const msg = JSON.parse(message);
            if (msg?.method === 'telnyx_rtc.invite' && msg?.params) {
              console.log('WS Intercepted INVITE caller_id_number:', msg.params.caller_id_number);
              _lastInviteParams = msg.params;
            }
          } catch (e) {}
          callback(message);
        });
      };
      console.log('WebSocketSelfSigned.onMessage patched for caller ID interception');
    }
  } catch (e) {
    console.log('Failed to patch WebSocketSelfSigned:', e);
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
  isRecording: boolean;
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
  toggleRecord: () => void;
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
  isRecording: false,
  startTime: null,
};

const CallContext = createContext<CallContextType | undefined>(undefined);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [callState, setCallState] = useState<CallState>(initialCallState);
  const [isInitialized, setIsInitialized] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [callerIdNumber, setCallerIdNumber] = useState<string | null>(null);
  const [appState, setAppState] = useState(AppState.currentState);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const durationInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const clientRef = useRef<any>(null);
  const activeCallRef = useRef<any>(null);
  const isInitializingRef = useRef(false);
  const connectionStatusRef = useRef<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const callSavedRef = useRef(false);
  const incomingNumberRef = useRef<string>('');
  const currentCallIdRef = useRef<string | null>(null);
  const lastSaveTimeRef = useRef(0);
  const endCallCalledRef = useRef(false);
  const outboundRecordIdRef = useRef<string | null>(null);
  const contactsCacheRef = useRef<Array<{ name: string; digits: string }>>([]);

  // Pre-load contacts into memory for instant lookup
  useEffect(() => {
    if (!user) {
      contactsCacheRef.current = [];
      return;
    }
    const loadContacts = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      try {
        const { data } = await supabase
          .from('user_contacts')
          .select('name, phone_number')
          .eq('user_id', user.id);
        if (data) {
          contactsCacheRef.current = data
            .filter(c => c.phone_number)
            .map(c => ({
              name: c.name,
              digits: c.phone_number.replace(/[^0-9]/g, ''),
            }));
          console.log('[CONTACTS CACHE] Loaded', contactsCacheRef.current.length, 'contacts');
        }
      } catch (e) {
        console.log('Failed to load contacts cache:', e);
      }
    };
    loadContacts();
    // Refresh every 60 seconds
    const interval = setInterval(loadContacts, 60000);
    return () => clearInterval(interval);
  }, [user]);

  // Synchronous lookup from in-memory cache
  const lookupContactNameSync = (phoneNumber: string): string | null => {
    if (!phoneNumber || phoneNumber === 'Unknown') return null;
    const incomingDigits = phoneNumber.replace(/[^0-9]/g, '');
    if (!incomingDigits) return null;
    const match = contactsCacheRef.current.find(c => c.digits === incomingDigits);
    return match?.name || null;
  };

  // Look up a contact name by phone number from user_contacts and team members
  const lookupContactName = async (phoneNumber: string): Promise<string | null> => {
    if (!user || !phoneNumber || phoneNumber === 'Unknown') return null;
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    // Try the in-memory cache first
    const cached = lookupContactNameSync(phoneNumber);
    if (cached) return cached;

    // Normalize to digits only for comparison
    const incomingDigits = phoneNumber.replace(/[^0-9]/g, '');

    try {
      // Fetch all user contacts and match client-side (avoids Supabase query issues with + prefix)
      const { data: allContacts } = await supabase
        .from('user_contacts')
        .select('name, phone_number')
        .eq('user_id', user.id);

      if (allContacts) {
        const match = allContacts.find(c => {
          const contactDigits = (c.phone_number || '').replace(/[^0-9]/g, '');
          return contactDigits === incomingDigits;
        });
        if (match?.name) return match.name;
      }

      // Check team members via phone_numbers + profiles
      const { data: allPhones } = await supabase
        .from('phone_numbers')
        .select('phone_number, assigned_to')
        .eq('is_active', true);

      const phoneMatch = allPhones?.find(p => {
        const pDigits = (p.phone_number || '').replace(/[^0-9]/g, '');
        return pDigits === incomingDigits;
      });

      const phoneData = phoneMatch || null;

      if (phoneData?.assigned_to) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', phoneData.assigned_to)
          .maybeSingle();
        if (profile?.full_name) return profile.full_name;
      }
    } catch (e) {
      console.log('Contact lookup error:', e);
    }
    return null;
  };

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

  // Setup notifee permissions and notification channels (Android)
  useEffect(() => {
    if (Platform.OS === 'android') {
      const setup = async () => {
        // Request POST_NOTIFICATIONS runtime permission (required Android 13+)
        const permSettings = await notifee.requestPermission();
        console.log('Notifee permission status:', permSettings.authorizationStatus);

        // Check full-screen intent permission (required Android 14+ for lock screen)
        try {
          const fullScreenSetting = await notifee.getFullScreenIntentSetting();
          console.log('Full-screen intent setting:', fullScreenSetting);
          if (fullScreenSetting !== 1) {
            console.log('Full-screen intent not allowed, opening settings...');
            await notifee.openFullScreenIntentSettings();
          }
        } catch (e) {
          console.log('Full-screen intent check not supported on this device:', e);
        }

        // Low-priority channel for the persistent foreground service notification
        await notifee.createChannel({
          id: 'foreground-service',
          name: 'Foreground Service',
          importance: AndroidImportance.LOW,
          sound: undefined,
        });

        // High-priority channel for incoming call notifications
        await notifee.createChannel({
          id: 'incoming-calls',
          name: 'Incoming Calls',
          importance: AndroidImportance.HIGH,
          sound: 'default',
          vibration: true,
          vibrationPattern: [300, 500, 300, 500],
          bypassDnd: true,
          visibility: AndroidVisibility.PUBLIC,
        });

        // High-priority channel for queue notifications (no sound, but visible as heads-up)
        await notifee.createChannel({
          id: 'queue-alerts-v2',
          name: 'Queue Alerts',
          importance: AndroidImportance.HIGH,
          sound: undefined,
          vibration: true,
          vibrationPattern: [200, 200],
          visibility: AndroidVisibility.PUBLIC,
        });
        console.log('Notifee channels created');
      };
      setup();
    }
  }, []);

  // Listen for notifee foreground events (notification taps while app is open)
  useEffect(() => {
    const unsubscribe = notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.ACTION_PRESS || type === EventType.PRESS) {
        console.log('Foreground notification tapped');
        if (detail.notification?.id === 'incoming-call') {
          notifee.cancelNotification('incoming-call');
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (durationInterval.current) clearInterval(durationInterval.current);
      if (clientRef.current) clientRef.current.disconnect();
      notifee.stopForegroundService();
    };
  }, []);

  // One-time cleanup of duplicate call history entries from previous bugs
  useEffect(() => {
    if (!user) return;
    const cleanup = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) return;
      try {
        // Delete all 'ringing' entries — these are created by an external Telnyx webhook,
        // not by our app. Our app only creates 'completed' or 'missed' entries.
        const { data: ringingEntries } = await supabase
          .from('call_history')
          .select('id')
          .eq('user_id', user.id)
          .eq('status', 'ringing');

        if (ringingEntries && ringingEntries.length > 0) {
          const ids = ringingEntries.map(e => e.id);
          console.log('[CLEANUP] Deleting', ids.length, 'webhook "ringing" entries');
          await supabase.from('call_history').delete().in('id', ids);
        }

        // Also clean up any remaining duplicates (normalize + prefix on phone numbers)
        const { data: entries } = await supabase
          .from('call_history')
          .select('id, from_number, to_number, direction, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!entries || entries.length === 0) return;

        const norm = (n: string) => (n || '').replace(/^\+/, '');
        const idsToDelete: string[] = [];
        const seen = new Set<string>();

        for (const entry of entries) {
          const time = Math.floor(new Date(entry.created_at).getTime() / 60000);
          const key = `${entry.direction}|${norm(entry.from_number)}|${norm(entry.to_number)}|${time}`;
          if (seen.has(key)) {
            idsToDelete.push(entry.id);
          } else {
            seen.add(key);
          }
        }

        if (idsToDelete.length > 0) {
          console.log('[CLEANUP] Deleting', idsToDelete.length, 'remaining duplicates');
          await supabase.from('call_history').delete().in('id', idsToDelete);
        }
        console.log('[CLEANUP] Done');
      } catch (e) {
        console.log('[CLEANUP] Error:', e);
      }
    };
    cleanup();
  }, [user]);

  // Initialize Telnyx when user is available (login/logout)
  useEffect(() => {
    if (user) {
      initializeTelnyx();
    } else {
      // User logged out — disconnect and stop foreground service
      if (clientRef.current) {
        try { clientRef.current.disconnect(); } catch (e) {}
        clientRef.current = null;
      }
      notifee.stopForegroundService();
      setConnectionStatus('disconnected');
      connectionStatusRef.current = 'disconnected';
      setIsInitialized(false);
    }
  }, [user]);

  // Monitor AppState to handle background/foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (appState.match(/inactive|background/) && nextAppState === 'active') {
        console.log('App returned to foreground, checking connection...');
        if (connectionStatus !== 'connected' && callState.status === 'idle') {
          initializeTelnyx();
        }
      }
      setAppState(nextAppState);
    });

    return () => subscription.remove();
  }, [appState, connectionStatus, callState.status]);

  // Monitor call queue and show notification when someone is waiting
  const queueDeptIdsRef = useRef<string[]>([]);
  const queueSubRef = useRef<any>(null);
  const queuePollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!user) {
      if (queueSubRef.current) {
        getSupabaseClient()?.removeChannel(queueSubRef.current);
        queueSubRef.current = null;
      }
      if (queuePollRef.current) {
        clearInterval(queuePollRef.current);
        queuePollRef.current = null;
      }
      notifee.cancelNotification('queue-alert');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      console.log('[QUEUE MONITOR] No supabase client');
      return;
    }

    const fetchDeptIds = async () => {
      try {
        const { data: deptMembers } = await supabase
          .from('department_members')
          .select('department_id')
          .eq('user_id', user.id);
        let ids = deptMembers?.map((m: any) => m.department_id) || [];

        if (ids.length === 0) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('company_name')
            .eq('id', user.id)
            .single();
          if (profile?.company_name) {
            const { data: companyDepts } = await supabase
              .from('departments')
              .select('id')
              .eq('company_name', profile.company_name);
            ids = companyDepts?.map((d: any) => d.id) || [];
          }
        }
        console.log('[QUEUE MONITOR] Department IDs:', ids.length, ids);
        queueDeptIdsRef.current = ids;
        return ids;
      } catch (e) {
        console.log('[QUEUE MONITOR] fetchDeptIds error:', e);
        return [];
      }
    };

    const checkQueue = async () => {
      try {
        // Run server-side cleanup first — checks Telnyx API for ended calls
        try {
          await supabase.functions.invoke('telnyx-queue-cleanup');
        } catch (cleanupErr) {
          console.log('[QUEUE MONITOR] Cleanup call failed (non-fatal):', cleanupErr);
        }

        let deptIds = queueDeptIdsRef.current;
        if (deptIds.length === 0) {
          deptIds = await fetchDeptIds() || [];
        }
        if (deptIds.length === 0) {
          console.log('[QUEUE MONITOR] No dept IDs, skipping');
          return;
        }

        const { data: queueData, error } = await supabase
          .from('call_queue')
          .select('id, from_number')
          .in('department_id', deptIds)
          .in('status', ['waiting', 'ringing']);

        if (error) {
          console.log('[QUEUE MONITOR] Query error:', error.message);
          return;
        }

        const count = queueData?.length || 0;
        console.log('[QUEUE MONITOR] Queue count:', count);

        if (count > 0) {
          const callerNumber = queueData?.[0]?.from_number || 'Unknown';
          const body = count === 1
            ? `${callerNumber} is waiting in the queue`
            : `${count} callers waiting in the queue`;

          console.log('[QUEUE MONITOR] Displaying notification:', body);
          try {
            await notifee.displayNotification({
              id: 'queue-alert',
              title: 'GreenCaller',
              body,
              android: {
                channelId: 'queue-alerts-v2',
                importance: AndroidImportance.HIGH,
                pressAction: { id: 'default' },
              },
            });
            console.log('[QUEUE MONITOR] Notification displayed OK');
          } catch (notifErr) {
            console.log('[QUEUE MONITOR] Notification display FAILED:', notifErr);
          }
        } else {
          await notifee.cancelNotification('queue-alert');
        }
      } catch (e) {
        console.log('[QUEUE MONITOR] checkQueue error:', e);
      }
    };

    // Init: fetch dept IDs, check queue, subscribe realtime, start polling
    fetchDeptIds().then(() => {
      checkQueue();

      // Realtime subscription
      queueSubRef.current = supabase
        .channel('queue-notification-monitor')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'call_queue' },
          (payload) => {
            console.log('[QUEUE MONITOR] Realtime event:', payload.eventType);
            checkQueue();
          }
        )
        .subscribe((status: string) => {
          console.log('[QUEUE MONITOR] Sub status:', status);
        });

      // Polling every 2 seconds
      queuePollRef.current = setInterval(() => {
        checkQueue();
      }, 2000);
    });

    return () => {
      if (queueSubRef.current) {
        supabase.removeChannel(queueSubRef.current);
        queueSubRef.current = null;
      }
      if (queuePollRef.current) {
        clearInterval(queuePollRef.current);
        queuePollRef.current = null;
      }
      notifee.cancelNotification('queue-alert');
    };
  }, [user]);

  const initializeTelnyx = async () => {
    if (isInitializingRef.current) return;
    if (!telnyxAvailable || !TelnyxRTC) {
      console.log('Telnyx not available, using simulated calls');
      setIsInitialized(true);
      return;
    }

    try {
      isInitializingRef.current = true;

      // 1. Get Push Token for background support
      let token = pushToken;
      if (!token && Platform.OS !== 'web') {
        token = await registerForPushNotificationsAsync();
        if (token) setPushToken(token);
      }

      // Disconnect existing client if any
      if (clientRef.current) {
        try {
          clientRef.current.disconnect();
          clientRef.current = null;
        } catch (e) {
          console.log('Error disconnecting old client:', e);
        }
      }

      setConnectionStatus('connecting');
      connectionStatusRef.current = 'connecting';

      const credentials = await getTelnyxCredentials();
      if (!credentials) {
        console.error('Failed to get Telnyx credentials');
        setConnectionStatus('error');
        connectionStatusRef.current = 'error';
        setIsInitialized(true);
        return;
      }

      console.log('Initializing Telnyx client...');

      // Prefer login_token over credentials — each token creates a unique session,
      // allowing multiple devices to register simultaneously without replacing each other.
      const clientConfig: any = credentials.loginToken
        ? { login_token: credentials.loginToken }
        : { login: credentials.login, password: credentials.password };

      // Attach push token for receiving calls when app is backgrounded/killed
      if (token && Platform.OS === 'android') {
        clientConfig.pushDeviceToken = token;
        clientConfig.pushNotificationProvider = 'android';
        console.log('Push token attached for background call notifications');
      }

      console.log('Using auth method:', credentials.loginToken ? 'login_token' : 'credentials');
      clientRef.current = new TelnyxRTC(clientConfig);

      clientRef.current.on('telnyx.client.ready', async () => {
        console.log('Telnyx client ready');
        setConnectionStatus('connected');
        connectionStatusRef.current = 'connected';

        // Start foreground service to keep WebSocket alive when screen is locked
        if (Platform.OS === 'android') {
          try {
            await notifee.displayNotification({
              id: 'foreground-service',
              title: 'GreenCaller',
              body: 'Ready for calls',
              android: {
                channelId: 'foreground-service',
                asForegroundService: true,
                ongoing: true,

                pressAction: {
                  id: 'default',
                },
              },
            });
            console.log('Foreground service started');
          } catch (e) {
            console.error('Failed to start foreground service:', e);
          }
        }
      });

      clientRef.current.on('telnyx.client.error', (error: any) => {
        console.error('Telnyx client error:', error);
        setConnectionStatus('error');
        connectionStatusRef.current = 'error';
        notifee.stopForegroundService();
      });

      clientRef.current.on('telnyx.call.incoming', async (call: any) => {
        try {
        // Deduplicate: skip if we're already handling this exact call
        const callId = call?.callId || call?.telnyxCallControlId || null;
        if (callId && callId === currentCallIdRef.current) {
          console.log('Ignoring duplicate incoming event for callId:', callId);
          return;
        }
        currentCallIdRef.current = callId;

        console.log('Incoming call — callId:', callId);
        console.log('Incoming call — options:', JSON.stringify(call?.options));
        activeCallRef.current = call;

        // inviteCustomHeaders is an array of {name, value} objects — extract into a map
        const headersMap: Record<string, string> = {};
        if (Array.isArray(call?.inviteCustomHeaders)) {
          call.inviteCustomHeaders.forEach((h: any) => {
            if (h?.name && h?.value) headersMap[h.name] = h.value;
          });
        }
        console.log('Headers map:', JSON.stringify(headersMap));

        // Extract caller number — try SDK fields, custom headers, and intercepted INVITE params
        const inviteParams = _lastInviteParams;
        console.log('Last invite params:', JSON.stringify(inviteParams));

        const callerNumber =
          call.options?.remoteCallerNumber ||
          call.options?.callerIdNumber ||
          call.options?.caller_id_number ||
          inviteParams?.caller_id_number ||
          inviteParams?.callerIdNumber ||
          headersMap['X-Caller-Id'] ||
          headersMap['X-Caller-Number'] ||
          headersMap['X-From-Number'] ||
          call.remoteCallerNumber ||
          call.caller_id_number ||
          call.from ||
          'Unknown';

        const isValidName = (name: any) => {
          if (!name || typeof name !== 'string') return false;
          const trimmed = name.trim();
          if (trimmed === '' || trimmed.toLowerCase() === 'unknown') return false;
          // Reject if "name" is actually a phone number (mostly digits with optional + and spaces)
          const digitsOnly = trimmed.replace(/[^0-9]/g, '');
          const nonDigits = trimmed.replace(/[0-9+\-\s()]/g, '');
          // If it's mostly digits (>=70% of chars) and has no real letters, treat as phone number
          if (digitsOnly.length >= 5 && nonDigits.length === 0) return false;
          return true;
        };

        const rawCallerName =
          call.options?.remoteCallerName ||
          call.options?.callerIdName ||
          inviteParams?.caller_id_name ||
          inviteParams?.callerIdName ||
          headersMap['X-Caller-Name'] ||
          call.remoteCallerName ||
          call.caller_id_name ||
          null;

        let callerName = isValidName(rawCallerName) ? rawCallerName : null;
        _lastInviteParams = null; // consume

        // If SIP didn't give us a name, try the in-memory contacts cache (synchronous, instant)
        if (!callerName && callerNumber && callerNumber !== 'Unknown') {
          const syncName = lookupContactNameSync(callerNumber);
          console.log('[INBOUND LOOKUP] callerNumber:', callerNumber, 'cache size:', contactsCacheRef.current.length, 'cache entries:', JSON.stringify(contactsCacheRef.current), 'syncName:', syncName);
          if (syncName) {
            callerName = syncName;
            console.log('Contact name resolved from cache:', syncName);
          }
        }

        console.log('Resolved caller number:', callerNumber);
        console.log('Resolved caller name:', callerName);

        // Store in ref so event listeners can access it without depending on React state
        incomingNumberRef.current = callerNumber;
        callSavedRef.current = false;

        // Set state immediately with whatever name we have
        setCallState({
          status: 'ringing',
          direction: 'inbound',
          phoneNumber: callerNumber,
          callerName: callerName,
          duration: 0,
          isMuted: false,
          isOnHold: false,
          startTime: null,
        });

        // If no caller name from SIP, look up in contacts (async, updates state when found)
        console.log('[CONTACT LOOKUP] Will look up?', !callerName, 'callerNumber:', callerNumber);
        if (!callerName && callerNumber && callerNumber !== 'Unknown') {
          const lookupDigits = callerNumber.replace(/[^0-9]/g, '');
          console.log('[CONTACT LOOKUP] Looking up digits:', lookupDigits);
          lookupContactName(callerNumber).then(name => {
            console.log('[CONTACT LOOKUP] Result:', name);
            if (name) {
              console.log('Contact lookup found name:', name);
              // Match by digits-only since SDK state events may change +/- prefix on phoneNumber
              setCallState(prev => {
                const prevDigits = (prev.phoneNumber || '').replace(/[^0-9]/g, '');
                console.log('[CONTACT LOOKUP] State update check. prevDigits:', prevDigits, 'lookupDigits:', lookupDigits);
                return prevDigits === lookupDigits ? { ...prev, callerName: name } : prev;
              });
            }
          }).catch(e => console.log('[CONTACT LOOKUP] Error:', e));
        }

        setupCallEventListeners(call);

        // Show full-screen incoming call notification (works on lock screen)
        if (Platform.OS === 'android') {
          const callerDisplay = callerName || callerNumber;
          try {
            await notifee.displayNotification({
              id: 'incoming-call',
              title: 'Incoming Call',
              body: callerDisplay,
              android: {
                channelId: 'incoming-calls',
                category: AndroidCategory.CALL,
                importance: AndroidImportance.HIGH,
                visibility: AndroidVisibility.PUBLIC,

                ongoing: true,
                autoCancel: false,
                fullScreenAction: {
                  id: 'default',
                  launchActivity: 'com.greencaller.app.MainActivity',
                },
                pressAction: {
                  id: 'default',
                  launchActivity: 'com.greencaller.app.MainActivity',
                },
              },
            });
          } catch (e) {
            console.error('Failed to display incoming call notification:', e);
          }
        }
        } catch (e) {
          console.error('Error in incoming call handler:', e);
        }
      });

      await clientRef.current.connect();
      console.log('Telnyx client connected');

      setIsInitialized(true);
    } catch (error) {
      console.error('Failed to initialize Telnyx:', error);
      setConnectionStatus('error');
      setIsInitialized(true);
    } finally {
      isInitializingRef.current = false;
    }
  };

  const registerForPushNotificationsAsync = async () => {
    if (!Device.isDevice) {
      console.log('Must use physical device for Push Notifications');
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for push notification!');
      return null;
    }

    try {
      const token = (await Notifications.getDevicePushTokenAsync()).data;
      console.log('Push Device Token:', token);
      return token;
    } catch (e) {
      console.error('Error fetching push token:', e);
      return null;
    }
  };

  // Helper to save call history — caller (useEffect) is responsible for guarding via callSavedRef
  const saveCallToHistory = (currentState: CallState) => {
    // Use the ref for inbound number since React state may not be committed yet
    const phoneNumber = currentState.phoneNumber && currentState.phoneNumber !== 'Unknown'
      ? currentState.phoneNumber
      : incomingNumberRef.current || currentState.phoneNumber;

    if (!user || !phoneNumber) return;

    const saveAsync = async () => {
      try {
        const supabase = getSupabaseClient();
        if (supabase) {
          const callDuration = currentState.startTime
            ? Math.floor((Date.now() - currentState.startTime.getTime()) / 1000)
            : 0;

          // Missed = inbound calls that were never answered
          // Completed = everything else (answered calls, or outbound calls the user cancelled)
          const status = currentState.status === 'connected' || callDuration > 0
            ? 'completed'
            : currentState.direction === 'inbound' ? 'missed' : 'completed';

          // For outbound: from_number is user's number, to_number is dialed number
          // For inbound: from_number is caller, to_number is user's number
          const isOutbound = currentState.direction === 'outbound';
          const insertData: Record<string, any> = {
            user_id: user.id,
            from_number: isOutbound ? (callerIdNumber || '') : phoneNumber,
            to_number: isOutbound ? phoneNumber : (callerIdNumber || ''),
            direction: currentState.direction || 'outbound',
            status: status,
            duration: callDuration,
            created_at: new Date().toISOString(),
          };
          if (currentState.callerName) {
            insertData.caller_name = currentState.callerName;
          }
          console.log('Saving call to history:', insertData);

          // For outbound calls, update the preliminary record created at call start.
          // For inbound calls, insert a new record.
          if (isOutbound && outboundRecordIdRef.current) {
            const { error } = await supabase
              .from('call_history')
              .update({ status, duration: callDuration })
              .eq('id', outboundRecordIdRef.current);

            if (error) {
              console.error('Supabase update error:', error.message, error.details, error.hint);
            } else {
              console.log('Outbound call record updated successfully, id:', outboundRecordIdRef.current);
            }

            // Also clean up any webhook-created inbound duplicates for this call
            const twoMinutesAgo = new Date(Date.now() - 120000).toISOString();
            const { data: dupes } = await supabase
              .from('call_history')
              .select('id')
              .eq('user_id', user.id)
              .neq('id', outboundRecordIdRef.current)
              .neq('direction', 'outbound')
              .gte('created_at', twoMinutesAgo);

            if (dupes && dupes.length > 0) {
              const dupeIds = dupes.map((d: any) => d.id);
              console.log('[CLEANUP] Removing', dupeIds.length, 'webhook-created dupes for outbound call');
              await supabase.from('call_history').delete().in('id', dupeIds);
            }

            outboundRecordIdRef.current = null;
          } else {
            // For inbound calls, the webhook already created a record — find and update it
            // instead of inserting a duplicate.
            let didUpdate = false;
            if (!isOutbound) {
              const twoMinutesAgo = new Date(Date.now() - 120000).toISOString();
              const { data: existing } = await supabase
                .from('call_history')
                .select('id')
                .eq('user_id', user.id)
                .eq('direction', 'inbound')
                .gte('created_at', twoMinutesAgo)
                .not('call_sid', 'is', null)
                .order('created_at', { ascending: false })
                .limit(1);

              if (existing && existing.length > 0) {
                const { error } = await supabase
                  .from('call_history')
                  .update({ status, duration: callDuration })
                  .eq('id', existing[0].id);

                if (error) {
                  console.error('Supabase inbound update error:', error.message);
                } else {
                  console.log('Updated existing webhook record for inbound call, id:', existing[0].id);
                  didUpdate = true;
                }
              }
            }

            if (!didUpdate) {
              const { error } = await supabase.from('call_history').insert(insertData);

              if (error) {
                console.error('Supabase insert error:', error.message, error.details, error.hint);
              } else {
                console.log('Call saved to history successfully');
              }
            }
          }
        }
      } catch (error) {
        console.error('Failed to save call history:', error);
      }
    };
    saveAsync();
  };

  const setupCallEventListeners = (call: any) => {
    // Helper: ensure phoneNumber is never lost during state transitions
    const ensurePhone = (prev: CallState) =>
      prev.phoneNumber && prev.phoneNumber !== 'Unknown' && prev.phoneNumber !== ''
        ? prev.phoneNumber
        : incomingNumberRef.current || prev.phoneNumber;

    // Helper: try to extract caller number from call object (may be populated later by SDK)
    const extractCallerFromCall = (callObj: any) => {
      const c = callObj || call;
      // Log everything to find the caller number
      try {
        const allKeys: string[] = [];
        for (const key in c) { allKeys.push(key); }
        console.log('Call object all keys (for..in):', allKeys.join(', '));
        console.log('Call object options now:', JSON.stringify(c?.options, null, 2));
        // Check common SIP/Telnyx fields
        const candidates = [
          c?.options?.remoteCallerNumber,
          c?.options?.remoteCallerName,
          c?.options?.callerIdNumber,
          c?.options?.caller_id_number,
          c?.options?.from,
          c?.options?.from_number,
          c?.options?.caller_number,
          c?.options?.remote_caller_id_number,
          c?.remoteCallerNumber,
          c?.callerIdNumber,
          c?.caller_id_number,
          c?.from,
          c?.number,
          c?.invite?.from,
          c?.headers?.from,
          c?.sipHeaders?.from,
        ];
        console.log('Caller candidates:', candidates);
      } catch (e) {
        console.log('Error dumping call object:', e);
      }

      return (
        c?.options?.remoteCallerNumber ||
        c?.options?.callerIdNumber ||
        c?.options?.caller_id_number ||
        c?.options?.from ||
        c?.options?.from_number ||
        c?.options?.caller_number ||
        c?.remoteCallerNumber ||
        c?.callerIdNumber ||
        c?.caller_id_number ||
        c?.from ||
        c?.number ||
        null
      );
    };

    // Listen for state changes
    call.on('telnyx.call.state', (callObj: any, state: string) => {
      console.log('Call state changed:', state);

      switch (state) {
        case 'ringing':
        case 'trying':
        case 'requesting':
        case 'early': {
          // SDK may populate caller info after initial invite — check again
          // Only update phoneNumber for inbound calls; for outbound, the dialed number is already set
          const lateNumber = extractCallerFromCall(callObj);
          if (lateNumber) {
            console.log('Found caller number on state event:', lateNumber);
            incomingNumberRef.current = lateNumber;
          }
          setCallState(prev => {
            if (prev.direction === 'outbound') {
              // Don't overwrite the dialed number for outbound calls
              return { ...prev, status: 'ringing', phoneNumber: ensurePhone(prev) };
            }
            return {
              ...prev,
              status: 'ringing',
              phoneNumber: lateNumber || ensurePhone(prev),
            };
          });
          break;
        }
        case 'active':
          setCallState(prev => {
            if (prev.status !== 'connected') {
              return { ...prev, status: 'connected', startTime: new Date(), phoneNumber: ensurePhone(prev) };
            }
            return prev;
          });
          break;
        case 'held':
          setCallState(prev => ({ ...prev, status: 'on_hold', isOnHold: true, phoneNumber: ensurePhone(prev) }));
          break;
        case 'hangup':
        case 'destroy':
        case 'ended':
          console.log('[STATE] SDK fired:', state, '| callSavedRef:', callSavedRef.current, '| endCallCalled:', endCallCalledRef.current);
          setCallState(prev => {
            console.log('[STATE] updater prev.status:', prev.status);
            if (prev.status === 'ended' || prev.status === 'idle') return prev;
            return { ...prev, status: 'ended', phoneNumber: ensurePhone(prev) };
          });
          activeCallRef.current = null;
          // Only schedule idle reset if endCall didn't already handle it
          // (endCall has its own timeout — avoid double reset which can cause duplicate saves)
          if (!endCallCalledRef.current) {
            setTimeout(() => {
              setCallState(prev => {
                if (prev.status === 'idle') return prev;
                return initialCallState;
              });
            }, 500);
          }
          break;
      }
    });

    // Listen for the answered event (when recipient picks up)
    call.on('telnyx.call.answered', () => {
      console.log('Call answered by remote party');
      setCallState(prev => {
        if (prev.status !== 'connected') {
          return { ...prev, status: 'connected', startTime: new Date(), phoneNumber: ensurePhone(prev) };
        }
        return prev;
      });
    });
  };

  // Save call history exactly once when status transitions to 'ended'
  useEffect(() => {
    console.log('[SAVE GUARD] useEffect fired. status:', callState.status, 'callSavedRef:', callSavedRef.current, 'lastSaveAge:', Date.now() - lastSaveTimeRef.current);
    if (callState.status === 'ended' && !callSavedRef.current) {
      // Timestamp guard: prevent duplicate saves within 10 seconds
      const now = Date.now();
      if (now - lastSaveTimeRef.current < 10000) {
        console.log('[SAVE GUARD] Blocked duplicate save (within 10s of last save)');
        callSavedRef.current = true;
        return;
      }
      callSavedRef.current = true;
      lastSaveTimeRef.current = now;
      // Use incomingNumberRef as fallback for inbound calls
      const phoneNumber =
        callState.phoneNumber && callState.phoneNumber !== 'Unknown' && callState.phoneNumber !== ''
          ? callState.phoneNumber
          : incomingNumberRef.current || callState.phoneNumber;
      console.log('[SAVE] Saving call history. phoneNumber:', phoneNumber, 'direction:', callState.direction);
      saveCallToHistory({ ...callState, phoneNumber });
    }
  }, [callState.status]);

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
    callSavedRef.current = false;
    endCallCalledRef.current = false;
    incomingNumberRef.current = '';
    currentCallIdRef.current = null;
    outboundRecordIdRef.current = null;

    // Try sync lookup first
    const resolvedName = callerName || lookupContactNameSync(phoneNumber);

    setCallState({
      status: 'connecting',
      direction: 'outbound',
      phoneNumber,
      callerName: resolvedName,
      duration: 0,
      isMuted: false,
      isOnHold: false,
      startTime: null,
    });

    // Fall back to async lookup if cache missed
    if (!resolvedName) {
      const lookupDigits = phoneNumber.replace(/[^0-9]/g, '');
      lookupContactName(phoneNumber).then(name => {
        if (name) {
          console.log('Outbound contact lookup found name:', name);
          setCallState(prev => {
            const prevDigits = (prev.phoneNumber || '').replace(/[^0-9]/g, '');
            return prevDigits === lookupDigits ? { ...prev, callerName: name } : prev;
          });
        }
      });
    }

    // Insert a preliminary outbound record immediately so the webhook can detect it
    // and skip creating a duplicate inbound record for the callback leg.
    try {
      const supabase = getSupabaseClient();
      if (supabase && user) {
        const { data: inserted } = await supabase
          .from('call_history')
          .insert({
            user_id: user.id,
            from_number: callerIdNumber || '',
            to_number: phoneNumber,
            direction: 'outbound',
            status: 'connecting',
            duration: 0,
            created_at: new Date().toISOString(),
          })
          .select('id')
          .single();
        if (inserted?.id) {
          outboundRecordIdRef.current = inserted.id;
          console.log('Preliminary outbound record created:', inserted.id);
        }
      }
    } catch (e) {
      console.log('Failed to create preliminary outbound record:', e);
    }

    if (!telnyxAvailable) {
      console.log('Using simulated call (Telnyx not available)');
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'ringing' }));
      }, 1000);
      setTimeout(() => {
        setCallState(prev => ({ ...prev, status: 'connected', startTime: new Date() }));
      }, 3000);
      return;
    }

    // If not connected, try to reconnect before giving up
    if (!clientRef.current || connectionStatusRef.current !== 'connected') {
      console.log('Telnyx not connected (status:', connectionStatusRef.current, '), attempting to reconnect...');
      try {
        await initializeTelnyx();
        // Wait for the connection to establish (up to 10s)
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Connection timeout - Telnyx could not connect')), 10000);
          const check = setInterval(() => {
            if (connectionStatusRef.current === 'connected') {
              clearInterval(check);
              clearTimeout(timeout);
              resolve();
            } else if (connectionStatusRef.current === 'error') {
              clearInterval(check);
              clearTimeout(timeout);
              reject(new Error('Telnyx connection failed'));
            }
          }, 500);
        });
      } catch (e) {
        console.error('Failed to establish Telnyx connection:', e);
        setCallState(initialCallState);
        return;
      }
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
  }, [callerIdNumber, connectionStatus]);

  const incomingCall = useCallback((phoneNumber: string, callerName?: string) => {
    callSavedRef.current = false;
    endCallCalledRef.current = false;

    // Try sync lookup first
    let resolvedName = callerName || null;
    if (!resolvedName && phoneNumber && phoneNumber !== 'Unknown') {
      resolvedName = lookupContactNameSync(phoneNumber);
    }

    setCallState({
      status: 'ringing',
      direction: 'inbound',
      phoneNumber,
      callerName: resolvedName,
      duration: 0,
      isMuted: false,
      isOnHold: false,
      startTime: null,
    });

    // Fall back to async lookup if cache missed
    if (!resolvedName && phoneNumber && phoneNumber !== 'Unknown') {
      const lookupDigits = phoneNumber.replace(/[^0-9]/g, '');
      lookupContactName(phoneNumber).then(name => {
        if (name) {
          console.log('incomingCall contact lookup found name:', name);
          setCallState(prev => {
            const prevDigits = (prev.phoneNumber || '').replace(/[^0-9]/g, '');
            return prevDigits === lookupDigits ? { ...prev, callerName: name } : prev;
          });
        }
      });
    }
  }, [user]);

  const answerCall = useCallback(async () => {
    // Dismiss the incoming-call notification
    await notifee.cancelNotification('incoming-call');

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
    // Mark that endCall was called so SDK events don't schedule duplicate idle resets
    endCallCalledRef.current = true;

    // Dismiss the incoming-call notification
    await notifee.cancelNotification('incoming-call');

    if (activeCallRef.current) {
      try {
        await activeCallRef.current.hangup();
        // SDK will fire 'hangup'/'destroy' state event → sets status to 'ended'
      } catch (error) {
        console.error('Failed to end call:', error);
      }
      activeCallRef.current = null;
    }

    // Set ended status (may already be 'ended' from SDK event, guard prevents duplicate)
    setCallState(prev => {
      if (prev.status === 'ended' || prev.status === 'idle') return prev;
      return { ...prev, status: 'ended' };
    });

    // Single timeout to reset to idle
    setTimeout(() => {
      setCallState(prev => {
        if (prev.status === 'idle') return prev;
        return initialCallState;
      });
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

  const transferCall = useCallback(async (targetNumber: string) => {
    console.log('Initiating transfer to:', targetNumber);
    if (activeCallRef.current) {
      try {
        // Blind Transfer simulation
        // In real Telnyx SDK, this might be: await activeCallRef.current.transfer(targetNumber);
        console.log('Telnyx: Blind transfer command sent');
        endCall(); // Usually you end your leg of the call after transfer
      } catch (error) {
        console.error('Failed to transfer call:', error);
      }
    } else {
      console.log('Simulated Transfer: Call leg moved to', targetNumber);
      endCall();
    }
  }, [endCall]);

  const toggleRecord = useCallback(async () => {
    const call = activeCallRef.current;
    if (!call) return;

    const callId = call.telnyxCallControlId || call.callId;
    if (!callId) {
      console.log('No callId available for recording');
      return;
    }

    try {
      const supabase = getSupabaseClient();
      if (!supabase) return;

      const action = callState.isRecording ? 'stop' : 'start';
      console.log(`${action} recording for call:`, callId);

      const { data, error } = await supabase.functions.invoke('telnyx-record-call', {
        body: {
          action,
          callId,
          userId: user?.id,
          fromNumber: callState.direction === 'outbound' ? callerIdNumber : callState.phoneNumber,
          toNumber: callState.direction === 'outbound' ? callState.phoneNumber : callerIdNumber,
        },
      });

      if (error) {
        let detail = error.message;
        if (error.context && error.context instanceof Response) {
          try {
            const errorBody = await error.context.json();
            detail = errorBody.error || JSON.stringify(errorBody);
          } catch (_) {}
        }
        console.error(`Record ${action} error detail:`, detail);
        return;
      }
      console.log(`Recording ${action}:`, data);
      setCallState(prev => ({ ...prev, isRecording: !prev.isRecording }));
    } catch (error) {
      console.error('Failed to toggle recording:', error);
    }
  }, [callState.isRecording, callState.direction, callState.phoneNumber, user?.id, callerIdNumber]);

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
        toggleRecord,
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
