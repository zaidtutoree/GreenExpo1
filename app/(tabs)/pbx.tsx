import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

type TabType = 'departments' | 'queue';

interface Department {
  id: string;
  name: string;
  phone_number: string;
  description: string | null;
}

interface QueueItem {
  id: string;
  caller_number: string;
  caller_name: string | null;
  department_name: string;
  wait_time: number;
  created_at: string;
}

export default function PBXScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('departments');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  const formatWaitTime = (s: number) => { const m = Math.floor(s / 60); return m < 1 ? 'Just now' : m === 1 ? '1 min' : `${m} mins`; };
  const tabs = [{ key: 'departments' as TabType, label: 'Departments' }, { key: 'queue' as TabType, label: 'Live Queue' }];

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchDepartments(), fetchQueue()]);
    setLoading(false);
  };

  const fetchDepartments = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { data, error } = await supabase
        .from('departments')
        .select('*')
        .eq('user_id', user.id)
        .order('name', { ascending: true });

      if (!error && data) {
        setDepartments(data);
      }
    } catch (error) {
      console.log('Error fetching departments:', error);
    }
  };

  const fetchQueue = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { data, error } = await supabase
        .from('call_queue')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const queueWithWaitTime = data.map(item => ({
          ...item,
          wait_time: Math.floor((Date.now() - new Date(item.created_at).getTime()) / 1000)
        }));
        setQueue(queueWithWaitTime);
      }
    } catch (error) {
      console.log('Error fetching queue:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>PBX</Text></View>
      <View style={styles.tabsContainer}>
        {tabs.map(tab => (
          <TouchableOpacity key={tab.key} style={[styles.tab, activeTab === tab.key && styles.activeTab]} onPress={() => setActiveTab(tab.key)}>
            <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <View style={styles.emptyContainer}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : activeTab === 'departments' ? (
        departments.length === 0 ? (
          <View style={styles.emptyContainer}><Ionicons name="business-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No departments configured</Text></View>
        ) : (
          <FlatList
            data={departments}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.listItem}>
                <View style={styles.departmentIcon}><Ionicons name="business" size={24} color={colors.primary} /></View>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSubtext}>{item.phone_number}</Text>
                  {item.description && <Text style={styles.itemDescription}>{item.description}</Text>}
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContent}
          />
        )
      ) : queue.length === 0 ? (
        <View style={styles.emptyContainer}><Ionicons name="people-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No calls in queue</Text></View>
      ) : (
        <FlatList
          data={queue}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={styles.queueItem}>
              <View style={styles.queueHeader}>
                <View style={styles.callerInfo}><Text style={styles.itemName}>{item.caller_name || item.caller_number}</Text><Text style={styles.itemSubtext}>{item.department_name}</Text></View>
                <View style={styles.waitBadge}><Text style={styles.waitText}>{formatWaitTime(item.wait_time)}</Text></View>
              </View>
              <View style={styles.queueActions}>
                <TouchableOpacity style={styles.queueAction}><Ionicons name="call" size={18} color={colors.primary} /><Text style={styles.actionText}>Answer</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.queueAction, styles.transferAction]}><Ionicons name="arrow-redo" size={18} color={colors.textSecondary} /><Text style={[styles.actionText, { color: colors.textSecondary }]}>Transfer</Text></TouchableOpacity>
              </View>
            </View>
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
  tabsContainer: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  tab: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: borderRadius.lg, backgroundColor: colors.surface },
  activeTab: { backgroundColor: colors.primary },
  tabText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.textSecondary },
  activeTabText: { color: colors.white },
  listContent: { paddingHorizontal: spacing.lg },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  departmentIcon: { width: 48, height: 48, borderRadius: borderRadius.lg, backgroundColor: `${colors.primary}15`, justifyContent: 'center', alignItems: 'center' },
  itemInfo: { flex: 1, marginLeft: spacing.md },
  itemName: { fontSize: fontSize.base, fontWeight: '500', color: colors.text },
  itemSubtext: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  itemDescription: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: fontSize.lg, color: colors.textSecondary, marginTop: spacing.md },
  queueItem: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md },
  queueHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  callerInfo: { flex: 1 },
  waitBadge: { backgroundColor: `${colors.warning}20`, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: borderRadius.md },
  waitText: { fontSize: fontSize.xs, fontWeight: '500', color: colors.warning },
  queueActions: { flexDirection: 'row', gap: spacing.sm },
  queueAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.sm, backgroundColor: `${colors.primary}15`, borderRadius: borderRadius.md },
  transferAction: { backgroundColor: colors.gray[100] },
  actionText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.primary },
});
