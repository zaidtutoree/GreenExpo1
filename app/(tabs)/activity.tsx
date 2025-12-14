import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';

type TabType = 'history' | 'voicemail' | 'recordings';

const mockHistory = [
  { id: '1', caller_number: '+44 20 1234 5678', caller_name: 'John Smith', direction: 'inbound', status: 'completed', duration: 125 },
  { id: '2', caller_number: '+44 20 2345 6789', caller_name: 'Sarah Johnson', direction: 'outbound', status: 'completed', duration: 45 },
  { id: '3', caller_number: '+44 20 3456 7890', caller_name: null, direction: 'inbound', status: 'missed', duration: 0 },
];

const mockVoicemails = [
  { id: '1', caller_number: '+44 20 1234 5678', caller_name: 'John Smith', duration: 32, is_read: false },
  { id: '2', caller_number: '+44 20 9876 5432', caller_name: null, duration: 18, is_read: true },
];

export default function ActivityScreen() {
  const [activeTab, setActiveTab] = useState<TabType>('history');
  const formatDuration = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  const tabs = [{ key: 'history' as TabType, label: 'History' }, { key: 'voicemail' as TabType, label: 'Voicemail' }, { key: 'recordings' as TabType, label: 'Recordings' }];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>Activity</Text></View>
      <View style={styles.tabsContainer}>
        {tabs.map(tab => (
          <TouchableOpacity key={tab.key} style={[styles.tab, activeTab === tab.key && styles.activeTab]} onPress={() => setActiveTab(tab.key)}>
            <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {activeTab === 'history' ? (
        <FlatList
          data={mockHistory}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.listItem}>
              <View style={[styles.iconContainer, item.status === 'missed' && styles.iconMissed]}>
                <Ionicons name={item.direction === 'inbound' ? 'call-outline' : 'arrow-forward-outline'} size={20} color={item.status === 'missed' ? colors.error : colors.primary} />
              </View>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.caller_name || item.caller_number}</Text>
                <Text style={styles.itemSubtext}>{item.direction === 'inbound' ? 'Incoming' : 'Outgoing'}</Text>
              </View>
              {item.duration > 0 && <Text style={styles.duration}>{formatDuration(item.duration)}</Text>}
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.listContent}
        />
      ) : activeTab === 'voicemail' ? (
        <FlatList
          data={mockVoicemails}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.listItem}>
              <View style={[styles.iconContainer, !item.is_read && styles.iconUnread]}>
                <Ionicons name="voicemail" size={20} color={!item.is_read ? colors.white : colors.primary} />
              </View>
              <View style={styles.itemInfo}>
                <Text style={[styles.itemName, !item.is_read && styles.unreadText]}>{item.caller_name || item.caller_number}</Text>
                <Text style={styles.itemSubtext}>{formatDuration(item.duration)}</Text>
              </View>
              <TouchableOpacity><Ionicons name="play" size={20} color={colors.primary} /></TouchableOpacity>
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.listContent}
        />
      ) : (
        <View style={styles.emptyContainer}><Ionicons name="mic-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No recordings yet</Text></View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: fontSize.xl, fontWeight: '600', color: colors.text },
  tabsContainer: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  tab: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: borderRadius.lg, backgroundColor: colors.surface },
  activeTab: { backgroundColor: colors.primary },
  tabText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.textSecondary },
  activeTabText: { color: colors.white },
  listContent: { paddingHorizontal: spacing.lg },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  iconContainer: { width: 40, height: 40, borderRadius: borderRadius.full, backgroundColor: `${colors.primary}15`, justifyContent: 'center', alignItems: 'center' },
  iconMissed: { backgroundColor: `${colors.error}15` },
  iconUnread: { backgroundColor: colors.primary },
  itemInfo: { flex: 1, marginLeft: spacing.md },
  itemName: { fontSize: fontSize.base, fontWeight: '500', color: colors.text },
  unreadText: { fontWeight: '600' },
  itemSubtext: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  duration: { fontSize: fontSize.sm, color: colors.textSecondary },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: fontSize.lg, color: colors.textSecondary, marginTop: spacing.md },
});
