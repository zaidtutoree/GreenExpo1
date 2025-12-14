import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';

const mockContacts = [
  { id: '1', name: 'John Smith', phone_number: '+44 20 1234 5678' },
  { id: '2', name: 'Sarah Johnson', phone_number: '+44 20 2345 6789' },
  { id: '3', name: 'Mike Davis', phone_number: '+44 20 3456 7890' },
  { id: '4', name: 'Emily Brown', phone_number: '+44 20 4567 8901' },
];

export default function ContactsScreen() {
  const [search, setSearch] = useState('');
  const filteredContacts = search ? mockContacts.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone_number.includes(search)) : mockContacts;
  const getInitials = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>Contacts</Text></View>
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput style={styles.searchInput} placeholder="Search contacts..." placeholderTextColor={colors.textMuted} value={search} onChangeText={setSearch} />
        {search ? <TouchableOpacity onPress={() => setSearch('')}><Ionicons name="close-circle" size={20} color={colors.textMuted} /></TouchableOpacity> : null}
      </View>
      <FlatList
        data={filteredContacts}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.contactItem}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{getInitials(item.name)}</Text></View>
            <View style={styles.contactInfo}>
              <Text style={styles.contactName}>{item.name}</Text>
              <Text style={styles.contactPhone}>{item.phone_number}</Text>
            </View>
            <TouchableOpacity style={styles.callButton}><Ionicons name="call-outline" size={20} color={colors.primary} /></TouchableOpacity>
          </TouchableOpacity>
        )}
        contentContainerStyle={styles.listContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: fontSize.xl, fontWeight: '600', color: colors.text },
  searchContainer: { flexDirection: 'row', alignItems: 'center', margin: spacing.lg, paddingHorizontal: spacing.md, height: 44, backgroundColor: colors.surface, borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, marginLeft: spacing.sm, fontSize: fontSize.base, color: colors.text },
  listContent: { paddingHorizontal: spacing.lg },
  contactItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatar: { width: 48, height: 48, borderRadius: borderRadius.full, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: fontSize.base, fontWeight: '600', color: colors.white },
  contactInfo: { flex: 1, marginLeft: spacing.md },
  contactName: { fontSize: fontSize.base, fontWeight: '500', color: colors.text },
  contactPhone: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  callButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
});
