import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient, isSupabaseConfigured } from '../../lib/supabase';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';

interface OverviewData {
  totalCalls: number;
  missedCalls: number;
  voicemails: number;
  contacts: number;
}

interface UserProfile {
  businessNumber: string;
  email: string;
}

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [overview, setOverview] = useState<OverviewData>({
    totalCalls: 0,
    missedCalls: 0,
    voicemails: 0,
    contacts: 0,
  });
  const [userProfile, setUserProfile] = useState<UserProfile>({
    businessNumber: '+44 20 3949 6866',
    email: user?.email || '',
  });

  useEffect(() => {
    if (isSupabaseConfigured && user) {
      fetchOverviewData();
      fetchUserProfile();
    }
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchOverviewData(), fetchUserProfile()]);
    setRefreshing(false);
  };

  const fetchOverviewData = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data: calls } = await supabase
        .from('call_history')
        .select('*')
        .eq('user_id', user.id);
      const { data: voicemails } = await supabase
        .from('voicemails')
        .select('*')
        .eq('user_id', user.id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user.id);
      const missedCalls = calls?.filter(c => c.status === 'missed')?.length || 0;
      setOverview({
        totalCalls: calls?.length || 0,
        missedCalls,
        voicemails: voicemails?.length || 0,
        contacts: profiles?.length || 0,
      });
    } catch (error) {
      console.log('Error fetching overview:', error);
    }
  };

  const fetchUserProfile = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data } = await supabase
        .from('phone_numbers')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_primary', true)
        .single();
      if (data) {
        setUserProfile({
          businessNumber: data.phone_number || '+44 20 3949 6866',
          email: user?.email || '',
        });
      }
    } catch (error) {
      console.log('Error fetching profile:', error);
    }
  };

  const handleLogout = async () => {
    await logout();
    // Use setTimeout to allow state to update before navigation
    setTimeout(() => {
      router.replace('/');
    }, 100);
  };

  const getInitials = (email: string) => {
    if (!email) return 'U';
    const parts = email.split('@')[0].split('.');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return email.substring(0, 2).toUpperCase();
  };

  const overviewCards = [
    { label: 'Total Calls', value: overview.totalCalls, icon: 'call', color: colors.primary, bg: colors.primaryLight, route: '/(tabs)/activity?tab=history' },
    { label: 'Missed', value: overview.missedCalls, icon: 'call', color: colors.error, bg: colors.errorLight, route: '/(tabs)/activity?tab=history' },
    { label: 'Voicemails', value: overview.voicemails, icon: 'mail', color: colors.info, bg: colors.infoLight, route: '/(tabs)/activity?tab=voicemail' },
    { label: 'Contacts', value: overview.contacts, icon: 'people', color: colors.primary, bg: colors.primaryLight, route: '/(tabs)/contacts' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(user?.email || '')}</Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.greeting}>Welcome back</Text>
            <Text style={styles.email} numberOfLines={1}>{user?.email || 'User'}</Text>
          </View>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={22} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.phoneCard}>
          <View style={styles.phoneIconWrapper}>
            <Ionicons name="call" size={28} color={colors.primary} />
          </View>
          <Text style={styles.phoneLabel}>YOUR BUSINESS NUMBER</Text>
          <Text style={styles.phoneNumber}>{userProfile.businessNumber}</Text>
          <View style={styles.phoneActions}>
            <TouchableOpacity style={styles.makeCallBtn} onPress={() => router.push('/(tabs)/dialpad')}>
              <Ionicons name="call" size={18} color={colors.white} />
              <Text style={styles.makeCallText}>Make Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.contactsBtn} onPress={() => router.push('/(tabs)/contacts')}>
              <Ionicons name="people-outline" size={18} color={colors.text} />
              <Text style={styles.contactsBtnText}>Contacts</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.sectionTitle}>OVERVIEW</Text>
        <View style={styles.overviewGrid}>
          {overviewCards.map((card, index) => (
            <TouchableOpacity key={index} style={styles.overviewCard} onPress={() => router.push(card.route as any)}>
              <View style={[styles.overviewIcon, { backgroundColor: card.bg }]}>
                <Ionicons name={card.icon as any} size={20} color={card.color} />
              </View>
              <Text style={styles.overviewValue}>{card.value}</Text>
              <Text style={styles.overviewLabel}>{card.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>QUICK ACTIONS</Text>
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(tabs)/activity')}>
            <View style={[styles.quickActionIcon, { backgroundColor: colors.infoLight }]}>
              <Ionicons name="time" size={22} color={colors.info} />
            </View>
            <Text style={styles.quickActionText}>View Activity</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(tabs)/pbx')}>
            <View style={[styles.quickActionIcon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="business" size={22} color={colors.primary} />
            </View>
            <Text style={styles.quickActionText}>PBX Settings</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
      </ScrollView>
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
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.white,
  },
  headerInfo: {
    flex: 1,
  },
  greeting: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
  },
  email: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.text,
  },
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.full,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  phoneCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius['2xl'],
    padding: spacing['2xl'],
    alignItems: 'center',
    marginBottom: spacing.xl,
    ...shadows.md,
  },
  phoneIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  phoneLabel: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    letterSpacing: 1.5,
    marginBottom: spacing.xs,
    fontWeight: '500',
  },
  phoneNumber: {
    fontSize: fontSize['2xl'],
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xl,
    letterSpacing: 0.5,
  },
  phoneActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  makeCallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.full,
    gap: spacing.sm,
    ...shadows.sm,
  },
  makeCallText: {
    color: colors.white,
    fontWeight: '600',
    fontSize: fontSize.sm,
  },
  contactsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  contactsBtnText: {
    color: colors.text,
    fontWeight: '600',
    fontSize: fontSize.sm,
  },
  sectionTitle: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  overviewCard: {
    width: '47.5%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  overviewIcon: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  overviewValue: {
    fontSize: fontSize['2xl'],
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  overviewLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  quickActions: {
    gap: spacing.md,
    marginBottom: spacing['3xl'],
  },
  quickAction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  quickActionIcon: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  quickActionText: {
    flex: 1,
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.text,
  },
});
