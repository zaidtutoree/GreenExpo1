import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Platform, StatusBar, Modal, FlatList, ActivityIndicator, Animated, NativeModules } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCall } from '../contexts/CallContext';
import { colors, spacing, fontSize, borderRadius } from '../lib/theme';
import { useKeepAwake } from 'expo-keep-awake';
import { getSupabaseClient } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

let InCallManager: any = null;
let inCallManagerAvailable = false;
try {
  const mod = require('react-native-incall-manager');
  InCallManager = mod.default || mod;
  if (InCallManager && (typeof InCallManager.start === 'function' || InCallManager.default?.start)) {
    inCallManagerAvailable = true;
  }
} catch (e) {
  console.log('InCallManager not available');
}


const { width, height } = Dimensions.get('window');

const dialpadButtons = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['*', '0', '#']];

export default function CallScreen() {
  const { user } = useAuth();
  const { callState, endCall, toggleMute, toggleHold, sendDTMF, transferCall, toggleRecord } = useCall();
  const [showKeypad, setShowKeypad] = useState(false);
  const [hasBeenActive, setHasBeenActive] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [accountType, setAccountType] = useState<string | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [contacts, setContacts] = useState<any[]>([]);
  const [fetchingContacts, setFetchingContacts] = useState(false);
  const [showUpgradeHint, setShowUpgradeHint] = useState(false);
  const upgradeOpacity = useRef(new Animated.Value(0)).current;

  useKeepAwake();

  useEffect(() => {
    if (user) {
      fetchAccountType();
    }
  }, [user]);

  const fetchAccountType = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data } = await supabase.from('profiles').select('account_type').eq('id', user.id).single();
      if (data) setAccountType(data.account_type);
    } catch (e) { }
  };

  const fetchContacts = async () => {
    setFetchingContacts(true);
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data: profile } = await supabase.from('profiles').select('company_name').eq('id', user.id).single();
      if (profile?.company_name) {
        const { data: team } = await supabase
          .from('profiles')
          .select('id, full_name, email')
          .eq('company_name', profile.company_name)
          .neq('id', user.id);

        if (team) {
          const ids = team.map(t => t.id);
          const { data: phones } = await supabase.from('phone_numbers').select('phone_number, assigned_to').in('assigned_to', ids).eq('is_active', true);

          const phoneMap: Record<string, string> = {};
          phones?.forEach(p => { if (p.assigned_to) phoneMap[p.assigned_to] = p.phone_number; });

          setContacts(team.filter(t => phoneMap[t.id]).map(t => ({
            id: t.id,
            name: t.full_name,
            phone: phoneMap[t.id]
          })));
        }
      }
    } catch (e) { } finally {
      setFetchingContacts(false);
    }
  };

  const handleOpenTransfer = () => {
    setShowTransferModal(true);
    fetchContacts();
  };

  const handleTransfer = (targetNumber: string) => {
    transferCall(targetNumber);
    setShowTransferModal(false);
    // Optionally end call or stay in screen depending on transfer type
  };

  // Start/stop InCallManager based on call status
  useEffect(() => {
    if (!inCallManagerAvailable || Platform.OS === 'web') return;

    const isInCall = ['connecting', 'ringing', 'connected', 'on_hold'].includes(callState.status);
    if (isInCall) {
      try { InCallManager.start({ media: 'audio' }); } catch (e) { }
      try { InCallManager.setKeepScreenOn(true); } catch (e) { }
    }

    return () => {
      if (callState.status === 'idle' || callState.status === 'ended') {
        try { InCallManager.stop(); } catch (e) { }
      }
    };
  }, [callState.status]);

  useEffect(() => {
    if (callState.status !== 'idle') setHasBeenActive(true);
    if (hasBeenActive && callState.status === 'idle') router.back();
  }, [callState.status, hasBeenActive]);

  const toggleSpeaker = async () => {
    const newState = !isSpeakerOn;
    setIsSpeakerOn(newState);

    if (Platform.OS === 'web') return;

    try {
      const { AudioRouteModule } = NativeModules;
      if (AudioRouteModule) {
        const result = await AudioRouteModule.setSpeaker(newState);
        console.log('AudioRouteModule.setSpeaker:', newState ? 'ON' : 'OFF', 'result:', result);
      } else {
        console.log('AudioRouteModule not available, falling back to InCallManager');
        if (inCallManagerAvailable && InCallManager) {
          InCallManager.setSpeakerphoneOn(newState);
          console.log('InCallManager speaker set to:', newState ? 'ON' : 'OFF');
        }
      }
    } catch (e) {
      console.log('Speaker toggle failed:', e);
    }
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusText = (): string => {
    switch (callState.status) {
      case 'connecting': return 'Connecting...';
      case 'ringing': return callState.direction === 'inbound' ? 'Incoming Call' : 'Ringing...';
      case 'connected': return formatDuration(callState.duration);
      case 'on_hold': return 'On Hold';
      case 'ended': return 'Call Ended';
      default: return '';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="light-content" />
      <View style={styles.content}>
        {/* Stark Header Area */}
        <View style={styles.callerInfo}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarText}>
              {callState.callerName ? callState.callerName.slice(0, 2).toUpperCase() : (callState.phoneNumber ? '?' : '')}
            </Text>
          </View>
          <Text style={styles.callerName}>
            {callState.callerName || callState.phoneNumber || 'Unknown'}
          </Text>
          <Text style={styles.statusText}>{getStatusText()}</Text>
        </View>

        {showKeypad ? (
          <View style={styles.keypadContainer}>
            {dialpadButtons.map((row, i) => (
              <View key={i} style={styles.keypadRow}>
                {row.map((digit) => (
                  <TouchableOpacity key={digit} style={styles.keypadButton} onPress={() => sendDTMF(digit)}>
                    <Text style={styles.keypadDigit}>{digit}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ))}
            <TouchableOpacity onPress={() => setShowKeypad(false)} style={styles.hideKeypad}>
              <Text style={styles.hideText}>Hide Keypad</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.controlsGrid}>
            <View style={styles.controlRow}>
              <TouchableOpacity onPress={toggleMute} style={[styles.controlBtn, callState.isMuted && styles.activeControl]}>
                <Ionicons name={callState.isMuted ? 'mic-off' : 'mic'} size={28} color={colors.white} />
                <Text style={styles.controlLabel}>{callState.isMuted ? 'Unmute' : 'Mute'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowKeypad(true)} style={styles.controlBtn}>
                <Ionicons name="keypad" size={28} color={colors.white} />
                <Text style={styles.controlLabel}>Keypad</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={toggleSpeaker} style={[styles.controlBtn, isSpeakerOn && styles.activeControl]}>
                <Ionicons name="volume-high" size={28} color={colors.white} />
                <Text style={styles.controlLabel}>Speaker</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.controlRow}>
              <TouchableOpacity onPress={toggleHold} style={[styles.controlBtn, callState.isOnHold && styles.activeControl]}>
                <Ionicons name="pause" size={28} color={colors.white} />
                <Text style={styles.controlLabel}>{callState.isOnHold ? 'Resume' : 'Hold'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  if (accountType === 'basic') {
                    setShowUpgradeHint(true);
                    Animated.sequence([
                      Animated.timing(upgradeOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
                      Animated.delay(2000),
                      Animated.timing(upgradeOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
                    ]).start(() => setShowUpgradeHint(false));
                  } else {
                    toggleRecord();
                  }
                }}
                style={[styles.controlBtn, callState.isRecording && styles.recordingControl]}
              >
                <Ionicons name={callState.isRecording ? 'radio-button-on' : 'radio-button-off'} size={28} color={callState.isRecording ? '#FF3B30' : colors.white} />
                <Text style={[styles.controlLabel, callState.isRecording && styles.recordingLabel]}>{callState.isRecording ? 'Stop Rec' : 'Record'}</Text>
              </TouchableOpacity>

              {/* Enterprise Only Transfer Button */}
              {accountType === 'enterprise' ? (
                <TouchableOpacity onPress={handleOpenTransfer} style={styles.controlBtn}>
                  <Ionicons name="swap-horizontal" size={28} color={colors.white} />
                  <Text style={styles.controlLabel}>Transfer</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.controlBtnPlaceholder} />
              )}
            </View>
          </View>
        )}

        {/* Upgrade Hint */}
        {showUpgradeHint && (
          <Animated.View style={[styles.upgradeHint, { opacity: upgradeOpacity }]}>
            <Ionicons name="lock-closed" size={14} color="#F59E0B" />
            <Text style={styles.upgradeHintText}>Upgrade to Premium to record calls</Text>
          </Animated.View>
        )}

        {/* Global End Call Button */}
        <View style={styles.footer}>
          <TouchableOpacity onPress={endCall} style={styles.endCallButton}>
            <Ionicons name="call" size={32} color={colors.white} style={styles.endCallIcon} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Transfer Modal */}
      <Modal visible={showTransferModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Transfer to...</Text>
              <TouchableOpacity onPress={() => setShowTransferModal(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            {fetchingContacts ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
            ) : (
              <FlatList
                data={contacts}
                keyExtractor={item => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.contactItem} onPress={() => handleTransfer(item.phone)}>
                    <View style={styles.contactAvatar}>
                      <Text style={styles.contactAvatarText}>{item.name[0]}</Text>
                    </View>
                    <View>
                      <Text style={styles.contactNameItem}>{item.name}</Text>
                      <Text style={styles.contactPhoneItem}>{item.phone}</Text>
                    </View>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>No contacts found in your team</Text>
                }
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xxl,
    justifyContent: 'space-between',
    paddingBottom: spacing['4xl'],
  },
  callerInfo: {
    alignItems: 'center',
    paddingTop: 60,
  },
  avatarLarge: {
    width: 100,
    height: 100,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.white,
  },
  callerName: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: -1,
    textAlign: 'center',
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
    marginTop: spacing.sm,
    letterSpacing: 0.5,
  },
  controlsGrid: {
    gap: spacing.xxl,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  controlBtn: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    gap: 4,
  },
  controlBtnPlaceholder: {
    width: 80,
    height: 80,
  },
  activeControl: {
    backgroundColor: colors.primary,
  },
  recordingControl: {
    backgroundColor: 'rgba(255, 59, 48, 0.2)',
  },
  recordingLabel: {
    color: '#FF3B30',
  },
  upgradeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignSelf: 'center',
  },
  upgradeHintText: {
    color: '#F59E0B',
    fontSize: 13,
    fontWeight: '600',
  },
  controlLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  keypadContainer: {
    gap: spacing.md,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  keypadButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  keypadDigit: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.white,
  },
  hideKeypad: {
    alignItems: 'center',
    marginTop: spacing.md,
  },
  hideText: {
    color: colors.white,
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
  },
  endCallButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FF3B30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1A1A1A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: height * 0.7,
    padding: 25,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFF',
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  contactAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  contactAvatarText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  contactNameItem: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  contactPhoneItem: {
    color: '#888',
    fontSize: 14,
  },
  emptyText: {
    color: '#888',
    textAlign: 'center',
    marginTop: 40,
  }
});
