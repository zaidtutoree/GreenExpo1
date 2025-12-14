import { Tabs, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing } from '../../lib/theme';
import { View, StyleSheet, Platform } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { useEffect } from 'react';

export default function TabLayout() {
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoading]);

  if (!isAuthenticated) {
    return null;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderLight,
          borderTopWidth: 1,
          paddingTop: spacing.sm,
          paddingBottom: Platform.OS === 'ios' ? 28 : 12,
          height: Platform.OS === 'ios' ? 85 : 65,
        },
        tabBarItemStyle: {
          paddingVertical: spacing.xs,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrapper, focused && styles.activeIcon]}>
              <Ionicons name={focused ? 'home' : 'home-outline'} size={20} color={focused ? colors.primary : color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="dialpad"
        options={{
          title: 'Keypad',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrapper, focused && styles.activeIcon]}>
              <Ionicons name={focused ? 'keypad' : 'keypad-outline'} size={20} color={focused ? colors.primary : color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: 'Contacts',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrapper, focused && styles.activeIcon]}>
              <Ionicons name={focused ? 'people' : 'people-outline'} size={20} color={focused ? colors.primary : color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrapper, focused && styles.activeIcon]}>
              <Ionicons name={focused ? 'time' : 'time-outline'} size={20} color={focused ? colors.primary : color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="pbx"
        options={{
          title: 'PBX',
          tabBarIcon: ({ focused, color }) => (
            <View style={[styles.iconWrapper, focused && styles.activeIcon]}>
              <Ionicons name={focused ? 'grid' : 'grid-outline'} size={20} color={focused ? colors.primary : color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrapper: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: borderRadius.lg,
  },
  activeIcon: {
    backgroundColor: colors.primaryLight,
  },
});
