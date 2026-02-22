import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, FONTS, SPACING, BORDER_RADIUS, SHADOWS } from '../../src/constants/theme';
import { LocationInput } from '../../src/components/LocationInput';
import { Button } from '../../src/components/Button';
import { useAuthStore } from '../../src/stores/authStore';
import { useRideStore } from '../../src/stores/rideStore';
import * as Location from 'expo-location';

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    origin,
    destination,
    estimate,
    activeRide,
    setOrigin,
    setDestination,
    getEstimate,
    getActiveRide,
    isLoading,
  } = useRideStore();
  
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  
  useEffect(() => {
    // Check for active ride on mount
    getActiveRide();
  }, []);
  
  useEffect(() => {
    // If there's an active ride, redirect to ride screen
    if (activeRide) {
      router.push('/ride');
    }
  }, [activeRide]);
  
  const getCurrentLocation = async () => {
    try {
      setLocationLoading(true);
      
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission refusée', 'Nous avons besoin de votre position pour trouver des conducteurs.');
        return;
      }
      
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      // Reverse geocode to get address
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${location.coords.latitude}&lon=${location.coords.longitude}`,
        {
          headers: { 'Accept-Language': 'fr' },
        }
      );
      const data = await response.json();
      
      const address = data.display_name?.split(',').slice(0, 3).join(',') || 'Position actuelle';
      
      setOrigin({
        lat: location.coords.latitude,
        lng: location.coords.longitude,
        address,
      });
      setOriginText(address);
    } catch (error) {
      console.error('Location error:', error);
      Alert.alert('Erreur', 'Impossible de récupérer votre position.');
    } finally {
      setLocationLoading(false);
    }
  };
  
  const handleGetEstimate = async () => {
    if (!origin || !destination) {
      Alert.alert('Erreur', 'Veuillez sélectionner une origine et une destination.');
      return;
    }
    
    const result = await getEstimate();
    if (result) {
      router.push('/ride');
    }
  };
  
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Bonjour,</Text>
            <Text style={styles.userName}>{user?.name?.split(' ')[0] || 'Utilisateur'} 👋</Text>
          </View>
          <TouchableOpacity style={styles.notificationBtn}>
            <Ionicons name="notifications-outline" size={24} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>
        
        {/* Booking Card */}
        <View style={styles.bookingCard}>
          <Text style={styles.cardTitle}>Où allez-vous ?</Text>
          
          <View style={styles.inputsContainer}>
            <View style={styles.inputWrapper}>
              <LocationInput
                placeholder="Point de départ"
                value={originText}
                onChangeText={setOriginText}
                onSelectLocation={setOrigin}
                icon="location"
                iconColor={COLORS.accent}
              />
              <TouchableOpacity
                style={styles.gpsButton}
                onPress={getCurrentLocation}
                disabled={locationLoading}
              >
                {locationLoading ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <Ionicons name="navigate" size={20} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            </View>
            
            <View style={styles.inputDivider}>
              <View style={styles.dividerLine} />
            </View>
            
            <LocationInput
              placeholder="Destination"
              value={destText}
              onChangeText={setDestText}
              onSelectLocation={setDestination}
              icon="flag"
              iconColor={COLORS.primary}
            />
          </View>
          
          <Button
            title="Rechercher un Tiak-Tiak"
            onPress={handleGetEstimate}
            loading={isLoading}
            disabled={!origin || !destination}
            style={styles.searchButton}
          />
        </View>
        
        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Actions rapides</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity style={styles.actionItem}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.primary + '20' }]}>
                <Ionicons name="star" size={24} color={COLORS.primary} />
              </View>
              <Text style={styles.actionText}>Favoris</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.actionItem}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.accent + '20' }]}>
                <Ionicons name="business" size={24} color={COLORS.accent} />
              </View>
              <Text style={styles.actionText}>Travail</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.actionItem}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.success + '20' }]}>
                <Ionicons name="home" size={24} color={COLORS.success} />
              </View>
              <Text style={styles.actionText}>Maison</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.actionItem}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.warning + '20' }]}>
                <Ionicons name="time" size={24} color={COLORS.warning} />
              </View>
              <Text style={styles.actionText}>Programmer</Text>
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Promo Banner */}
        <View style={styles.promoBanner}>
          <View style={styles.promoContent}>
            <Ionicons name="gift" size={32} color={COLORS.white} />
            <View style={styles.promoText}>
              <Text style={styles.promoTitle}>Première course gratuite !</Text>
              <Text style={styles.promoDesc}>Jusqu'à 2000 FCFA de réduction</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.promoButton}>
            <Text style={styles.promoButtonText}>Profiter</Text>
          </TouchableOpacity>
        </View>
        
        {/* Safety Section */}
        <View style={styles.safetySection}>
          <Text style={styles.sectionTitle}>Sécurité</Text>
          <View style={styles.safetyCard}>
            <View style={styles.safetyItem}>
              <Ionicons name="shield-checkmark" size={24} color={COLORS.success} />
              <Text style={styles.safetyText}>Conducteurs vérifiés</Text>
            </View>
            <View style={styles.safetyItem}>
              <Ionicons name="call" size={24} color={COLORS.info} />
              <Text style={styles.safetyText}>Assistance 24/7</Text>
            </View>
            <View style={styles.safetyItem}>
              <Ionicons name="share-social" size={24} color={COLORS.primary} />
              <Text style={styles.safetyText}>Partage de trajet</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
    paddingHorizontal: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
  greeting: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  userName: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  notificationBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bookingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    ...SHADOWS.medium,
  },
  cardTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  inputsContainer: {
    marginBottom: SPACING.lg,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  gpsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputDivider: {
    paddingLeft: SPACING.xl,
    paddingVertical: SPACING.xs,
  },
  dividerLine: {
    width: 2,
    height: 20,
    backgroundColor: COLORS.border,
  },
  searchButton: {
    marginTop: SPACING.sm,
  },
  quickActions: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  actionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionItem: {
    alignItems: 'center',
    width: '22%',
  },
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  actionText: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  promoBanner: {
    backgroundColor: COLORS.primary,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  promoContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  promoText: {
    marginLeft: SPACING.md,
  },
  promoTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  promoDesc: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.white + 'CC',
  },
  promoButton: {
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
  },
  promoButtonText: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '600',
    color: COLORS.primary,
  },
  safetySection: {
    marginBottom: SPACING.xxl,
  },
  safetyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
  },
  safetyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  safetyText: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textPrimary,
  },
});
