import React, { useEffect, useRef } from 'react';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuthStore } from '../src/stores/authStore';
import { COLORS } from '../src/constants/theme';

export default function RootLayout() {
  const router = useRouter();
  const { isLoading, isAuthenticated, checkAuth, login } = useAuthStore();
  const hasProcessedAuth = useRef(false);
  
  useEffect(() => {
    const initAuth = async () => {
      // Check if we have a session_id in the URL (OAuth callback)
      // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
      if (typeof window !== 'undefined' && window.location.hash) {
        const hash = window.location.hash;
        const sessionIdMatch = hash.match(/session_id=([^&]+)/);
        
        if (sessionIdMatch && !hasProcessedAuth.current) {
          hasProcessedAuth.current = true;
          const sessionId = sessionIdMatch[1];
          
          // Clear the hash from URL
          window.history.replaceState(null, '', window.location.pathname);
          
          // Process the session
          const success = await login(sessionId);
          if (success) {
            router.replace('/(tabs)');
          } else {
            router.replace('/login');
          }
          return;
        }
      }
      
      // Normal auth check
      const authenticated = await checkAuth();
      if (authenticated) {
        router.replace('/(tabs)');
      } else {
        router.replace('/login');
      }
    };
    
    initAuth();
  }, []);
  
  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }
  
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Stack.Screen name="login" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="ride" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
});
