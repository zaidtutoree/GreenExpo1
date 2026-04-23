import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { useCall } from '../contexts/CallContext';
import { colors, spacing, borderRadius } from '../lib/theme';

const { width } = Dimensions.get('window');

export default function IncomingCallModal() {
  const { callState, answerCall, endCall } = useCall();
  const soundRef = useRef<Audio.Sound | null>(null);
  const vibrationInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const isVisible = callState.status === 'ringing' && callState.direction === 'inbound';

  useEffect(() => {
    if (isVisible) {
      console.log('IncomingCallModal visible — callerName:', callState.callerName, 'phoneNumber:', callState.phoneNumber);
      playRingtone();
      startVibration();
    } else {
      stopRingtone();
      stopVibration();
    }

    return () => {
      stopRingtone();
      stopVibration();
    };
  }, [isVisible]);

  const playRingtone = async () => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: false,
      });

      const { sound } = await Audio.Sound.createAsync(
        require('../assets/sounds/ringtone.mp3'),
        { isLooping: true, volume: 1.0 }
      );
      soundRef.current = sound;
      await sound.playAsync();
    } catch (error) {
      console.log('Ringtone playback error (file may be missing):', error);
    }
  };

  const stopRingtone = async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
      } catch (e) {}
      soundRef.current = null;
    }
  };

  const startVibration = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    vibrationInterval.current = setInterval(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }, 2000);
  };

  const stopVibration = () => {
    if (vibrationInterval.current) {
      clearInterval(vibrationInterval.current);
      vibrationInterval.current = null;
    }
  };

  const handleAccept = async () => {
    await stopRingtone();
    stopVibration();
    answerCall();
    router.push('/call-screen');
  };

  const handleDecline = async () => {
    await stopRingtone();
    stopVibration();
    endCall();
  };

  return (
    <Modal visible={isVisible} animationType="slide" transparent={false}>
      <View style={styles.container}>
        <View style={styles.callerInfo}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarText}>
              {callState.callerName
                ? callState.callerName.slice(0, 2).toUpperCase()
                : callState.phoneNumber
                  ? callState.phoneNumber.slice(-2)
                  : '?'}
            </Text>
          </View>
          <Text style={styles.callerName}>
            {callState.callerName || callState.phoneNumber || 'Unknown Caller'}
          </Text>
          {callState.callerName ? (
            <Text style={styles.phoneNumber}>
              {callState.phoneNumber || 'Unknown Number'}
            </Text>
          ) : null}
          <Text style={styles.statusLabel}>Incoming Call</Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.declineButton} onPress={handleDecline}>
            <Ionicons
              name="call"
              size={32}
              color={colors.white}
              style={{ transform: [{ rotate: '135deg' }] }}
            />
            <Text style={styles.actionLabel}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.acceptButton} onPress={handleAccept}>
            <Ionicons name="call" size={32} color={colors.white} />
            <Text style={styles.actionLabel}>Accept</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
    paddingVertical: 80,
    paddingHorizontal: spacing.xxl,
  },
  callerInfo: {
    alignItems: 'center',
    paddingTop: 40,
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
  phoneNumber: {
    fontSize: 18,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.6)',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  statusLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
    marginTop: spacing.lg,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  declineButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.error,
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
