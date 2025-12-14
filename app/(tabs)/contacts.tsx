import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface Contact {
  id: string;
  full_name: string;
  email: string;
  phone_number?: string;
}

export default function ContactsScreen() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchContacts();
    }
  }, [user]);

  const fetchContacts = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user.id)
        .order('full_name', { ascending: true });

      if (!error && data) {
        setContacts(data);
      }
    } catch (error) {
      console.log('Error fetching contacts:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredContacts = search 
    ? contacts.filter(c => 
        (c.full_name?.toLowerCase().includes(search.toLowerCase())) || 
        (c.phone_number?.includes(search)) ||
        (c.email?.toLowerCase().includes(search.toLowerCase()))
      ) 
    : contacts;
  
  const getInitials = (name: string) => {
    if (!name) return '??';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>Contacts</Text></View>
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput style={styles.searchInput} placeholder="Search contacts..." placeholderTextColor={colors.textMuted} value={search} onChangeText={setSearch} />
        {search ? <TouchableOpacity onPress={() => setSearch('')}><Ionicons name="close-circle" size={20} color={colors.textMuted} /></TouchableOpacity> : null}
      </View>
      {loading ? (
        <View style={styles.emptyContainer}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : filteredContacts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="people-outline" size={64} color={colors.textMuted} />
          <Text style={styles.emptyText}>{search ? 'No contacts found' : 'No contacts yet'}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredContacts}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.contactItem}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{getInitials(item.full_name)}</Text></View>
              <View style={styles.contactInfo}>
                <Text style={styles.contactName}>{item.full_name}</Text>
                <Text style={styles.contactPhone}>{item.phone_number || item.email}</Text>
              </View>
              <TouchableOpacity style={styles.callButton}><Ionicons name="call-outline" size={20} color={colors.primary} /></TouchableOpacity>
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.listContent}
        />
      )}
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
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: fontSize.lg, color: colors.textSecondary, marginTop: spacing.md },
});
