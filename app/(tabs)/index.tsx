import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Dimensions, StatusBar, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { colors } from '../../lib/theme';

const { width } = Dimensions.get('window');

interface UserProfile {
  phone_number: string;
}

interface CallRecord {
  id: string;
  from_number: string;
  to_number: string;
  direction: 'inbound' | 'outbound' | 'missed' | string;
  duration: number;
  created_at: string;
  status: string;
}

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [stats, setStats] = useState({
    totalCalls: 0,
    missedCalls: 0,
    totalVoicemails: 0,
  });

  useEffect(() => {
    if (isSupabaseConfigured && user) {
      fetchData();
    }
  }, [user]);

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/');
        },
      },
    ]);
  };

  const fetchData = async () => {
    await Promise.all([
      fetchUserProfile(),
      fetchCallHistory(),
      fetchVoicemailCount(),
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const fetchUserProfile = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      let { data } = await supabase
        .from('phone_numbers')
        .select('*')
        .eq('assigned_to', user.id)
        .maybeSingle();
      if (data && data.phone_number) {
        setUserProfile({ phone_number: data.phone_number });
      }
    } catch (error) {
      console.log('Error fetching profile:', error);
    }
  };

  const fetchCallHistory = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data } = await supabase
        .from('call_history')
        .select('*')
        .eq('user_id', user.id)
        .neq('status', 'ringing')
        .neq('status', 'connecting')
        .order('created_at', { ascending: false });

      const calls = data || [];
      setCallHistory(calls.slice(0, 10)); // Keep only recent for list

      // Calculate Stats
      const missed = calls.filter(c => c.status === 'missed' || c.direction === 'missed').length;
      setStats(prev => ({
        ...prev,
        totalCalls: calls.length,
        missedCalls: missed,
      }));

    } catch (error) {
      console.log('Error fetching call history:', error);
    }
  };

  const fetchVoicemailCount = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      // Assuming 'voicemails' is the table name
      const { count } = await supabase
        .from('voicemails')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      setStats(prev => ({
        ...prev,
        totalVoicemails: count || 0,
      }));
    } catch (error) {
      console.log('Error fetching voicemails:', error);
    }
  };

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return '+1 (555) 012-3456';
    return phone;
  };

  const renderRecentActivity = () => {
    return callHistory.map((call) => {
      const isOutbound = call.direction === 'outbound';
      // Outbound calls are never "missed" — only inbound unanswered calls are missed
      const isMissed = !isOutbound && (call.status === 'missed' || call.status === 'no-answer' || call.status === 'busy' || call.status === 'failed' || call.direction === 'missed' || (!call.duration && call.status !== 'completed' && call.status !== 'in-progress'));
      const isIncoming = call.direction === 'inbound';

      let iconName: any = 'checkmark';
      let iconColor = colors.success;
      let iconBg = '#F0FAF5';

      if (isMissed) {
        iconName = 'close';
        iconColor = colors.error;
        iconBg = '#FFF5F5';
      } else if (!isIncoming) {
        iconName = 'arrow-up';
        iconColor = '#6C757D';
        iconBg = '#F8F9FA';
      }

      const displayPhone = call.direction === 'outbound' ? call.to_number : call.from_number;
      const displayTitle = displayPhone || 'Unknown Caller';

      return (
        <View key={call.id} style={styles.activityCard}>
          <View style={[styles.activityIconContainer, { backgroundColor: iconBg }]}>
            <Ionicons name={iconName} size={20} color={iconColor} />
          </View>
          <View style={styles.activityInfo}>
            <Text style={styles.activityTitle}>{displayTitle}</Text>
            <Text style={[styles.activitySubtitle, isMissed && { color: colors.error }]}>
              {isMissed ? 'Missed Call' : `${call.direction.charAt(0).toUpperCase() + call.direction.slice(1)}`}
            </Text>
          </View>
          <Text style={styles.activityTime}>{new Date(call.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
        </View>
      );
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top Bar with Logout */}
        <View style={styles.topBar}>
          <View />
          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={22} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* Main Business Number Card */}
        <View style={styles.mainNumberCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardLabel}>ACTIVE BUSINESS NUMBER</Text>
            <View style={styles.onlineBadge}>
              <View style={styles.onlineDot} />
              <Text style={styles.onlineText}>ONLINE</Text>
            </View>
          </View>
          <View style={styles.numberRow}>
            <Text style={styles.mainNumber}>
              {userProfile ? formatPhoneNumber(userProfile.phone_number) : '+1 (555) 012-3456'}
            </Text>
            <TouchableOpacity style={styles.copyButton}>
              <Ionicons name="copy-outline" size={20} color="#6C757D" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>CALLS</Text>
            <Text style={styles.statValue}>{stats.totalCalls}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>MISSED CALLS</Text>
            <Text style={styles.statValue}>{stats.missedCalls}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>VOICEMAILS</Text>
            <Text style={styles.statValue}>{stats.totalVoicemails}</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsGrid}>
          <TouchableOpacity
            style={styles.newCallBtn}
            onPress={() => router.push('/(tabs)/dialpad')}
          >
            <Ionicons name="call" size={24} color="#FFF" />
            <Text style={styles.newCallText}>New Call</Text>
          </TouchableOpacity>
        </View>

        {/* Recent Activity Header */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/activity')}>
            <Text style={styles.seeAll}>See All</Text>
          </TouchableOpacity>
        </View>

        {/* Activity List */}
        <View style={styles.activityList}>
          {callHistory.length > 0 ? renderRecentActivity() : (
            <View style={styles.emptyActivity}>
              <Text style={styles.emptyText}>No recent activity</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainNumberCard: {
    backgroundColor: '#FFF',
    borderRadius: 24,
    padding: 24,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.03,
    shadowRadius: 10,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 1,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6FAF2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  onlineText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  numberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mainNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  copyButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 25,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    marginBottom: 8,
    textAlign: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 30,
  },
  newCallBtn: {
    flex: 1,
    height: 60,
    backgroundColor: colors.primary,
    borderRadius: 20,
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
  newCallText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  seeAll: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  activityList: {
    gap: 12,
  },
  activityCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  activityIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  activityInfo: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  activitySubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  activityTime: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  emptyActivity: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
  },
});