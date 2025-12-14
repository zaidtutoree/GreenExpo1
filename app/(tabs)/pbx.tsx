import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';
import { getSupabaseClient } from '../../lib/supabase';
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

  const formatWaitTime = (s: number) => {
    const m = Math.floor(s / 60);
    if (m < 1) return 'Just now';
    if (m === 1) return '1 min';
    if (m < 60) return `${m} mins`;
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  };

  const tabs = [
    { key: 'departments' as TabType, label: 'Departments', icon: 'business-outline' },
    { key: 'queue' as TabType, label: 'Live Queue', icon: 'people-outline' },
  ];

  useEffect(() => {
    if (user) fetchData();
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
      if (!error && data) setDepartments(data);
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

  const getDeptColor = (name: string) => {
    const deptColors = ['#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B'];
    const index = name ? name.charCodeAt(0) % deptColors.length : 0;
    return deptColors[index];
  };

  const renderDepartment = ({ item }: { item: Department }) => (
    <TouchableOpacity style={styles.card}>
      <View style={[styles.deptIcon, { backgroundColor: getDeptColor(item.name) + '20' }]}>
        <Ionicons name="business" size={22} color={getDeptColor(item.name)} />
      </View>
      <View style={styles.cardContent}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.cardSubtitle}>{item.phone_number}</Text>
        {item.description && (
          <Text style={styles.cardDescription} numberOfLines={1}>{item.description}</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );

  const renderQueueItem = ({ item }: { item: QueueItem }) => (
    <View style={styles.queueCard}>
      <View style={styles.queueHeader}>
        <View style={styles.callerAvatar}>
          <Ionicons name="person" size={20} color={colors.white} />
        </View>
        <View style={styles.queueInfo}>
          <Text style={styles.cardTitle}>{item.caller_name || item.caller_number}</Text>
          <Text style={styles.cardSubtitle}>{item.department_name}</Text>
        </View>
        <View style={styles.waitBadge}>
          <Ionicons name="time-outline" size={12} color={colors.warning} />
          <Text style={styles.waitText}>{formatWaitTime(item.wait_time)}</Text>
        </View>
      </View>
      <View style={styles.queueActions}>
        <TouchableOpacity style={[styles.queueBtn, styles.answerBtn]}>
          <Ionicons name="call" size={16} color={colors.white} />
          <Text style={styles.answerText}>Answer</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.queueBtn, styles.transferBtn]}>
          <Ionicons name="arrow-redo" size={16} color={colors.textSecondary} />
          <Text style={styles.transferText}>Transfer</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderEmpty = (icon: string, text: string, subtitle: string) => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconWrapper}>
        <Ionicons name={icon as any} size={48} color={colors.textMuted} />
      </View>
      <Text style={styles.emptyTitle}>{text}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>PBX</Text>
        <View style={styles.liveIndicator}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>Live</Text>
        </View>
      </View>

      <View style={styles.tabsWrapper}>
        <View style={styles.tabsContainer}>
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.activeTab]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={tab.icon as any}
                size={16}
                color={activeTab === tab.key ? colors.white : colors.textSecondary}
              />
              <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>
                {tab.label}
              </Text>
              {tab.key === 'queue' && queue.length > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{queue.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : activeTab === 'departments' ? (
        departments.length === 0 ?
          renderEmpty('business-outline', 'No departments', 'Configure your PBX departments') : (
          <FlatList
            data={departments}
            keyExtractor={item => item.id}
            renderItem={renderDepartment}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      ) : (
        queue.length === 0 ?
          renderEmpty('people-outline', 'No calls in queue', 'Incoming calls will appear here') : (
          <FlatList
            data={queue}
            keyExtractor={item => item.id}
            renderItem={renderQueueItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface,
  },
  headerTitle: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    color: colors.text,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.successLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    gap: spacing.xs,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  liveText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.success,
  },
  tabsWrapper: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.gray[100],
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  activeTab: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  tabText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  activeTabText: {
    color: colors.white,
  },
  badge: {
    backgroundColor: colors.error,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
    borderRadius: borderRadius.full,
    marginLeft: spacing.xs,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.white,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  deptIcon: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: {
    flex: 1,
    marginLeft: spacing.md,
  },
  cardTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.text,
  },
  cardSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  cardDescription: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 4,
  },
  queueCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  callerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  queueInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  waitBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warningLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
    gap: 4,
  },
  waitText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.warning,
  },
  queueActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  queueBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.lg,
    gap: spacing.xs,
  },
  answerBtn: {
    backgroundColor: colors.primary,
  },
  answerText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.white,
  },
  transferBtn: {
    backgroundColor: colors.gray[100],
  },
  transferText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing['3xl'],
  },
  emptyIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
});
