import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';
import { formatDistanceToNow } from 'date-fns';

interface UserProfile {
  phone_number: string;
  name?: string;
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

interface Stats {
  totalCalls: number;
  missedCalls: number;
  totalVoicemails: number;
  totalContacts: number;
}

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [voicemails, setVoicemails] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);

  useEffect(() => {
    if (isSupabaseConfigured && user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    await Promise.all([
      fetchUserProfile(),
      fetchCallHistory(),
      fetchVoicemails(),
      fetchContacts(),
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
      console.log('Fetching phone number for user:', user.id);
      
      // First try to get primary number, then fall back to any number for the user
      let { data, error } = await supabase
        .from('phone_numbers')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_primary', true)
        .maybeSingle();
      
      console.log('Primary query result:', data, 'Error:', error);
      
      // If no primary number, get any number for this user
      if (!data) {
        const result = await supabase
          .from('phone_numbers')
          .select('*')
          .eq('user_id', user.id)
          .limit(1)
          .maybeSingle();
        data = result.data;
        console.log('Fallback query result:', data, 'Error:', result.error);
      }
      
      if (data && data.phone_number) {
        console.log('Setting phone number:', data.phone_number);
        setUserProfile({
          phone_number: data.phone_number,
        });
      } else {
        console.log('No phone number found for user');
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
        .order('created_at', { ascending: false });
      setCallHistory(data || []);
    } catch (error) {
      console.log('Error fetching call history:', error);
    }
  };

  const fetchVoicemails = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data } = await supabase
        .from('voicemails')
        .select('*')
        .eq('user_id', user.id);
      setVoicemails(data || []);
    } catch (error) {
      console.log('Error fetching voicemails:', error);
    }
  };

  const fetchContacts = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user.id);
      setContacts(data || []);
    } catch (error) {
      console.log('Error fetching contacts:', error);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return '';
    if (phone.startsWith('+44')) {
      const cleaned = phone.replace('+44', '0');
      if (cleaned.length === 11) {
        return `${cleaned.slice(0, 5)} ${cleaned.slice(5, 8)} ${cleaned.slice(8)}`;
      }
    }
    return phone;
  };

  const stats: Stats = {
    totalCalls: callHistory.length,
    missedCalls: callHistory.filter((c: CallRecord) => c.direction === 'missed' || c.status === 'missed').length,
    totalVoicemails: voicemails.length,
    totalContacts: contacts.length,
  };

  const recentCalls = callHistory.slice(0, 3);
  const userEmail = user?.email || 'User';
  const userInitials = userEmail.slice(0, 2).toUpperCase();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            tintColor={colors.primary}
          />
        }
      >
        {/* User Profile Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{userInitials}</Text>
            </View>
            <View style={styles.headerInfo}>
              <Text style={styles.userEmail}>{userEmail}</Text>
              <Text style={styles.welcomeText}>Welcome back</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={handleLogout}
            style={styles.logoutButton}
            activeOpacity={0.7}
          >
            <Ionicons name="log-out-outline" size={16} color={colors.textMuted} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Hero Section with Phone Number */}
        <View style={styles.heroSection}>
          <View style={styles.heroCard}>
            <View style={styles.heroContent}>
              <View style={styles.phoneIconWrapper}>
                <Ionicons name="call-outline" size={28} color={colors.primary} />
              </View>
              <Text style={styles.businessLabel}>YOUR BUSINESS NUMBER</Text>
              <Text style={styles.businessNumber}>
                {userProfile?.phone_number ? formatPhoneNumber(userProfile.phone_number) : 'No number assigned'}
              </Text>
            </View>

            {/* Quick Action Buttons */}
            <View style={styles.quickActions}>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => router.push('/(tabs)/dialpad')}
                activeOpacity={0.8}
              >
                <Ionicons name="call-outline" size={18} color={colors.white} />
                <Text style={styles.primaryButtonText}>Make Call</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => router.push('/(tabs)/contacts')}
                activeOpacity={0.8}
              >
                <Ionicons name="people-outline" size={18} color={colors.text} />
                <Text style={styles.secondaryButtonText}>Contacts</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>OVERVIEW</Text>
          <View style={styles.statsGrid}>
            <TouchableOpacity
              style={styles.statCard}
              onPress={() => router.push('/(tabs)/activity')}
              activeOpacity={0.7}
            >
              <View style={[styles.statIcon, { backgroundColor: '#dbeafe' }]}>
                <Ionicons name="call-outline" size={20} color="#3b82f6" />
              </View>
              <Text style={styles.statValue}>{stats.totalCalls}</Text>
              <Text style={styles.statLabel}>Total Calls</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.statCard}
              onPress={() => router.push('/(tabs)/activity')}
              activeOpacity={0.7}
            >
              <View style={[styles.statIcon, { backgroundColor: '#fee2e2' }]}>
                <Ionicons name="call-outline" size={20} color="#ef4444" />
              </View>
              <Text style={styles.statValue}>{stats.missedCalls}</Text>
              <Text style={styles.statLabel}>Missed Calls</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.statCard}
              onPress={() => router.push('/(tabs)/activity')}
              activeOpacity={0.7}
            >
              <View style={[styles.statIcon, { backgroundColor: '#ede9fe' }]}>
                <Ionicons name="mail-outline" size={20} color="#8b5cf6" />
              </View>
              <Text style={styles.statValue}>{stats.totalVoicemails}</Text>
              <Text style={styles.statLabel}>Voicemails</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.statCard}
              onPress={() => router.push('/(tabs)/contacts')}
              activeOpacity={0.7}
            >
              <View style={[styles.statIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="people-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.statValue}>{stats.totalContacts}</Text>
              <Text style={styles.statLabel}>Contacts</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Activity */}
        {recentCalls.length > 0 && (
          <View style={styles.recentSection}>
            <View style={styles.recentHeader}>
              <Text style={styles.recentTitle}>Recent Activity</Text>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/activity')}
                activeOpacity={0.7}
              >
                <Text style={styles.viewAllText}>View All</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.recentList}>
              {recentCalls.map((call: CallRecord) => {
                const phoneNumber = call.direction === 'outbound' ? call.to_number : call.from_number;
                const isMissed = call.direction === 'missed' || call.status === 'missed';
                const initials = phoneNumber ? phoneNumber.slice(0, 2) : 'UN';

                return (
                  <View key={call.id} style={styles.recentCallCard}>
                    <View style={[
                      styles.callAvatar,
                      { backgroundColor: isMissed ? '#fee2e2' : colors.surface }
                    ]}>
                      <Text style={[
                        styles.callAvatarText,
                        { color: isMissed ? '#ef4444' : colors.text }
                      ]}>
                        {initials}
                      </Text>
                    </View>

                    <View style={styles.callInfo}>
                      <Text style={[
                        styles.callNumber,
                        isMissed && { color: '#ef4444' }
                      ]} numberOfLines={1}>
                        {formatPhoneNumber(phoneNumber)}
                      </Text>
                      <Text style={styles.callMeta}>
                        {isMissed ? 'Missed' : 
                         call.direction === 'outbound' ? 'Outgoing' : 'Incoming'} • {' '}
                        {formatDistanceToNow(new Date(call.created_at), { addSuffix: true })}
                      </Text>
                    </View>

                    <View style={[
                      styles.callIconBadge,
                      {
                        backgroundColor: call.direction === 'outbound' ? colors.primaryLight :
                                       isMissed ? '#fee2e2' : '#dcfce7'
                      }
                    ]}>
                      <Ionicons
                        name={call.direction === 'outbound' ? 'call-outline' :
                              isMissed ? 'call-outline' : 'call-outline'}
                        size={16}
                        color={call.direction === 'outbound' ? colors.primary :
                               isMissed ? '#ef4444' : '#16a34a'}
                        style={call.direction === 'outbound' && { transform: [{ rotate: '180deg' }] }}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Bottom Spacing */}
        <View style={{ height: 100 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    opacity: 0.1,
    borderWidth: 2,
    borderColor: `${colors.primary}33`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primary,
    opacity: 1,
  },
  headerInfo: {
    gap: 2,
  },
  userEmail: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  welcomeText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
  },
  logoutText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  heroSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius['3xl'],
    padding: spacing.xl,
    ...shadows.sm,
  },
  heroContent: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  phoneIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  businessLabel: {
    fontSize: fontSize.xs,
    fontWeight: '500',
    color: colors.textMuted,
    letterSpacing: 1.5,
    marginBottom: spacing.sm,
  },
  businessNumber: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.5,
  },
  quickActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    ...shadows.sm,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: fontSize.base,
    fontWeight: '600',
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gray[100],
    borderRadius: borderRadius.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: fontSize.base,
    fontWeight: '600',
  },
  statsSection: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    width: '47.5%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius['2xl'],
    padding: spacing.lg,
    ...shadows.sm,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.xl,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  statValue: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: '500',
  },
  recentSection: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  recentTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  viewAllText: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.primary,
  },
  recentList: {
    gap: spacing.sm,
  },
  recentCallCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.gray[100]}4D`,
    borderWidth: 1,
    borderColor: `${colors.border}66`,
    borderRadius: borderRadius.xl,
    padding: spacing.md,
    gap: spacing.md,
  },
  callAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: `${colors.border}80`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  callAvatarText: {
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  callInfo: {
    flex: 1,
    gap: 2,
  },
  callNumber: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  callMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  callIconBadge: {
    padding: spacing.sm,
    borderRadius: borderRadius.full,
  },
});