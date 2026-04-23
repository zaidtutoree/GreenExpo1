import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, SectionList, TouchableOpacity, TextInput, ActivityIndicator, Platform, StatusBar, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Audio } from 'expo-av';
import { colors, spacing, borderRadius } from '../../lib/theme';
import { getSupabaseClient } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { format, isToday, isYesterday } from 'date-fns';

type TabType = 'history' | 'voicemail' | 'recordings';

interface CallRecord {
  id: string;
  from_number?: string;
  to_number?: string;
  direction: 'inbound' | 'outbound' | 'missed' | string;
  status: string;
  duration: number;
  created_at: string;
  caller_name?: string | null;
}

export default function ActivityScreen() {
  const { user } = useAuth();
  const { tab } = useLocalSearchParams<{ tab?: TabType }>();
  const [activeTab, setActiveTab] = useState<TabType>(tab || 'history');
  const [rawData, setRawData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState<string | null>(null);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const soundRef = useRef<Audio.Sound | null>(null);
  const isSeeking = useRef(false);
  const trackWidthRef = useRef(0);

  const fetchData = async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    try {
      let result: any = { data: [] };
      if (activeTab === 'history') {
        result = await supabase.from('call_history').select('*').eq('user_id', user.id).neq('status', 'ringing').neq('status', 'connecting').order('created_at', { ascending: false });
      } else if (activeTab === 'voicemail') {
        result = await supabase.from('voicemails').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      } else {
        result = await supabase.from('call_recordings').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      }
      let data = result.data || [];

      // Enrich call history with contact names from user_contacts
      if (activeTab === 'history' && data.length > 0) {
        const { data: contacts } = await supabase
          .from('user_contacts')
          .select('name, phone_number')
          .eq('user_id', user.id);

        if (contacts && contacts.length > 0) {
          // Map all variants of each contact's phone number to their name
          const phoneToName: Record<string, string> = {};
          for (const c of contacts) {
            if (c.phone_number) {
              const digits = c.phone_number.replace(/[^0-9]/g, '');
              phoneToName[c.phone_number] = c.name;
              phoneToName[digits] = c.name;
              phoneToName['+' + digits] = c.name;
              phoneToName[c.phone_number.replace(/^\+/, '')] = c.name;
            }
          }

          data = data.map((item: any) => {
            if (item.caller_name) return item;
            const number = item.direction === 'outbound' ? item.to_number : item.from_number;
            if (!number) return item;
            const digits = number.replace(/[^0-9]/g, '');
            const name = phoneToName[number] || phoneToName[digits] || phoneToName['+' + digits] || null;
            return name ? { ...item, caller_name: name } : item;
          });
        }
      }

      setRawData(data);
    } catch (error) {
      console.log('Error fetching activity:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchData();
  }, [user, activeTab]);

  useFocusEffect(
    useCallback(() => {
      if (user) fetchData();
      return () => {
        // Stop audio when leaving the screen
        if (soundRef.current) {
          soundRef.current.unloadAsync();
          soundRef.current = null;
          setPlayingId(null);
        }
      };
    }, [user, activeTab])
  );

  const stopAudio = async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
      } catch (_) {}
      try {
        await soundRef.current.unloadAsync();
      } catch (_) {}
      soundRef.current = null;
    }
    setPlayingId(null);
    setPlaybackPosition(0);
    setPlaybackDuration(0);
  };

  const audioCache = useRef<Record<string, string>>({});

  const getRecordingUrl = async (item: any): Promise<string | null> => {
    const recordingId = item.recording_sid || item.recording_id;
    if (!recordingId) return null;

    // Return cached URL if available
    if (audioCache.current[recordingId]) return audioCache.current[recordingId];

    const supabase = getSupabaseClient();
    if (!supabase) return null;

    // Call edge function to get a fresh signed URL from Telnyx
    const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) return null;

    const response = await fetch(
      `${supabaseUrl}/functions/v1/telnyx-recording-url`,
      {
        method: 'POST',
        headers: {
          'apikey': supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recording_id: recordingId }),
      }
    );

    if (!response.ok) {
      let detail = `Server returned ${response.status}`;
      try {
        const errorBody = await response.json();
        detail = errorBody.error || JSON.stringify(errorBody);
      } catch (_) {}
      console.log('Edge function error detail:', detail);
      throw new Error(detail);
    }

    // Get the fresh download URL from the JSON response
    const data = await response.json();
    if (!data.url) throw new Error('No URL returned from edge function');

    audioCache.current[recordingId] = data.url;
    return data.url;
  };

  const playAudio = async (item: any) => {
    if (!item.recording_sid && !item.recording_id && !item.recording_url) {
      Alert.alert('No Audio', 'No recording available for this item.');
      return;
    }

    // If already playing this item, stop it
    if (playingId === item.id) {
      await stopAudio();
      return;
    }

    // Stop any currently playing audio
    await stopAudio();

    setAudioLoading(item.id);
    try {
      const audioUri = await getRecordingUrl(item);
      if (!audioUri) {
        Alert.alert('Playback Error', 'Could not get recording URL.');
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });

      const { sound, status } = await Audio.Sound.createAsync(
        { uri: audioUri },
        { shouldPlay: true, volume: 1.0 }
      );

      if (!status.isLoaded) {
        Alert.alert('Playback Error', 'Audio failed to load.');
        return;
      }

      soundRef.current = sound;
      setPlayingId(item.id);

      sound.setOnPlaybackStatusUpdate((s) => {
        if (s.isLoaded) {
          if (!isSeeking.current) {
            setPlaybackPosition(s.positionMillis);
          }
          if (s.durationMillis) {
            setPlaybackDuration(s.durationMillis);
          }
          if (s.didJustFinish) {
            stopAudio();
          }
        }
      });
    } catch (error: any) {
      console.log('Audio playback error:', error);
      Alert.alert('Playback Error', error.message || 'Could not play audio.');
    } finally {
      setAudioLoading(null);
    }
  };

  const seekTo = async (positionMs: number) => {
    if (soundRef.current) {
      isSeeking.current = true;
      setPlaybackPosition(positionMs);
      await soundRef.current.setPositionAsync(positionMs);
      isSeeking.current = false;
    }
  };

  const formatMs = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  const sections = useMemo(() => {
    const filtered = rawData.filter(item => {
      const isOutbound = item.direction === 'outbound';
      const number = isOutbound ? item.to_number : item.from_number;
      const term = search.toLowerCase();
      return (
        item.caller_name?.toLowerCase().includes(term) ||
        number?.toLowerCase().includes(term)
      );
    });

    const groups: Record<string, any[]> = {};
    filtered.forEach(item => {
      const date = new Date(item.created_at);
      let title = '';
      if (isToday(date)) title = 'TODAY';
      else if (isYesterday(date)) title = 'YESTERDAY';
      else title = format(date, 'MMMM d').toUpperCase();

      if (!groups[title]) groups[title] = [];
      groups[title].push(item);
    });

    return Object.keys(groups).map(key => ({
      title: key,
      data: groups[key],
    }));
  }, [rawData, search]);

  const renderActivityItem = ({ item }: { item: any }) => {
    const isOutbound = item.direction === 'outbound';
    // Outbound calls are never "missed" — only inbound unanswered calls are missed
    // Webhook may set status to 'missed', 'no-answer', 'busy', or 'failed' for unanswered inbound
    const isMissed = !isOutbound && (item.status === 'missed' || item.status === 'no-answer' || item.status === 'busy' || item.status === 'failed' || item.direction === 'missed' || (!item.duration && item.status !== 'completed' && item.status !== 'in-progress'));
    const number = isOutbound ? item.to_number : item.from_number;
    const name = item.caller_name || number || 'Unknown';
    const date = new Date(item.created_at);

    let displayTime = '';
    if (isToday(date)) displayTime = format(date, 'HH:mm');
    else if (isYesterday(date)) displayTime = 'Yesterday';
    else displayTime = format(date, 'MMM d');

    const durationStr = item.duration ? `${Math.floor(item.duration / 60)}m ${item.duration % 60}s` : '';

    // Determine icon based on tab type
    let iconName: keyof typeof Ionicons.glyphMap = 'call-outline';
    let iconColor = '#ADB5BD';
    let iconBg = '#F8F9FA';

    if (activeTab === 'history') {
      if (isMissed) {
        iconName = 'arrow-down-outline';
        iconColor = '#EF4444';
        iconBg = '#FEF2F2';
      } else if (isOutbound) {
        iconName = 'arrow-up-outline';
        iconColor = '#3B82F6';
        iconBg = '#EFF6FF';
      } else {
        iconName = 'arrow-down-outline';
        iconColor = '#10B981';
        iconBg = '#ECFDF5';
      }
    } else if (activeTab === 'voicemail') {
      iconName = 'mic-outline';
      iconColor = '#8B5CF6';
      iconBg = '#F5F3FF';
    } else {
      iconName = 'disc-outline';
      iconColor = '#F59E0B';
      iconBg = '#FFFBEB';
    }

    // Subtitle text varies by tab
    let subtitleText = '';
    if (activeTab === 'history') {
      subtitleText = isMissed ? 'Missed' : (isOutbound ? 'Outgoing' : 'Incoming');
      if (!isMissed && durationStr) subtitleText += ` · ${durationStr}`;
    } else if (activeTab === 'voicemail') {
      subtitleText = durationStr ? `Duration: ${durationStr}` : 'Voicemail';
    } else {
      subtitleText = durationStr ? `Duration: ${durationStr}` : 'Recording';
    }

    const hasAudio = (activeTab === 'voicemail' || activeTab === 'recordings') && item.recording_url;
    const isPlaying = playingId === item.id;
    const isLoadingAudio = audioLoading === item.id;
    const progress = isPlaying && playbackDuration > 0 ? playbackPosition / playbackDuration : 0;

    return (
      <View style={styles.activityRow}>
        <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
          <Ionicons name={iconName} size={20} color={iconColor} />
        </View>

        <View style={styles.mainContent}>
          <View style={styles.topRow}>
            <Text style={[styles.title, isMissed && activeTab === 'history' && styles.missedTitle]}>{name}</Text>
            <Text style={styles.timeText}>{displayTime}</Text>
          </View>

          <View style={styles.bottomRow}>
            <Text style={styles.subtitle}>{subtitleText}</Text>
            <View style={styles.rowActions}>
              {hasAudio && (
                <TouchableOpacity
                  style={[styles.playButton, isPlaying && styles.playButtonActive]}
                  onPress={() => playAudio(item)}
                  disabled={isLoadingAudio}
                >
                  {isLoadingAudio ? (
                    <ActivityIndicator size={14} color={colors.primary} />
                  ) : (
                    <Ionicons
                      name={isPlaying ? 'stop-circle' : 'play-circle'}
                      size={28}
                      color={isPlaying ? '#EF4444' : colors.primary}
                    />
                  )}
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.infoButton}>
                <Ionicons name="information-circle-outline" size={22} color="#ADB5BD" />
              </TouchableOpacity>
            </View>
          </View>

          {isPlaying && playbackDuration > 0 && (
            <View style={styles.playerBar}>
              <Text style={styles.playerTime}>{formatMs(playbackPosition)}</Text>
              <View
                style={styles.progressTrack}
                onStartShouldSetResponder={() => true}
                onResponderRelease={(e) => {
                  const locationX = e.nativeEvent.locationX;
                  // Approximate: the track has horizontal padding of 0, full width
                  // We measure using the onLayout stored width
                  if (trackWidthRef.current > 0) {
                    const ratio = Math.max(0, Math.min(1, locationX / trackWidthRef.current));
                    seekTo(ratio * playbackDuration);
                  }
                }}
                onLayout={(e) => { trackWidthRef.current = e.nativeEvent.layout.width; }}
              >
                <View style={styles.progressBackground}>
                  <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                </View>
                <View style={[styles.progressThumb, { left: `${progress * 100}%` }]} />
              </View>
              <Text style={styles.playerTime}>{formatMs(playbackDuration)}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.pageTitle}>Activity</Text>
      </View>

      <View style={styles.segmentContainer}>
        <View style={styles.pillBox}>
          {['history', 'voicemail', 'recordings'].map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setActiveTab(t as any)}
              style={[styles.pill, activeTab === t && styles.activePill]}
            >
              <Text style={[styles.pillText, activeTab === t && styles.activePillText]}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#ADB5BD" />
          <TextInput
            style={styles.searchInput}
            placeholder={`Search ${activeTab}`}
            placeholderTextColor="#ADB5BD"
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderActivityItem}
          renderSectionHeader={({ section: { title } }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>{title}</Text>
            </View>
          )}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No activity found</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  pageTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#0D1B2A',
  },
  segmentContainer: {
    paddingHorizontal: 20,
    marginBottom: 15,
  },
  pillBox: {
    flexDirection: 'row',
    backgroundColor: '#F1F3F5',
    borderRadius: 12,
    padding: 4,
  },
  pill: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
  },
  activePill: {
    backgroundColor: colors.primary, // Vibrant Green Active State
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  pillText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6C757D',
  },
  activePillText: {
    color: '#FFF',
  },
  searchContainer: {
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  searchBar: {
    height: 44,
    backgroundColor: '#F8F9FA',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#000',
  },
  listContent: {
    paddingBottom: 40,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  sectionHeaderText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ADB5BD',
    letterSpacing: 1,
  },
  activityRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  mainContent: {
    flex: 1,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F3F5',
    paddingBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1B263B',
  },
  missedTitle: {
    color: colors.primary, // Based on image, missed names are green
  },
  timeText: {
    fontSize: 13,
    color: '#ADB5BD',
    fontWeight: '500',
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#ADB5BD',
    fontWeight: '500',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playButton: {
    padding: 2,
  },
  playButtonActive: {
    opacity: 1,
  },
  infoButton: {
    padding: 2,
  },
  playerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  playerTime: {
    fontSize: 11,
    fontWeight: '600',
    color: '#ADB5BD',
    minWidth: 32,
    textAlign: 'center',
  },
  progressTrack: {
    flex: 1,
    height: 28,
    justifyContent: 'center',
  },
  progressBackground: {
    height: 4,
    backgroundColor: '#E9ECEF',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  progressThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.primary,
    marginLeft: -7,
    top: 7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 40,
  },
  emptyText: {
    color: '#ADB5BD',
    fontSize: 15,
  },
});
