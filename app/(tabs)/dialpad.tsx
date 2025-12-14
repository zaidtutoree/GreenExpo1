import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';

const dialPadButtons = [
  { digit: '1', letters: '' }, { digit: '2', letters: 'ABC' }, { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' }, { digit: '5', letters: 'JKL' }, { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' }, { digit: '8', letters: 'TUV' }, { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' }, { digit: '0', letters: '+' }, { digit: '#', letters: '' },
];

export default function DialpadScreen() {
  const [number, setNumber] = useState('');

  const handleDigit = (digit: string) => { if (number.length < 15) setNumber(prev => prev + digit); };
  const handleDelete = () => setNumber(prev => prev.slice(0, -1));
  const handleCall = () => {
    if (!number || number.length < 3) { Alert.alert('Error', 'Please enter a valid phone number'); return; }
    Alert.alert('Call', `Calling ${number}...`);
  };

  const formatNumber = (num: string) => {
    const c = num.replace(/\D/g, '');
    if (c.length <= 4) return num;
    if (c.length <= 7) return `${c.slice(0, 4)} ${c.slice(4)}`;
    return `${c.slice(0, 4)} ${c.slice(4, 7)} ${c.slice(7)}`;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>Keypad</Text></View>
      <View style={styles.content}>
        <View style={styles.displayContainer}>
          {number ? <Text style={styles.numberDisplay}>{formatNumber(number)}</Text> : <Text style={styles.placeholder}>Enter number</Text>}
        </View>
        <View style={styles.dialpad}>
          {dialPadButtons.map((btn) => (
            <TouchableOpacity key={btn.digit} style={styles.dialButton} onPress={() => handleDigit(btn.digit)}>
              <Text style={styles.digitText}>{btn.digit}</Text>
              {btn.letters ? <Text style={styles.lettersText}>{btn.letters}</Text> : null}
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.actionRow}>
          <View style={styles.actionPlaceholder} />
          <TouchableOpacity style={[styles.callButton, !number && styles.callButtonDisabled]} onPress={handleCall} disabled={!number}>
            <Ionicons name="call" size={28} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={handleDelete} disabled={!number}>
            {number ? <Ionicons name="backspace-outline" size={28} color={colors.text} /> : <View style={styles.actionPlaceholder} />}
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: fontSize.xl, fontWeight: '600', color: colors.text, textAlign: 'center' },
  content: { flex: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, justifyContent: 'flex-end' },
  displayContainer: { height: 80, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg },
  numberDisplay: { fontSize: fontSize['3xl'], fontWeight: '500', color: colors.text, letterSpacing: 1 },
  placeholder: { fontSize: fontSize['2xl'], color: colors.textMuted },
  dialpad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, marginBottom: spacing.xl },
  dialButton: { width: 72, height: 72, borderRadius: borderRadius.full, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' },
  digitText: { fontSize: fontSize['2xl'], fontWeight: '500', color: colors.text },
  lettersText: { fontSize: 10, color: colors.textSecondary, letterSpacing: 1, marginTop: 2 },
  actionRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xl },
  actionPlaceholder: { width: 56, height: 56 },
  callButton: { width: 72, height: 72, borderRadius: borderRadius.full, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
  callButtonDisabled: { opacity: 0.5 },
  deleteButton: { width: 56, height: 56, justifyContent: 'center', alignItems: 'center' },
});
