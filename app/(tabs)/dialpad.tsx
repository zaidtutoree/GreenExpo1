import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Dimensions, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCall } from '../../contexts/CallContext';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';

const { width } = Dimensions.get('window');
const BUTTON_SIZE = Math.min((width - spacing.xxl * 2 - spacing.lg * 2) / 3, 80);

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

  const handleDelete = () => setNumber(prev => prev.slice(0, -1));
  const handleClear = () => setNumber('');

  const handleCall = () => {
    if (!number || number.length < 3) {
      Alert.alert('Required', 'Please enter a valid number');
      return;
    }
    let formattedNumber = number;
    if (number.startsWith('0') && !number.startsWith('00')) {
      formattedNumber = '+44' + number.substring(1);
    } else if (!number.startsWith('+')) {
      formattedNumber = '+' + number;
    }
    startCall(formattedNumber);
    router.push('/call-screen');
    setNumber('');
  };

  const formatNumber = (num: string) => {
    if (num.includes('*') || num.includes('#')) return num;
    const clean = num.replace(/[^\d+]/g, '');
    if (clean.startsWith('+')) {
      const rest = clean.slice(1);
      if (rest.length <= 2) return clean;
      if (rest.length <= 5) return `+${rest.slice(0, 2)} ${rest.slice(2)}`;
      return `+${rest.slice(0, 2)} ${rest.slice(2, 5)} ${rest.slice(5)}`;
    }
    if (clean.length <= 4) return clean;
    if (clean.length <= 7) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
    return `${clean.slice(0, 4)} ${clean.slice(4, 7)} ${clean.slice(7)}`;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.content}>
        {/* Massive Display Area */}
        <View style={styles.displayContainer}>
          {number ? (
            <Text style={styles.numberDisplay} numberOfLines={1} adjustsFontSizeToFit>
              {formatNumber(number)}
            </Text>
          ) : (
            <Text style={styles.placeholder}>Dial a number</Text>
          )}
        </View>

        {/* Ultra Clean Grid */}
        <View style={styles.dialpad}>
          {[0, 1, 2, 3].map(row => (
            <View key={row} style={styles.dialpadRow}>
              {dialPadButtons.slice(row * 3, row * 3 + 3).map(btn => (
                <TouchableOpacity
                  key={btn.digit}
                  style={styles.dialButton}
                  onPress={() => handleDigit(btn.digit)}
                  activeOpacity={0.5}
                >
                  <Text style={styles.digitText}>{btn.digit}</Text>
                  <Text style={styles.lettersText}>{btn.letters}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>

        {/* Action Bar */}
        <View style={styles.actionRow}>
          <View style={styles.actionPlaceholder} />

          <TouchableOpacity
            style={[styles.callButton, !number && { opacity: 0.1 }]}
            onPress={handleCall}
            disabled={!number}
            activeOpacity={0.8}
          >
            <Ionicons name="call" size={32} color={colors.textInverse} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            onLongPress={handleClear}
            disabled={!number}
          >
            {number ? (
              <Ionicons name="backspace-outline" size={28} color={colors.text} />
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
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xxl,
    justifyContent: 'space-around', // Equal vertical distribution
    paddingBottom: spacing['4xl'],
  },
  displayContainer: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  numberDisplay: {
    fontSize: 52,
    fontWeight: '300',
    color: colors.text,
    letterSpacing: -1.5,
    textAlign: 'center',
  },
  placeholder: {
    fontSize: fontSize.xl,
    fontWeight: '600',
    color: colors.textTeritary,
    letterSpacing: -0.5,
  },
  dialpad: {
    paddingHorizontal: spacing.lg,
  },
  dialpadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  dialButton: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: colors.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  digitText: {
    fontSize: 28,
    fontWeight: '500',
    color: colors.text,
  },
  lettersText: {
    fontSize: 10,
    color: colors.textTeritary,
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: 1,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  actionPlaceholder: {
    width: 56,
  },
  callButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.float,
  },
  deleteButton: {
    width: 56,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
