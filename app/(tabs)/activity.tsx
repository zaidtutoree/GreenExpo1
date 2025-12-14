import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

type TabType = 'history' | 'voicemail' | 'recordings';

interface CallHistory {
  id: string;
  caller_number: string;
  caller_name: string | null;
  direction: string;
  status: string;
  duration: number;
  created_at: string;
}

interface Voicemail {
  id: string;
  caller_number: string;
  caller_name: string | null;
  duration: number;
  is_read: boolean;
  created_at: string;
}

interface Recording {
  id: string;
  call_id: string;
  caller_number: string;
  caller_name: string | null;
  duration: number;
  created_at: string;
}

export default function ActivityScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('history');
  const [history, setHistory] = useState<CallHistory[]>([]);
  const [voicemails, setVoicemails] = useState<Voicemail[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);

  const formatDuration = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  const tabs = [{ key: 'history' as TabType, label: 'History' }, { key: 'voicemail' as TabType, label: 'Voicemail' }, { key: 'recordings' as TabType, label: 'Recordings' }];

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchHistory(), fetchVoicemails(), fetchRecordings()]);
    setLoading(false);
  };

  const fetchHistory = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { data, error } = await supabase
        .from('call_history')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setHistory(data);
      }
    } catch (error) {
      console.log('Error fetching call history:', error);
    }
  };

  const fetchVoicemails = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { data, error } = await supabase
        .from('voicemails')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setVoicemails(data);
      }
    } catch (error) {
      console.log('Error fetching voicemails:', error);
    }
  };

  const fetchRecordings = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { data, error } = await supabase
        .from('call_recordings')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setRecordings(data);
      }
    } catch (error) {
      console.log('Error fetching recordings:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>Activity</Text></View>
      <View style={styles.tabsContainer}>
        {tabs.map(tab => (
          <TouchableOpacity key={tab.key} style={[styles.tab, activeTab === tab.key && styles.activeTab]} onPress={() => setActiveTab(tab.key)}>
            <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <View style={styles.emptyContainer}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : activeTab === 'history' ? (
        history.length === 0 ? (
          <View style={styles.emptyContainer}><Ionicons name="call-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No call history</Text></View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.listItem}>
                <View style={[styles.iconContainer, item.status === 'missed' && styles.iconMissed]}>
                  <Ionicons name={item.direction === 'inbound' ? 'call-outline' : 'arrow-forward-outline'} size={20} color={item.status === 'missed' ? colors.error : colors.primary} />
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.caller_name || item.caller_number}</Text>
                  <Text style={styles.itemSubtext}>{item.direction === 'inbound' ? 'Incoming' : 'Outgoing'}</Text>
                </View>
                {item.duration > 0 && <Text style={styles.duration}>{formatDuration(item.duration)}</Text>}
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContent}
          />
        )
      ) : activeTab === 'voicemail' ? (
        voicemails.length === 0 ? (
          <View style={styles.emptyContainer}><Ionicons name="voicemail" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No voicemails</Text></View>
        ) : (
          <FlatList
            data={voicemails}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.listItem}>
                <View style={[styles.iconContainer, !item.is_read && styles.iconUnread]}>
                  <Ionicons name="voicemail" size={20} color={!item.is_read ? colors.white : colors.primary} />
                </View>
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemName, !item.is_read && styles.unreadText]}>{item.caller_name || item.caller_number}</Text>
                  <Text style={styles.itemSubtext}>{formatDuration(item.duration)}</Text>
                </View>
                <TouchableOpacity><Ionicons name="play" size={20} color={colors.primary} /></TouchableOpacity>
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContent}
          />
        )
      ) : (
        recordings.length === 0 ? (
          <View style={styles.emptyContainer}><Ionicons name="mic-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No recordings yet</Text></View>
        ) : (
          <FlatList
            data={recordings}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.listItem}>
                <View style={styles.iconContainer}>
                  <Ionicons name="mic" size={20} color={colors.primary} />
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.caller_name || item.caller_number}</Text>
                  <Text style={styles.itemSubtext}>{formatDuration(item.duration)}</Text>
                </View>
                <TouchableOpacity><Ionicons name="play" size={20} color={colors.primary} /></TouchableOpacity>
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContent}
          />
        )
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: fontSize.xl, fontWeight: '600', color: colors.text },
  tabsContainer: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  tab: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: borderRadius.lg, backgroundColor: colors.surface },
  activeTab: { backgroundColor: colors.primary },
  tabText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.textSecondary },
  activeTabText: { color: colors.white },
  listContent: { paddingHorizontal: spacing.lg },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  iconContainer: { width: 40, height: 40, borderRadius: borderRadius.full, backgroundColor: `${colors.primary}15`, justifyContent: 'center', alignItems: 'center' },
  iconMissed: { backgroundColor: `${colors.error}15` },
  iconUnread: { backgroundColor: colors.primary },
  itemInfo: { flex: 1, marginLeft: spacing.md },
  itemName: { fontSize: fontSize.base, fontWeight: '500', color: colors.text },
  unreadText: { fontWeight: '600' },
  itemSubtext: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  duration: { fontSize: fontSize.sm, color: colors.textSecondary },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: fontSize.lg, color: colors.textSecondary, marginTop: spacing.md },
});
