import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, borderRadius } from '../../lib/theme';

type TabType = 'departments' | 'queue';

const mockDepartments = [
  { id: '1', name: 'Sales', phone_number: '+44 20 4572 0699', description: 'Sales and new business' },
  { id: '2', name: 'Support', phone_number: '+44 20 3949 6866', description: 'Customer support' },
  { id: '3', name: 'Billing', phone_number: '+44 20 1234 5678', description: 'Billing inquiries' },
];

const mockQueue = [
  { id: '1', caller_number: '+44 20 9999 8888', caller_name: 'Waiting Customer', department_name: 'Sales', wait_time: 120 },
];

export default function PBXScreen() {
  const [activeTab, setActiveTab] = useState<TabType>('departments');
  const formatWaitTime = (s: number) => { const m = Math.floor(s / 60); return m < 1 ? 'Just now' : m === 1 ? '1 min' : `${m} mins`; };
  const tabs = [{ key: 'departments' as TabType, label: 'Departments' }, { key: 'queue' as TabType, label: 'Live Queue' }];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}><Text style={styles.headerTitle}>PBX</Text></View>
      <View style={styles.tabsContainer}>
        {tabs.map(tab => (
          <TouchableOpacity key={tab.key} style={[styles.tab, activeTab === tab.key && styles.activeTab]} onPress={() => setActiveTab(tab.key)}>
            <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {activeTab === 'departments' ? (
        <FlatList
          data={mockDepartments}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.listItem}>
              <View style={styles.departmentIcon}><Ionicons name="business" size={24} color={colors.primary} /></View>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemSubtext}>{item.phone_number}</Text>
                {item.description && <Text style={styles.itemDescription}>{item.description}</Text>}
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.listContent}
        />
      ) : mockQueue.length === 0 ? (
        <View style={styles.emptyContainer}><Ionicons name="people-outline" size={64} color={colors.textMuted} /><Text style={styles.emptyText}>No calls in queue</Text></View>
      ) : (
        <FlatList
          data={mockQueue}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={styles.queueItem}>
              <View style={styles.queueHeader}>
                <View style={styles.callerInfo}><Text style={styles.itemName}>{item.caller_name || item.caller_number}</Text><Text style={styles.itemSubtext}>{item.department_name}</Text></View>
                <View style={styles.waitBadge}><Text style={styles.waitText}>{formatWaitTime(item.wait_time)}</Text></View>
              </View>
              <View style={styles.queueActions}>
                <TouchableOpacity style={styles.queueAction}><Ionicons name="call" size={18} color={colors.primary} /><Text style={styles.actionText}>Answer</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.queueAction, styles.transferAction]}><Ionicons name="arrow-redo" size={18} color={colors.textSecondary} /><Text style={[styles.actionText, { color: colors.textSecondary }]}>Transfer</Text></TouchableOpacity>
              </View>
            </View>
          )}
          contentContainerStyle={styles.listContent}
        />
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
  departmentIcon: { width: 48, height: 48, borderRadius: borderRadius.lg, backgroundColor: `${colors.primary}15`, justifyContent: 'center', alignItems: 'center' },
  itemInfo: { flex: 1, marginLeft: spacing.md },
  itemName: { fontSize: fontSize.base, fontWeight: '500', color: colors.text },
  itemSubtext: { fontSize: fontSize.sm, color: colors.textSecondary, marginTop: 2 },
  itemDescription: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: fontSize.lg, color: colors.textSecondary, marginTop: spacing.md },
  queueItem: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md },
  queueHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  callerInfo: { flex: 1 },
  waitBadge: { backgroundColor: `${colors.warning}20`, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: borderRadius.md },
  waitText: { fontSize: fontSize.xs, fontWeight: '500', color: colors.warning },
  queueActions: { flexDirection: 'row', gap: spacing.sm },
  queueAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.sm, backgroundColor: `${colors.primary}15`, borderRadius: borderRadius.md },
  transferAction: { backgroundColor: colors.gray[100] },
  actionText: { fontSize: fontSize.sm, fontWeight: '500', color: colors.primary },
});
