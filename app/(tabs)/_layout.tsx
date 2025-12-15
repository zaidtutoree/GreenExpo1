import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing } from '../../lib/theme';
import { Platform } from 'react-native';

type IconName = 'home' | 'home-outline' | 'keypad' | 'keypad-outline' | 
  'people' | 'people-outline' | 'time' | 'time-outline' | 'grid' | 'grid-outline';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          height: Platform.OS === 'ios' ? 88 : 68,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
          marginTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused, color, size }) => {
            const iconName: IconName = focused ? 'home' : 'home-outline';
            return <Ionicons name={iconName} size={size || 24} color={color} />;
          },
        }}
      />
      <Tabs.Screen
        name="dialpad"
        options={{
          title: 'Keypad',
          tabBarIcon: ({ focused, color, size }) => {
            const iconName: IconName = focused ? 'keypad' : 'keypad-outline';
            return <Ionicons name={iconName} size={size || 24} color={color} />;
          },
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: 'Contacts',
          tabBarIcon: ({ focused, color, size }) => {
            const iconName: IconName = focused ? 'people' : 'people-outline';
            return <Ionicons name={iconName} size={size || 24} color={color} />;
          },
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: 'Activity',
          tabBarIcon: ({ focused, color, size }) => {
            const iconName: IconName = focused ? 'time' : 'time-outline';
            return <Ionicons name={iconName} size={size || 24} color={color} />;
          },
        }}
      />
      <Tabs.Screen
        name="pbx"
        options={{
          title: 'PBX',
          tabBarIcon: ({ focused, color, size }) => {
            const iconName: IconName = focused ? 'grid' : 'grid-outline';
            return <Ionicons name={iconName} size={size || 24} color={color} />;
          },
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