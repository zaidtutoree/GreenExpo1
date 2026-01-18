import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCall } from '../contexts/CallContext';
import { colors, spacing, fontSize, borderRadius } from '../lib/theme';
import { useKeepAwake } from 'expo-keep-awake';

let InCallManager: any = null;
let inCallManagerAvailable = false;
try {
  InCallManager = require('react-native-incall-manager').default;
  if (InCallManager && typeof InCallManager.start === 'function') {
    inCallManagerAvailable = true;
  }
} catch (e) {
  console.log('InCallManager not available');
}

const { width } = Dimensions.get('window');

const dialpadButtons = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

const dialpadSubtext: { [key: string]: string } = {
  '1': '',
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
  '*': '',
  '0': '+',
  '#': '',
};

export default function CallScreen() {
  const { callState, endCall, toggleMute, toggleHold, sendDTMF } = useCall();
  const [showKeypad, setShowKeypad] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [hasBeenActive, setHasBeenActive] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);

  useKeepAwake();

  useEffect(() => {
    if (inCallManagerAvailable && Platform.OS !== 'web') {
      try {
        if (callState.status === 'connected' || callState.status === 'on_hold') {
          InCallManager.start({ media: 'audio' });
          InCallManager.setKeepScreenOn(true);
          InCallManager.setForceSpeakerphoneOn(isSpeakerOn);
          InCallManager.turnScreenOn();
          if (!isSpeakerOn) {
            InCallManager.setProximitySensorEnabled(true);
          } else {
            InCallManager.setProximitySensorEnabled(false);
          }
        }
      } catch (error) {
        console.log('InCallManager error (non-fatal):', error);
      }
      return () => {
        try {
          if (callState.status === 'idle' || callState.status === 'ended') {
            InCallManager.setProximitySensorEnabled(false);
            InCallManager.stop();
          }
        } catch (error) {
          console.log('InCallManager stop error (non-fatal):', error);
        }
      };
    }
  }, [callState.status, isSpeakerOn]);

  useEffect(() => {
    if (callState.status !== 'idle') {
      setHasBeenActive(true);
    }
    if (hasBeenActive && callState.status === 'idle') {
      router.back();
    }
  }, [callState.status, hasBeenActive]);

  const toggleSpeaker = () => {
    const newState = !isSpeakerOn;
    setIsSpeakerOn(newState);
    if (inCallManagerAvailable && Platform.OS !== 'web') {
      try {
        InCallManager.setForceSpeakerphoneOn(newState);
      } catch (error) {
        console.log('Speaker toggle error (non-fatal):', error);
      }
    }
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string): string => {
    if (!phone) return '';
    if (phone.startsWith('+44')) {
      const cleaned = phone.replace('+44', '0');
      if (cleaned.length === 11) {
        return `${cleaned.slice(0, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8)}`;
      }
    }
    return phone;
  };

  const getStatusText = (): string => {
    switch (callState.status) {
      case 'connecting':
        return 'Connecting...';
      case 'ringing':
        return callState.direction === 'inbound' ? 'Incoming Call' : 'Ringing...';
      case 'connected':
        return formatDuration(callState.duration);
      case 'on_hold':
        return 'On Hold';
      case 'ended':
        return 'Call Ended';
      default:
        return '';
    }
  };

  const handleKeypadPress = (digit: string) => {
    sendDTMF(digit);
  };

  const handleEndCall = () => {
    endCall();
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.callerInfo}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarText}>
              {callState.callerName
                ? callState.callerName.slice(0, 2).toUpperCase()
                : callState.phoneNumber.slice(-2)}
            </Text>
          </View>
          <Text style={styles.callerName}>
            {callState.callerName || formatPhoneNumber(callState.phoneNumber)}
          </Text>
          <Text style={styles.callerNumber}>
            {callState.callerName ? formatPhoneNumber(callState.phoneNumber) : ''}
          </Text>
          <View style={styles.statusBadge}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    callState.status === 'connected'
                      ? colors.primary
                      : callState.status === 'on_hold'
                      ? '#f59e0b'
                      : colors.textMuted,
                },
              ]}
            />
            <Text style={styles.statusText}>{getStatusText()}</Text>
          </View>
        </View>

        {showKeypad ? (
          <View style={styles.keypadContainer}>
            <View style={styles.keypad}>
              {dialpadButtons.map((row, rowIndex) => (
                <View key={rowIndex} style={styles.keypadRow}>
                  {row.map((digit) => (
                    <TouchableOpacity
                      key={digit}
                      style={styles.keypadButton}
                      onPress={() => handleKeypadPress(digit)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.keypadDigit}>{digit}</Text>
                      {dialpadSubtext[digit] && (
                        <Text style={styles.keypadSubtext}>{dialpadSubtext[digit]}</Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>
            <TouchableOpacity
              style={styles.hideKeypadButton}
              onPress={() => setShowKeypad(false)}
            >
              <Ionicons name="chevron-down" size={24} color={colors.text} />
              <Text style={styles.hideKeypadText}>Hide Keypad</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.controlsContainer}>
            <View style={styles.controlsRow}>
              <TouchableOpacity
                style={[styles.controlButton, callState.isMuted && styles.controlButtonActive]}
                onPress={toggleMute}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.controlIconWrapper,
                    callState.isMuted && styles.controlIconWrapperActive,
                  ]}
                >
                  <Ionicons
                    name={callState.isMuted ? 'mic-off' : 'mic'}
                    size={24}
                    color={callState.isMuted ? colors.white : colors.text}
                  />
                </View>
                <Text style={styles.controlLabel}>
                  {callState.isMuted ? 'Unmute' : 'Mute'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.controlButton}
                onPress={() => setShowKeypad(true)}
                activeOpacity={0.7}
              >
                <View style={styles.controlIconWrapper}>
                  <Ionicons name="keypad" size={24} color={colors.text} />
                </View>
                <Text style={styles.controlLabel}>Keypad</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.controlButton, isSpeakerOn && styles.controlButtonActive]}
                onPress={toggleSpeaker}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.controlIconWrapper,
                    isSpeakerOn && styles.controlIconWrapperActive,
                  ]}
                >
                  <Ionicons
                    name="volume-high"
                    size={24}
                    color={isSpeakerOn ? colors.white : colors.text}
                  />
                </View>
                <Text style={styles.controlLabel}>Speaker</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.controlsRow}>
              <TouchableOpacity
                style={[styles.controlButton, callState.isOnHold && styles.controlButtonActive]}
                onPress={toggleHold}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.controlIconWrapper,
                    callState.isOnHold && styles.controlIconWrapperActive,
                  ]}
                >
                  <Ionicons
                    name="pause"
                    size={24}
                    color={callState.isOnHold ? colors.white : colors.text}
                  />
                </View>
                <Text style={styles.controlLabel}>
                  {callState.isOnHold ? 'Resume' : 'Hold'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.controlButton}
                onPress={() => setShowTransfer(true)}
                activeOpacity={0.7}
              >
                <View style={styles.controlIconWrapper}>
                  <Ionicons name="swap-horizontal" size={24} color={colors.text} />
                </View>
                <Text style={styles.controlLabel}>Transfer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.controlButton}
                onPress={() => {}}
                activeOpacity={0.7}
              >
                <View style={styles.controlIconWrapper}>
                  <Ionicons name="add-circle-outline" size={24} color={colors.text} />
                </View>
                <Text style={styles.controlLabel}>Add Call</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.endCallContainer}>
          <TouchableOpacity
            style={styles.endCallButton}
            onPress={handleEndCall}
            activeOpacity={0.8}
          >
            <Ionicons name="call" size={32} color={colors.white} style={styles.endCallIcon} />
          </TouchableOpacity>
          <Text style={styles.endCallLabel}>End Call</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  callerInfo: {
    alignItems: 'center',
    paddingTop: spacing.xl,
  },
  avatarLarge: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarText: {
    fontSize: 36,
    fontWeight: '700',
    color: colors.white,
  },
  callerName: {
    fontSize: fontSize['2xl'],
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  callerNumber: {
    fontSize: fontSize.base,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    gap: spacing.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  controlsContainer: {
    gap: spacing.lg,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  controlButton: {
    alignItems: 'center',
    width: 80,
  },
  controlButtonActive: {},
  controlIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  controlIconWrapperActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  controlLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: '500',
  },
  keypadContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  keypad: {
    gap: spacing.md,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  keypadButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  keypadDigit: {
    fontSize: fontSize['2xl'],
    fontWeight: '600',
    color: colors.text,
  },
  keypadSubtext: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    letterSpacing: 2,
  },
  hideKeypadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  hideKeypadText: {
    fontSize: fontSize.sm,
    color: colors.text,
    fontWeight: '500',
  },
  endCallContainer: {
    alignItems: 'center',
    paddingBottom: spacing.lg,
  },
  endCallButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  endCallLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontWeight: '500',
  },
});
