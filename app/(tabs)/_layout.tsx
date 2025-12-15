import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing } from '../../lib/theme';
import { View, StyleSheet, Platform, Animated } from 'react-native';
import { useEffect, useRef } from 'react';

// Animated Icon Component
function AnimatedTabIcon({ focused, iconName, iconNameOutline, color }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: focused ? 1.05 : 1,
        useNativeDriver: true,
        friction: 8,
        tension: 100,
      }),
      Animated.timing(opacityAnim, {
        toValue: focused ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused]);

  return (
    <Animated.View style={[
      styles.iconWrapper,
      { transform: [{ scale: scaleAnim }] }
    ]}>
      {focused && (
        <Animated.View style={[
          styles.activeIconBackground,
          { opacity: opacityAnim }
        ]} />
      )}
      <Ionicons 
        name={focused ? iconName : iconNameOutline} 
        size={24} 
        color={focused ? colors.primary : color} 
      />
      {focused && (
        <Animated.View style={[
          styles.activeIndicator,
          { opacity: opacityAnim }
        ]} />
      )}
    </Animated.View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          marginHorizontal: spacing.md,
          marginBottom: Platform.OS === 'ios' ? 20 : 16,
          borderRadius: borderRadius.xl,
          height: Platform.OS === 'ios' ? 68 : 64,
          shadowColor: '#000',
          shadowOffset: {
            width: 0,
            height: 4,
          },
          shadowOpacity: 0.1,
          shadowRadius: 12,
          elevation: 8,
          borderWidth: 1,
          borderColor: colors.borderLight,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarItemStyle: {
          paddingVertical: 4,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 4,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, color }) => (
            <AnimatedTabIcon
              focused={focused}
              iconName="home"
              iconNameOutline="home-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="dialpad"
        options={{
          title: 'Keypad',
          tabBarIcon: ({ focused, color }) => (
            <AnimatedTabIcon
              focused={focused}
              iconName="keypad"
              iconNameOutline="keypad-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: 'Contacts',
          tabBarIcon: ({ focused, color }) => (
            <AnimatedTabIcon
              focused={focused}
              iconName="people"
              iconNameOutline="people-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ focused, color }) => (
            <AnimatedTabIcon
              focused={focused}
              iconName="time"
              iconNameOutline="time-outline"
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="pbx"
        options={{
          title: 'PBX',
          tabBarIcon: ({ focused, color }) => (
            <AnimatedTabIcon
              focused={focused}
              iconName="grid"
              iconNameOutline="grid-outline"
              color={color}
            />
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
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  activeIconBackground: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: borderRadius.xl,
    backgroundColor: colors.primaryLight,
  },
  activeIndicator: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
});