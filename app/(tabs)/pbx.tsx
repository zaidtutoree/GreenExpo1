import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';
import { getSupabaseClient } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCall } from '../../contexts/CallContext';

type TabType = 'departments' | 'queue';

interface Department {
  id: string;
  name: string;
  description: string | null;
  company_name: string | null;
  phone_number_id: string | null;
  phone_number: string | null;
}

interface QueueItem {
  id: string;
  call_sid: string | null;
  from_number: string;
  to_number: string;
  company_name: string | null;
  department_id: string | null;
  status: string;
  picked_up_by: string | null;
  picked_up_at: string | null;
  connected_at: string | null;
  created_at: string;
  wait_time: number;
}

export default function PBXScreen() {
  const { user } = useAuth();
  const { startCall } = useCall();
  const [activeTab, setActiveTab] = useState<TabType>('departments');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [userDepartmentIds, setUserDepartmentIds] = useState<string[]>([]);
  const refreshInterval = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const fetchUserDepartmentIds = async (): Promise<string[]> => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return [];
    try {
      const { data, error } = await supabase
        .from('department_members')
        .select('department_id')
        .eq('user_id', user.id);
      if (!error && data) {
        return data.map((row: any) => row.department_id);
      }
    } catch (error) {
      console.log('Error fetching department members:', error);
    }
    return [];
  };

  const fetchDepartments = async (deptIds: string[]) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || deptIds.length === 0) {
      setDepartments([]);
      return;
    }
    try {
      const { data: deptData, error: deptError } = await supabase
        .from('departments')
        .select('*')
        .in('id', deptIds)
        .order('name', { ascending: true });

      if (deptError || !deptData) {
        setDepartments([]);
        return;
      }

      const phoneNumberIds = deptData
        .map((d: any) => d.phone_number_id)
        .filter((id: any) => id != null);

      let phoneMap: Record<string, string> = {};
      if (phoneNumberIds.length > 0) {
        const { data: phoneData } = await supabase
          .from('phone_numbers')
          .select('id, phone_number')
          .in('id', phoneNumberIds);

        if (phoneData) {
          phoneMap = phoneData.reduce((acc: Record<string, string>, p: any) => {
            acc[p.id] = p.phone_number;
            return acc;
          }, {});
        }
      }

      const resolved: Department[] = deptData.map((d: any) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        company_name: d.company_name,
        phone_number_id: d.phone_number_id,
        phone_number: d.phone_number_id ? (phoneMap[d.phone_number_id] || null) : null,
      }));

      setDepartments(resolved);
    } catch (error) {
      console.log('Error fetching departments:', error);
    }
  };

  const fetchQueue = async (deptIds: string[]) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || deptIds.length === 0) {
      setQueue([]);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('call_queue')
        .select('*')
        .in('department_id', deptIds)
        .eq('status', 'waiting')
        .order('created_at', { ascending: true });

      if (!error && data) {
        const queueWithWaitTime = data.map((item: any) => ({
          ...item,
          wait_time: Math.floor((Date.now() - new Date(item.created_at).getTime()) / 1000),
        }));
        setQueue(queueWithWaitTime);
      }
    } catch (error) {
      console.log('Error fetching queue:', error);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const deptIds = await fetchUserDepartmentIds();
    setUserDepartmentIds(deptIds);
    await Promise.all([fetchDepartments(deptIds), fetchQueue(deptIds)]);
    setLoading(false);
  };

  const refreshQueue = async () => {
    if (userDepartmentIds.length > 0) {
      await fetchQueue(userDepartmentIds);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (user) fetchData();

      refreshInterval.current = setInterval(() => {
        if (userDepartmentIds.length > 0) {
          fetchQueue(userDepartmentIds);
        }
      }, 10000);

      return () => {
        if (refreshInterval.current) {
          clearInterval(refreshInterval.current);
          refreshInterval.current = null;
        }
      };
    }, [user])
  );

  const getDeptName = (departmentId: string | null): string => {
    if (!departmentId) return 'Unknown';
    const dept = departments.find(d => d.id === departmentId);
    return dept?.name || 'Unknown';
  };

  const handleAnswerCall = async (item: QueueItem) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      const { error } = await supabase
        .from('call_queue')
        .update({
          status: 'picked_up',
          picked_up_by: user.id,
          picked_up_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (error) {
        console.log('Error updating queue item:', error);
        return;
      }

      startCall(item.from_number);

      await refreshQueue();
    } catch (error) {
      console.log('Error answering call:', error);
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
        <Text style={styles.cardSubtitle}>{item.phone_number || 'No number assigned'}</Text>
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
          <Text style={styles.cardTitle}>{item.from_number}</Text>
          <Text style={styles.cardSubtitle}>{getDeptName(item.department_id)}</Text>
        </View>
        <View style={styles.waitBadge}>
          <Ionicons name="time-outline" size={12} color={colors.warning} />
          <Text style={styles.waitText}>{formatWaitTime(item.wait_time)}</Text>
        </View>
      </View>
      <View style={styles.queueActions}>
        <TouchableOpacity style={[styles.queueBtn, styles.answerBtn]} onPress={() => handleAnswerCall(item)}>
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
