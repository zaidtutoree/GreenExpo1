import { Stack, useRouter, useSegments } from 'expo-router';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { CallProvider } from '../contexts/CallContext';
import IncomingCallModal from '../components/IncomingCallModal';
import { useEffect } from 'react';

function RootLayoutNav() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inTabs = segments[0] === '(tabs)';
    const inCallScreen = segments[0] === 'call-screen';

    if (!isAuthenticated && inTabs) {
      router.replace('/');
    } else if (isAuthenticated && !inTabs && !inCallScreen) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isLoading, segments]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="call-screen"
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack>
      <IncomingCallModal />
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <CallProvider>
        <RootLayoutNav />
      </CallProvider>
    </AuthProvider>
  );
}
