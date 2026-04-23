import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, StatusBar, ScrollView, Dimensions, Modal, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius } from '../../lib/theme';
import { getSupabaseClient } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import type { RealtimeChannel } from '@supabase/supabase-js';

const { width } = Dimensions.get('window');

type TabType = 'departments' | 'queue';

interface Department {
  id: string;
  name: string;
  description: string | null;
  phone_number: string | null;
  status?: string;
  icon?: any;
}

interface QueueItem {
  id: string;
  from_number: string;
  to_number: string;
  department_id: string | null;
  created_at: string;
  wait_time?: string;
}

const DEPT_ICONS: Record<string, any> = {
  'Sales': { icon: 'cash-outline', color: '#00D47E' },
  'Support': { icon: 'headset-outline', color: '#3B82F6' },
  'Tech': { icon: 'construct-outline', color: '#F59E0B' },
  'Billing': { icon: 'receipt-outline', color: '#EF4444' },
};

export default function PBXScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('departments');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [userDepartmentIds, setUserDepartmentIds] = useState<string[]>([]);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [deptStats, setDeptStats] = useState<{ total: number; pickedUp: number; missed: number; phoneNumber: string | null }>({ total: 0, pickedUp: 0, missed: 0, phoneNumber: null });
  const [statsLoading, setStatsLoading] = useState(false);
  const deptIdsRef = useRef<string[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const fetchQueue = async (ids?: string[]) => {
    const deptIds = ids || deptIdsRef.current;
    if (deptIds.length === 0) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      // Run server-side cleanup first to remove ended calls
      try {
        await supabase.functions.invoke('telnyx-queue-cleanup');
      } catch (e) {
        // Non-fatal
      }
      const { data: queueData } = await supabase
        .from('call_queue')
        .select('*')
        .in('department_id', deptIds)
        .in('status', ['waiting', 'ringing'])
        .order('created_at', { ascending: true });
      setQueue(queueData || []);
    } catch (error) {
      console.log('Error fetching queue:', error);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      // First try department_members (user is explicitly assigned)
      const { data: deptMembers } = await supabase
        .from('department_members')
        .select('department_id')
        .eq('user_id', user.id);
      let ids = deptMembers?.map((m: any) => m.department_id) || [];

      // If no explicit membership, try fetching all departments for the user's company
      if (ids.length === 0) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('company_name')
          .eq('id', user.id)
          .single();

        if (profile?.company_name) {
          const { data: companyDepts } = await supabase
            .from('departments')
            .select('id')
            .eq('company_name', profile.company_name);
          ids = companyDepts?.map((d: any) => d.id) || [];
        }
      }

      setUserDepartmentIds(ids);
      deptIdsRef.current = ids;

      if (ids.length > 0) {
        const { data: deptData } = await supabase
          .from('departments')
          .select('*')
          .in('id', ids)
          .order('name', { ascending: true });
        const mappedDepts = (deptData || []).map(d => ({
          ...d,
          status: 'ACTIVE',
          icon: DEPT_ICONS[d.name]?.icon || 'business-outline'
        }));
        setDepartments(mappedDepts);

        await fetchQueue(ids);
      }
    } catch (error) {
      console.log('Error fetching PBX data:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();

      // Subscribe to realtime changes on call_queue for instant updates
      const supabase = getSupabaseClient();
      if (supabase) {
        channelRef.current = supabase
          .channel('mobile-call-queue-changes')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'call_queue' },
            () => {
              fetchQueue();
            }
          )
          .subscribe();
      }

      // Poll every 2 seconds
      const pollInterval = setInterval(() => {
        fetchQueue();
      }, 2000);

      return () => {
        if (channelRef.current) {
          getSupabaseClient()?.removeChannel(channelRef.current);
          channelRef.current = null;
        }
        clearInterval(pollInterval);
      };
    }, [user])
  );

  const handleAnswerCall = async (item: QueueItem) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      // Call the telnyx-pickup-call edge function to transfer the waiting caller to this agent
      const { data, error } = await supabase.functions.invoke('telnyx-pickup-call', {
        body: { queueId: item.id, userId: user.id },
      });

      if (error) {
        console.log('Pickup call error:', error);
        return;
      }

      console.log('Pickup call response:', data);
      fetchQueue();
    } catch (error) {
      console.log('Error answering:', error);
    }
  };

  const calculateWaitTime = (createdAt: string) => {
    const diff = Math.floor((new Date().getTime() - new Date(createdAt).getTime()) / 1000);
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const openDeptModal = async (dept: Department) => {
    setSelectedDept(dept);
    setStatsLoading(true);
    setDeptStats({ total: 0, pickedUp: 0, missed: 0, phoneNumber: dept.phone_number || null });

    const supabase = getSupabaseClient();
    if (!supabase) { setStatsLoading(false); return; }

    try {
      // Fetch call stats from call_queue for this department
      const { data: queueHistory } = await supabase
        .from('call_queue')
        .select('status, picked_up_by')
        .eq('department_id', dept.id);

      const items = queueHistory || [];
      const total = items.length;
      const pickedUp = items.filter(i => i.picked_up_by != null || i.status === 'picked_up' || i.status === 'connected').length;
      const missed = items.filter(i => i.status === 'abandoned' || i.status === 'missed').length;

      // Look up the department's phone number via phone_number_id
      let phoneNumber: string | null = null;
      const phoneNumberId = (dept as any).phone_number_id;
      if (phoneNumberId) {
        const { data: phoneData } = await supabase
          .from('phone_numbers')
          .select('phone_number')
          .eq('id', phoneNumberId)
          .maybeSingle();
        phoneNumber = phoneData?.phone_number || null;
      }

      setDeptStats({ total, pickedUp, missed, phoneNumber });
    } catch (e) {
      console.log('Error fetching dept stats:', e);
    } finally {
      setStatsLoading(false);
    }
  };

  const renderDeptCard = (dept: Department) => (
    <TouchableOpacity key={dept.id} style={styles.deptCard} onPress={() => openDeptModal(dept)} activeOpacity={0.7}>
      <View style={[styles.deptIconContainer, { backgroundColor: '#F1F5F9' }]}>
        <Ionicons name={dept.icon} size={24} color={colors.primary} />
      </View>
      <Text style={styles.deptName}>{dept.name}</Text>
      <View style={styles.deptStatus}>
        <View style={[styles.statusDot, { backgroundColor: colors.primary }]} />
        <Text style={styles.statusText}>{dept.status}</Text>
      </View>
    </TouchableOpacity>
  );

  const renderQueueItem = ({ item }: { item: QueueItem }) => {
    const dept = departments.find(d => d.id === item.department_id);
    return (
      <View style={styles.queueCard}>
        <View style={styles.queueAvatar}>
          <Ionicons name="person" size={24} color="#94A3B8" />
        </View>
        <View style={styles.queueMain}>
          <Text style={styles.callerName}>{item.from_number}</Text>
          <View style={styles.deptBadge}>
            <Text style={styles.deptBadgeText}>{dept?.name.toUpperCase() || 'GENERAL'} QUEUE</Text>
          </View>
        </View>
        <View style={styles.queueRight}>
          <Text style={styles.waitTimeValue}>{calculateWaitTime(item.created_at)}</Text>
          <Text style={styles.waitTimeLabel}>Wait Time</Text>
          <TouchableOpacity style={styles.callActionButton} onPress={() => handleAnswerCall(item)}>
            <Ionicons name="call" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.pageTitle}>PBX System</Text>
      </View>

      {/* Choice Selection (Pill Tabs) - Green Active State */}
      <View style={styles.tabContainer}>
        <View style={styles.pillBox}>
          <TouchableOpacity
            style={[styles.pill, activeTab === 'departments' && styles.activePill]}
            onPress={() => setActiveTab('departments')}
          >
            <Text style={[styles.pillText, activeTab === 'departments' && styles.activePillText]}>Departments</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.pill, activeTab === 'queue' && styles.activePill]}
            onPress={() => setActiveTab('queue')}
          >
            <Text style={[styles.pillText, activeTab === 'queue' && styles.activePillText]}>Live Queue</Text>
            {queue.length > 0 && (
              <View style={[styles.badge, activeTab === 'queue' && styles.activeBadge]}>
                <Text style={[styles.badgeText, activeTab === 'queue' && styles.activeBadgeText]}>{queue.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {activeTab === 'departments' ? (
          <View style={styles.contentSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>My Departments</Text>
              <TouchableOpacity>
                <Text style={styles.seeAll}>See All</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.deptsGrid}>
              {departments.map(renderDeptCard)}
            </View>
            {departments.length === 0 && !loading && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>No departments assigned</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.contentSection}>
            <View style={styles.queueHeaderContainer}>
              <Text style={styles.sectionTitle}>Live Queues</Text>
              {queue.length > 0 && (
                <View style={styles.callingBadge}>
                  <Text style={styles.callingBadgeText}>{queue.length} Calling</Text>
                </View>
              )}
            </View>
            <View style={styles.queueList}>
              <FlatList
                data={queue}
                keyExtractor={item => item.id}
                renderItem={renderQueueItem}
                scrollEnabled={false}
                ListEmptyComponent={
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>No calls waiting</Text>
                  </View>
                }
              />
            </View>
          </View>
        )}
      </ScrollView>

      {/* Department Details Modal */}
      <Modal
        visible={!!selectedDept}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedDept(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedDept(null)}>
          <Pressable style={styles.modalContent} onPress={() => {}}>
            {selectedDept && (
              <>
                <View style={styles.modalHeader}>
                  <View style={[styles.modalIconContainer, { backgroundColor: '#F1F5F9' }]}>
                    <Ionicons name={selectedDept.icon || 'business-outline'} size={28} color={colors.primary} />
                  </View>
                  <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedDept(null)}>
                    <Ionicons name="close" size={22} color="#94A3B8" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.modalTitle}>{selectedDept.name}</Text>
                {selectedDept.description && (
                  <Text style={styles.modalDescription}>{selectedDept.description}</Text>
                )}

                {deptStats.phoneNumber && (
                  <View style={styles.modalPhoneRow}>
                    <Ionicons name="call-outline" size={16} color="#64748B" />
                    <Text style={styles.modalPhoneText}>{deptStats.phoneNumber}</Text>
                  </View>
                )}

                {statsLoading ? (
                  <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
                ) : (
                  <View style={styles.modalStatsGrid}>
                    <View style={styles.modalStatCard}>
                      <Text style={styles.modalStatValue}>{deptStats.total}</Text>
                      <Text style={styles.modalStatLabel}>Total Calls</Text>
                    </View>
                    <View style={styles.modalStatCard}>
                      <Text style={[styles.modalStatValue, { color: colors.primary }]}>{deptStats.pickedUp}</Text>
                      <Text style={styles.modalStatLabel}>Picked Up</Text>
                    </View>
                    <View style={styles.modalStatCard}>
                      <Text style={[styles.modalStatValue, { color: '#EF4444' }]}>{deptStats.missed}</Text>
                      <Text style={styles.modalStatLabel}>Missed</Text>
                    </View>
                  </View>
                )}
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 10,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0D1B2A',
  },
  tabContainer: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  pillBox: {
    flexDirection: 'row',
    backgroundColor: '#F1F3F5',
    borderRadius: 14,
    padding: 4,
  },
  pill: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  activePill: {
    backgroundColor: colors.primary, // Vibrant Green Active State
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  pillText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  activePillText: {
    color: '#FFF',
  },
  badge: {
    backgroundColor: '#E6FAF2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  activeBadge: {
    backgroundColor: 'rgba(255,255,255,1)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  activeBadgeText: {
    color: colors.primary,
  },
  contentSection: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0D1B2A',
  },
  seeAll: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  deptsGrid: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingBottom: 25,
  },
  deptCard: {
    width: (width - 52) / 2,
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 1,
  },
  deptIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  deptName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D1B2A',
    marginBottom: 6,
  },
  deptStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  queueHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 20,
  },
  callingBadge: {
    backgroundColor: '#E6FAF2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  callingBadgeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  queueList: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  queueCard: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  queueAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  queueMain: {
    flex: 1,
  },
  callerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0D1B2A',
  },
  deptBadge: {
    marginTop: 8,
    backgroundColor: '#E6FAF2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  deptBadgeText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  queueRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  waitTimeValue: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },
  waitTimeLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '700',
    marginBottom: 8,
  },
  callActionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  modalContent: {
    width: '100%',
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0D1B2A',
    marginBottom: 4,
  },
  modalDescription: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
    marginBottom: 12,
  },
  modalPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 20,
  },
  modalPhoneText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0D1B2A',
  },
  modalStatsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  modalStatCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
  },
  modalStatValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0D1B2A',
    marginBottom: 4,
  },
  modalStatLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
    textAlign: 'center',
  },
});
