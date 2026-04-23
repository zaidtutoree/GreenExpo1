import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, SectionList, TouchableOpacity, TextInput, ActivityIndicator, Modal, Alert, Platform, Dimensions, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';
import { getSupabaseClient } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCall } from '../../contexts/CallContext';

const { width } = Dimensions.get('window');

interface Contact {
  id: string;
  full_name: string;
  email: string;
  avatar_url?: string;
  company_name?: string;
  phone_number?: string;
}

interface Section {
  title: string;
  data: Contact[];
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function ContactsScreen() {
  const { user } = useAuth();
  const { startCall } = useCall();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [contactDept, setContactDept] = useState<string | null>(null);
  const [contactLoading, setContactLoading] = useState(false);

  useEffect(() => {
    if (user) fetchContacts();
  }, [user]);

  const fetchContacts = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setLoading(false);
      return;
    }
    try {
      const { data: myProfile } = await supabase
        .from('profiles')
        .select('company_name')
        .eq('id', user.id)
        .single();

      if (!myProfile?.company_name) {
        setLoading(false);
        return;
      }

      setCompanyName(myProfile.company_name);

      const { data: teamMembers } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url, company_name')
        .eq('company_name', myProfile.company_name)
        .neq('id', user.id)
        .order('full_name', { ascending: true });

      if (teamMembers) {
        const memberIds = teamMembers.map(m => m.id);
        const { data: phoneData } = await supabase
          .from('phone_numbers')
          .select('phone_number, assigned_to')
          .in('assigned_to', memberIds)
          .eq('is_active', true);

        const phoneMap: Record<string, string> = {};
        if (phoneData) {
          for (const p of phoneData) {
            if (p.assigned_to) phoneMap[p.assigned_to] = p.phone_number;
          }
        }

        const contactsWithPhone: Contact[] = teamMembers.map(m => ({
          ...m,
          phone_number: phoneMap[m.id] || undefined,
        }));

        // Also fetch user's personal contacts
        const { data: personalContacts } = await supabase
          .from('user_contacts')
          .select('id, name, phone_number, email')
          .eq('user_id', user.id)
          .order('name', { ascending: true });

        const personal: Contact[] = (personalContacts || []).map(c => ({
          id: c.id,
          full_name: c.name,
          email: c.email || '',
          phone_number: c.phone_number || undefined,
        }));

        setContacts([...contactsWithPhone, ...personal]);
      }
    } catch (error) {
      console.log('Error fetching contacts:', error);
    } finally {
      setLoading(false);
    }
  };

  const openContactModal = async (contact: Contact) => {
    setSelectedContact(contact);
    setContactDept(null);
    setContactLoading(true);

    const supabase = getSupabaseClient();
    if (!supabase) { setContactLoading(false); return; }

    try {
      // Check if this contact is assigned to a department
      const { data: membership } = await supabase
        .from('department_members')
        .select('department_id')
        .eq('user_id', contact.id)
        .maybeSingle();

      if (membership?.department_id) {
        const { data: dept } = await supabase
          .from('departments')
          .select('name')
          .eq('id', membership.department_id)
          .maybeSingle();
        setContactDept(dept?.name || null);
      }
    } catch (e) {
      console.log('Error fetching contact dept:', e);
    } finally {
      setContactLoading(false);
    }
  };

  const handleDeleteContact = (contact: Contact) => {
    Alert.alert(
      'Delete Contact',
      `Are you sure you want to delete ${contact.full_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const supabase = getSupabaseClient();
            if (!supabase) return;
            try {
              await supabase.from('user_contacts').delete().eq('id', contact.id);
              setSelectedContact(null);
              fetchContacts();
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to delete contact');
            }
          },
        },
      ]
    );
  };

  const handleCallContact = (contact: Contact) => {
    if (contact.phone_number) {
      setSelectedContact(null);
      startCall(contact.phone_number, contact.full_name);
      router.push('/call-screen');
    }
  };

  const handleAddContact = async () => {
    if (!newName.trim() || !newPhone.trim()) {
      Alert.alert('Required', 'Name and Phone Number are required.');
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    setSaving(true);
    try {
      const { error } = await supabase.from('user_contacts').insert({
        user_id: user.id,
        name: newName.trim(),
        phone_number: newPhone.trim(),
        email: newEmail.trim() || null,
      });
      if (error) throw error;
      setShowAddModal(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      fetchContacts();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to add contact');
    } finally {
      setSaving(false);
    }
  };

  const sections = useMemo(() => {
    const filtered = contacts.filter(c =>
      c.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone_number?.includes(search) ||
      c.email?.toLowerCase().includes(search.toLowerCase())
    );

    const groups: Record<string, Contact[]> = {};
    filtered.forEach(contact => {
      const firstLetter = contact.full_name ? contact.full_name[0].toUpperCase() : '#';
      if (!groups[firstLetter]) groups[firstLetter] = [];
      groups[firstLetter].push(contact);
    });

    return Object.keys(groups)
      .sort()
      .map(key => ({
        title: key,
        data: groups[key].sort((a, b) => a.full_name.localeCompare(b.full_name)),
      }));
  }, [contacts, search]);

  const getInitials = (name: string) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const renderContact = ({ item }: { item: Contact }) => (
    <TouchableOpacity style={styles.contactRow} onPress={() => openContactModal(item)} activeOpacity={0.7}>
      <View style={styles.contactLeft}>
        <View style={[styles.avatar, { backgroundColor: getRandomColor(item.full_name) }]}>
          <Text style={styles.avatarText}>{getInitials(item.full_name)}</Text>
        </View>
        <Text style={styles.contactName}>{item.full_name}</Text>
      </View>
      <View style={styles.callActionButton}>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </View>
    </TouchableOpacity>
  );

  const getRandomColor = (name: string) => {
    const colors_list = ['#00D47E', '#4ECDC4', '#FF6B6B', '#FFE66D', '#1A535C', '#FF9F1C', '#2EC4B6', '#E71D36'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors_list[Math.abs(hash) % colors_list.length];
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Contacts</Text>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color="#ADB5BD" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search contacts"
            placeholderTextColor="#ADB5BD"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <View style={styles.contentRow}>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderContact}
          renderSectionHeader={({ section: { title } }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>{title}</Text>
            </View>
          )}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            !loading ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>No contacts found</Text>
              </View>
            ) : null
          }
        />

        {/* Alphabet Rail */}
        <View style={styles.alphabetRail}>
          {ALPHABET.map(letter => (
            <TouchableOpacity key={letter} style={styles.alphabetLetter}>
              <Text style={styles.alphabetText}>{letter}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowAddModal(true)}
        activeOpacity={0.8}
      >
        <Ionicons name="person-add" size={24} color="#FFF" />
      </TouchableOpacity>

      {/* Contact Detail Modal */}
      <Modal
        visible={!!selectedContact}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedContact(null)}
      >
        <Pressable style={styles.detailOverlay} onPress={() => setSelectedContact(null)}>
          <Pressable style={styles.detailContent} onPress={() => {}}>
            {selectedContact && (
              <>
                <View style={styles.detailHeader}>
                  <View style={[styles.detailAvatar, { backgroundColor: getRandomColor(selectedContact.full_name) }]}>
                    <Text style={styles.detailAvatarText}>{getInitials(selectedContact.full_name)}</Text>
                  </View>
                  <TouchableOpacity style={styles.detailClose} onPress={() => setSelectedContact(null)}>
                    <Ionicons name="close" size={22} color="#94A3B8" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.detailName}>{selectedContact.full_name}</Text>

                <View style={styles.detailInfoList}>
                  <View style={styles.detailInfoRow}>
                    <View style={styles.detailInfoIcon}>
                      <Ionicons name="mail-outline" size={18} color="#64748B" />
                    </View>
                    <View>
                      <Text style={styles.detailInfoLabel}>Email</Text>
                      <Text style={styles.detailInfoValue}>{selectedContact.email || 'Not set'}</Text>
                    </View>
                  </View>

                  <View style={styles.detailInfoRow}>
                    <View style={styles.detailInfoIcon}>
                      <Ionicons name="call-outline" size={18} color="#64748B" />
                    </View>
                    <View>
                      <Text style={styles.detailInfoLabel}>Phone</Text>
                      <Text style={styles.detailInfoValue}>{selectedContact.phone_number || 'No number assigned'}</Text>
                    </View>
                  </View>

                  <View style={styles.detailInfoRow}>
                    <View style={styles.detailInfoIcon}>
                      <Ionicons name="business-outline" size={18} color="#64748B" />
                    </View>
                    <View>
                      <Text style={styles.detailInfoLabel}>Department</Text>
                      {contactLoading ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Text style={styles.detailInfoValue}>{contactDept || 'Not assigned'}</Text>
                      )}
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.detailCallBtn, !selectedContact.phone_number && styles.detailCallBtnDisabled]}
                  onPress={() => handleCallContact(selectedContact)}
                  disabled={!selectedContact.phone_number}
                  activeOpacity={0.8}
                >
                  <Ionicons name="call" size={22} color="#FFF" />
                  <Text style={styles.detailCallBtnText}>
                    {selectedContact.phone_number ? 'Call' : 'No Number Available'}
                  </Text>
                </TouchableOpacity>

                {!selectedContact.company_name && (
                  <TouchableOpacity
                    style={styles.detailDeleteBtn}
                    onPress={() => handleDeleteContact(selectedContact)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                    <Text style={styles.detailDeleteBtnText}>Delete Contact</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Add Modal */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Contact</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color="#000" />
              </TouchableOpacity>
            </View>

            <View style={styles.inputBox}>
              <Text style={styles.inputLabel}>FULL NAME</Text>
              <TextInput
                style={styles.textInput}
                value={newName}
                onChangeText={setNewName}
                placeholder="Ex. Aaron Smith"
                placeholderTextColor="#ADB5BD"
              />
            </View>

            <View style={styles.inputBox}>
              <Text style={styles.inputLabel}>PHONE NUMBER</Text>
              <TextInput
                style={styles.textInput}
                value={newPhone}
                onChangeText={setNewPhone}
                placeholder="+1 (555) 123-4567"
                placeholderTextColor="#ADB5BD"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.inputBox}>
              <Text style={styles.inputLabel}>EMAIL (OPTIONAL)</Text>
              <TextInput
                style={styles.textInput}
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder="aaron@example.com"
                placeholderTextColor="#ADB5BD"
                autoCapitalize="none"
              />
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={handleAddContact}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Contact'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  pageTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0D1B2A',
  },
  groupsHeader: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.primary,
  },
  searchContainer: {
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  searchBar: {
    height: 48,
    backgroundColor: '#F1F3F5',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#000',
  },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
  },
  listContent: {
    paddingBottom: 100,
  },
  sectionHeader: {
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECEF',
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#6C757D',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F5',
  },
  contactLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  contactName: {
    fontSize: 17,
    fontWeight: '600',
    color: '#1B263B',
  },
  callActionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E6F9F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alphabetRail: {
    width: 30,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
  },
  alphabetLetter: {
    height: 18,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alphabetText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 50,
  },
  emptyText: {
    color: '#ADB5BD',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 25,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#000',
  },
  inputBox: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6C757D',
    marginBottom: 8,
    letterSpacing: 1,
  },
  textInput: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    borderBottomWidth: 1,
    borderBottomColor: '#DEE2E6',
    paddingVertical: 8,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '700',
  },
  detailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  detailContent: {
    width: '100%',
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  detailAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailAvatarText: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '800',
  },
  detailClose: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0D1B2A',
    marginBottom: 20,
  },
  detailInfoList: {
    gap: 16,
    marginBottom: 24,
  },
  detailInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  detailInfoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailInfoLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  detailInfoValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D1B2A',
  },
  detailCallBtn: {
    height: 56,
    backgroundColor: colors.primary,
    borderRadius: 28,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  detailCallBtnDisabled: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  detailCallBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  detailDeleteBtn: {
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  detailDeleteBtnText: {
    color: '#EF4444',
    fontSize: 15,
    fontWeight: '600',
  },
});
