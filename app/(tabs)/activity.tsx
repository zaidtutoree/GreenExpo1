import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, fontSize, borderRadius, shadows } from '../../lib/theme';

let createAudioPlayer: any = null;
try {
  const expoAudio = require('expo-audio');
  createAudioPlayer = expoAudio.createAudioPlayer;
} catch (e) {
  console.log('expo-audio not available, audio playback disabled');
}
import { getSupabaseClient } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

type TabType = 'history' | 'voicemail' | 'recordings';

interface CallHistory {
  id: string;
  caller_number?: string;
  caller_name?: string | null;
  from_number?: string;
  to_number?: string;
  direction: string;
  status: string;
  duration: number;
  created_at: string;
}

interface Voicemail {
  id: string;
  user_id: string;
  from_number: string;
  to_number: string;
  recording_url: string;
  recording_sid: string;
  duration: number;
  status: 'new' | 'listened';
  transcription: string | null;
  created_at: string;
  updated_at: string;
}

interface Recording {
  id: string;
  user_id: string;
  call_sid: string;
  recording_sid: string;
  recording_url: string;
  from_number: string;
  to_number: string;
  direction: string;
  duration: number;
  transcription: string | null;
  created_at: string;
  updated_at: string;
}

export default function ActivityScreen() {
  const { user } = useAuth();
  const { tab } = useLocalSearchParams<{ tab?: TabType }>();
  const [activeTab, setActiveTab] = useState<TabType>(tab || 'history');
  const [history, setHistory] = useState<CallHistory[]>([]);
  const [voicemails, setVoicemails] = useState<Voicemail[]>([]);
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playerRef = useRef<any>(null);

  const stopPlayback = useCallback(() => {
    if (playerRef.current) {
      try {
        playerRef.current.pause();
        playerRef.current.release();
      } catch (e) {}
      playerRef.current = null;
    }
    setPlayingId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try { playerRef.current.release(); } catch (e) {}
      }
    };
  }, []);

  const handlePlay = useCallback(async (id: string, url: string, type: 'voicemail' | 'recording') => {
    if (playingId === id) {
      stopPlayback();
      return;
    }

    stopPlayback();

    try {
      if (!createAudioPlayer) {
        console.log('Audio playback not available - rebuild the development build to enable');
        return;
      }
      const player = createAudioPlayer({ uri: url });
      playerRef.current = player;
      setPlayingId(id);
      player.play();

      if (type === 'voicemail') {
        const supabase = getSupabaseClient();
        if (supabase && user) {
          supabase
            .from('voicemails')
            .update({ status: 'listened' })
            .eq('id', id)
            .eq('user_id', user.id)
            .then(() => {
              setVoicemails(prev =>
                prev.map(v => v.id === id ? { ...v, status: 'listened' as const } : v)
              );
            });
        }
      }
    } catch (error) {
      console.log('Error playing audio:', error);
      setPlayingId(null);
    }
  }, [playingId, stopPlayback, user]);

  const formatDuration = (s: number) => {
    if (!s || s === 0) return '0:00';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    
    if (days === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      const weekday = date.toLocaleDateString([], { weekday: 'short' });
      const monthDay = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
      return `${weekday}, ${monthDay}`;
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
  };

  const tabs = [
    { key: 'history' as TabType, label: 'Calls', icon: 'call-outline' },
    { key: 'voicemail' as TabType, label: 'Voicemail', icon: 'mail-outline' },
    { key: 'recordings' as TabType, label: 'Recordings', icon: 'mic-outline' },
  ];

  useEffect(() => {
    if (tab) {
      setActiveTab(tab);
    }
  }, [tab]);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchData();
      }
    }, [user])
  );

  const fetchData = async () => {
    setLoading(true);
    await Promise.all([fetchHistory(), fetchVoicemails(), fetchRecordings()]);
    setLoading(false);
  };

  const fetchHistory = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data, error } = await supabase
        .from('call_history')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error && data) setHistory(data);
    } catch (error) {
      console.log('Error fetching call history:', error);
    }
  };

  const fetchVoicemails = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data, error } = await supabase
        .from('voicemails')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error && data) setVoicemails(data);
    } catch (error) {
      console.log('Error fetching voicemails:', error);
    }
  };

  const fetchRecordings = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    try {
      const { data, error } = await supabase
        .from('call_recordings')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error && data) setRecordings(data);
    } catch (error) {
      console.log('Error fetching recordings:', error);
    }
  };

  const getCallTypeLabel = (item: CallHistory) => {
    if (item.status === 'missed') return 'Missed Call';
    return item.direction === 'inbound' ? 'Incoming Call' : 'Outgoing Call';
  };

  const getCallIcon = (item: CallHistory) => {
    if (item.status === 'missed') return 'call-outline';
    return item.direction === 'inbound' ? 'arrow-down-outline' : 'arrow-up-outline';
  };

  const getDisplayNumber = (item: CallHistory) => {
    if (item.direction === 'outbound') {
      return item.to_number || item.caller_number || item.from_number || 'Unknown';
    }
    return item.from_number || item.caller_number || item.to_number || 'Unknown';
  };

  const getRecordingDisplayNumber = (item: Recording) => {
    if (item.direction === 'outbound') {
      return item.to_number || item.from_number || 'Recording';
    }
    return item.from_number || item.to_number || 'Recording';
  };

  const renderCallItem = ({ item }: { item: CallHistory }) => (
    <TouchableOpacity style={styles.card}>
      <View style={[styles.iconWrapper, item.status === 'missed' ? styles.iconMissed : styles.iconSuccess]}>
        <Ionicons 
          name={getCallIcon(item)} 
          size={18} 
          color={item.status === 'missed' ? colors.error : colors.primary} 
        />
      </View>
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.caller_name || getDisplayNumber(item)}
          </Text>
          <Text style={styles.cardTime}>{formatTime(item.created_at)}</Text>
        </View>
        <View style={styles.cardMeta}>
          <Text style={[styles.cardSubtitle, item.status === 'missed' && styles.missedText]}>
            {getCallTypeLabel(item)}
          </Text>
          {item.duration > 0 && (
            <Text style={styles.cardDuration}>{formatDuration(item.duration)}</Text>
          )}
        </View>
      </View>
      <TouchableOpacity style={styles.callbackBtn}>
        <Ionicons name="call" size={14} color={colors.primary} />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderVoicemailItem = ({ item }: { item: Voicemail }) => {
    const isNew = item.status === 'new';
    const isPlaying = playingId === item.id;
    return (
      <TouchableOpacity style={styles.card}>
        <View style={[styles.iconWrapper, isNew ? styles.iconPrimary : styles.iconMuted]}>
          <Ionicons name="mail" size={18} color={isNew ? colors.white : colors.textSecondary} />
        </View>
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, isNew && styles.unreadTitle]} numberOfLines={1}>
              {item.from_number || item.to_number || 'Unknown Caller'}
            </Text>
            <Text style={styles.cardTime}>{formatTime(item.created_at)}</Text>
          </View>
          <View style={styles.cardMeta}>
            <Text style={styles.cardSubtitle}>
              {isNew ? 'New voicemail' : 'Voicemail'}
            </Text>
            <Text style={styles.cardDuration}>{formatDuration(item.duration)}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.playBtn} onPress={() => handlePlay(item.id, item.recording_url, 'voicemail')}>
          <Ionicons name={isPlaying ? 'pause-circle' : 'play-circle'} size={32} color={colors.primary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderRecordingItem = ({ item }: { item: Recording }) => {
    const isPlaying = playingId === item.id;
    return (
      <TouchableOpacity style={styles.card}>
        <View style={[styles.iconWrapper, styles.iconInfo]}>
          <Ionicons name="mic" size={18} color={colors.info} />
        </View>
        <View style={styles.cardContent}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {getRecordingDisplayNumber(item)}
            </Text>
            <Text style={styles.cardTime}>{formatTime(item.created_at)}</Text>
          </View>
          <View style={styles.cardMeta}>
            <Text style={styles.cardSubtitle}>Call Recording</Text>
            <Text style={styles.cardDuration}>{formatDuration(item.duration)}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.playBtn} onPress={() => handlePlay(item.id, item.recording_url, 'recording')}>
          <Ionicons name={isPlaying ? 'pause-circle' : 'play-circle'} size={32} color={colors.info} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderEmpty = (icon: string, text: string) => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconWrapper}>
        <Ionicons name={icon as any} size={48} color={colors.textMuted} />
      </View>
      <Text style={styles.emptyTitle}>{text}</Text>
      <Text style={styles.emptySubtitle}>Your activity will appear here</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Activity</Text>
      </View>

      <View style={styles.tabsWrapper}>
        <View style={styles.tabsContainer}>
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, activeTab === tab.key && styles.activeTab]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons 
                name={tab.icon as any} 
                size={16} 
                color={activeTab === tab.key ? colors.white : colors.textSecondary} 
              />
              <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : activeTab === 'history' ? (
        history.length === 0 ? renderEmpty('call-outline', 'No call history') : (
          <FlatList
            data={history}
            keyExtractor={item => item.id}
            renderItem={renderCallItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      ) : activeTab === 'voicemail' ? (
        voicemails.length === 0 ? renderEmpty('mail-outline', 'No voicemails') : (
          <FlatList
            data={voicemails}
            keyExtractor={item => item.id}
            renderItem={renderVoicemailItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      ) : (
        recordings.length === 0 ? renderEmpty('mic-outline', 'No recordings') : (
          <FlatList
            data={recordings}
            keyExtractor={item => item.id}
            renderItem={renderRecordingItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    backgroundColor: colors.surface,
  },
  headerTitle: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    color: colors.text,
  },
  tabsWrapper: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.gray[100],
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: borderRadius.md,
    gap: spacing.xs,
  },
  activeTab: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  tabText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  activeTabText: {
    color: colors.white,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    ...shadows.sm,
  },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconSuccess: {
    backgroundColor: colors.primaryLight,
  },
  iconMissed: {
    backgroundColor: colors.errorLight,
  },
  iconPrimary: {
    backgroundColor: colors.primary,
  },
  iconMuted: {
    backgroundColor: colors.gray[200],
  },
  iconInfo: {
    backgroundColor: colors.infoLight,
  },
  cardContent: {
    flex: 1,
    marginLeft: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  cardTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
    marginRight: spacing.sm,
  },
  unreadTitle: {
    fontWeight: '700',
  },
  cardTime: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  missedText: {
    color: colors.error,
  },
  cardDuration: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    backgroundColor: colors.gray[100],
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  callbackBtn: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playBtn: {
    padding: spacing.xs,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing['3xl'],
  },
  emptyIconWrapper: {
    width: 100,
    height: 100,
    borderRadius: borderRadius.full,
    backgroundColor: colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
});
