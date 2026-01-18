import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCall } from '../../contexts/CallContext';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';

const { width } = Dimensions.get('window');
const BUTTON_SIZE = Math.min((width - spacing.lg * 2 - spacing.md * 2) / 3, 80);

const dialPadButtons = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

export default function DialpadScreen() {
  const [number, setNumber] = useState('');
  const { startCall } = useCall();

  const handleDigit = (digit: string) => {
    if (number.length < 15) setNumber(prev => prev + digit);
  };

  const handleLongPress = (digit: string, letters: string) => {
    if (digit === '0' && letters === '+') {
      setNumber(prev => prev.slice(0, -1) + '+');
    }
  };

  const handleDelete = () => setNumber(prev => prev.slice(0, -1));
  const handleClear = () => setNumber('');

  const handleCall = () => {
    if (!number || number.length < 3) {
      Alert.alert('Invalid Number', 'Please enter a valid phone number');
      return;
    }
    
    // Format number to E.164 format for Telnyx
    let formattedNumber = number;
    if (number.startsWith('0') && !number.startsWith('00')) {
      // UK number starting with 0, convert to +44
      formattedNumber = '+44' + number.substring(1);
    } else if (!number.startsWith('+')) {
      // Add + if missing
      formattedNumber = '+' + number;
    }
    
    console.log('Dialing formatted number:', formattedNumber);
    startCall(formattedNumber);
    router.push('/call-screen');
    setNumber('');
  };

  const formatNumber = (num: string) => {
    if (num.includes('*') || num.includes('#')) {
      return num;
    }
    const clean = num.replace(/[^\d+]/g, '');
    if (clean.startsWith('+')) {
      const rest = clean.slice(1);
      if (rest.length <= 2) return clean;
      if (rest.length <= 5) return `+${rest.slice(0, 2)} ${rest.slice(2)}`;
      if (rest.length <= 8) return `+${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
      return `+${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5, 8)} ${rest.slice(8)}`;
    }
    if (clean.length <= 4) return clean;
    if (clean.length <= 7) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
    if (clean.length <= 11) return `${clean.slice(0, 4)} ${clean.slice(4, 7)} ${clean.slice(7)}`;
    return `${clean.slice(0, 4)} ${clean.slice(4, 7)} ${clean.slice(7, 11)} ${clean.slice(11)}`;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.displayContainer}>
          {number ? (
            <Text style={styles.numberDisplay} numberOfLines={1} adjustsFontSizeToFit>
              {formatNumber(number)}
            </Text>
          ) : (
            <Text style={styles.placeholder}>Enter phone number</Text>
          )}
          {number.length > 0 && (
            <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.dialpad}>
          {[0, 1, 2, 3].map(row => (
            <View key={row} style={styles.dialpadRow}>
              {dialPadButtons.slice(row * 3, row * 3 + 3).map(btn => (
                <TouchableOpacity
                  key={btn.digit}
                  style={styles.dialButton}
                  onPress={() => handleDigit(btn.digit)}
                  onLongPress={() => handleLongPress(btn.digit, btn.letters)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.digitText}>{btn.digit}</Text>
                  {btn.letters ? (
                    <Text style={styles.lettersText}>{btn.letters}</Text>
                  ) : (
                    <View style={styles.lettersPlaceholder} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>

        <View style={styles.actionRow}>
          <View style={styles.actionPlaceholder} />
          
          <TouchableOpacity
            style={[styles.callButton, !number && styles.callButtonDisabled]}
            onPress={handleCall}
            disabled={!number}
            activeOpacity={0.8}
          >
            <Ionicons name="call" size={28} color={colors.white} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            onLongPress={handleClear}
            disabled={!number}
          >
            {number ? (
              <Ionicons name="backspace-outline" size={28} color={colors.textSecondary} />
            ) : (
              <View style={styles.actionPlaceholder} />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
    justifyContent: 'flex-end',
  },
  displayContainer: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing['2xl'],
    paddingHorizontal: spacing.lg,
  },
  numberDisplay: {
    fontSize: fontSize['4xl'],
    fontWeight: '300',
    color: colors.text,
    letterSpacing: 2,
    textAlign: 'center',
  },
  placeholder: {
    fontSize: fontSize.xl,
    color: colors.textMuted,
  },
  clearBtn: {
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  clearText: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '500',
  },
  dialpad: {
    marginBottom: spacing['2xl'],
  },
  dialpadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: spacing.md,
    gap: spacing.lg,
  },
  dialButton: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  digitText: {
    fontSize: fontSize['2xl'],
    fontWeight: '400',
    color: colors.text,
  },
  lettersText: {
    fontSize: 9,
    color: colors.textSecondary,
    letterSpacing: 2,
    marginTop: 2,
    fontWeight: '500',
  },
  lettersPlaceholder: {
    height: 14,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing['3xl'],
  },
  actionPlaceholder: {
    width: 56,
    height: 56,
  },
  callButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.lg,
  },
  callButtonDisabled: {
    backgroundColor: colors.gray[300],
    ...shadows.sm,
  },
  deleteButton: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
