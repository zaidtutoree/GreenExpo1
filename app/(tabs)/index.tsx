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
    router.replace('/');
  };

  const getInitials = (email: string) => {
    if (!email) return 'U';
    const parts = email.split('@')[0].split('.');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return email.substring(0, 2).toUpperCase();
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const overviewCards = [
    { 
      label: 'Total Calls', 
      value: overview.totalCalls, 
      icon: 'phone-portrait-outline', 
      color: colors.primary,
      bgColor: colors.primaryLight,
      route: '/(tabs)/activity?tab=history' 
    },
    { 
      label: 'Missed', 
      value: overview.missedCalls, 
      icon: 'phone-portrait-outline', 
      color: colors.error,
      bgColor: colors.errorLight,
      route: '/(tabs)/activity?tab=history' 
    },
    { 
      label: 'Voicemails', 
      value: overview.voicemails, 
      icon: 'mail-outline', 
      color: colors.info,
      bgColor: colors.infoLight,
      route: '/(tabs)/activity?tab=voicemail' 
    },
    { 
      label: 'Contacts', 
      value: overview.contacts, 
      icon: 'people-outline', 
      color: '#10b981',
      bgColor: '#d1fae5',
      route: '/(tabs)/contacts' 
    },
  ];

  const quickActions = [
    {
      title: 'Make a Call',
      subtitle: 'Start a new call',
      icon: 'call-outline',
      color: colors.primary,
      bgColor: colors.primaryLight,
      route: '/(tabs)/dialpad'
    },
    {
      title: 'Recent Activity',
      subtitle: 'View call history',
      icon: 'time-outline',
      color: colors.info,
      bgColor: colors.infoLight,
      route: '/(tabs)/activity'
    },
    {
      title: 'My Contacts',
      subtitle: 'Manage contacts',
      icon: 'people-outline',
      color: '#10b981',
      bgColor: '#d1fae5',
      route: '/(tabs)/contacts'
    },
    {
      title: 'PBX Settings',
      subtitle: 'Configure your system',
      icon: 'settings-outline',
      color: '#8b5cf6',
      bgColor: '#ede9fe',
      route: '/(tabs)/pbx'
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Modern Header */}
      <View style={styles.headerContainer}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(user?.email || '')}</Text>
            </View>
            <View style={styles.headerInfo}>
              <Text style={styles.greeting}>{getGreeting()}</Text>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.email?.split('@')[0] || 'User'}
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
            <Ionicons name="log-out-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            tintColor={colors.primary} 
          />
        }
      >
        {/* Hero Business Number Card */}
        <View style={styles.heroCard}>
          <View style={styles.phoneNumberSection}>
            <View style={styles.phoneIconWrapper}>
              <Ionicons name="business-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.businessLabel}>Your Business Line</Text>
            <Text style={styles.businessNumber}>{userProfile.businessNumber}</Text>
          </View>

          <View style={styles.heroActions}>
            <TouchableOpacity 
              style={styles.primaryActionButton}
              onPress={() => router.push('/(tabs)/dialpad')}
              activeOpacity={0.7}
            >
              <Ionicons name="call" size={20} color={colors.white} />
              <Text style={styles.primaryActionText}>Make Call</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.secondaryActionButton}
              onPress={() => router.push('/(tabs)/contacts')}
              activeOpacity={0.7}
            >
              <Ionicons name="people-outline" size={20} color={colors.text} />
              <Text style={styles.secondaryActionText}>Contacts</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Overview Stats Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <View style={styles.statsGrid}>
            {overviewCards.map((card, index) => (
              <TouchableOpacity 
                key={index} 
                style={styles.statCard}
                onPress={() => router.push(card.route as any)}
                activeOpacity={0.7}
              >
                <View style={[styles.statIcon, { backgroundColor: card.bgColor }]}>
                  <Ionicons name={card.icon as any} size={28} color={card.color} />
                </View>
                <Text style={styles.statValue}>{card.value}</Text>
                <Text style={styles.statLabel}>{card.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsList}>
            {quickActions.map((action, index) => (
              <TouchableOpacity
                key={index}
                style={styles.actionCard}
                onPress={() => router.push(action.route as any)}
                activeOpacity={0.7}
              >
                <View style={[styles.actionIcon, { backgroundColor: action.bgColor }]}>
                  <Ionicons name={action.icon as any} size={26} color={action.color} />
                </View>
                <View style={styles.actionTextContainer}>
                  <Text style={styles.actionTitle}>{action.title}</Text>
                  <Text style={styles.actionSubtitle}>{action.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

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
  headerContainer: {
    backgroundColor: colors.surface,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: borderRadius['2xl'],
    borderBottomRightRadius: borderRadius['2xl'],
    ...shadows.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.white,
  },
  headerInfo: {
    flex: 1,
  },
  greeting: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: 2,
    fontWeight: '500',
  },
  userName: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
  },
  logoutButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  heroCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius['2xl'],
    padding: spacing.xl,
    ...shadows.md,
  },
  phoneNumberSection: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
  },
  phoneIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  businessLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    fontWeight: '600',
  },
  businessNumber: {
    fontSize: fontSize['3xl'],
    fontWeight: '800',
    color: colors.text,
    letterSpacing: 1,
  },
  heroActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  primaryActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.xl,
    gap: spacing.sm,
    ...shadows.sm,
  },
  primaryActionText: {
    color: colors.white,
    fontSize: fontSize.base,
    fontWeight: '700',
  },
  secondaryActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gray[100],
    paddingVertical: spacing.lg,
    borderRadius: borderRadius.xl,
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  secondaryActionText: {
    color: colors.text,
    fontSize: fontSize.base,
    fontWeight: '600',
  },
  section: {
    marginTop: spacing['2xl'],
    paddingHorizontal: spacing.lg,
  },
  sectionTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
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
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    alignItems: 'flex-start',
    ...shadows.sm,
  },
  statIcon: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.xl,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  statValue: {
    fontSize: fontSize['3xl'],
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  statLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  actionsList: {
    gap: spacing.md,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: borderRadius.xl,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  actionTextContainer: {
    flex: 1,
  },
  actionTitle: {
    fontSize: fontSize.base,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  actionSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
});