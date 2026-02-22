import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS, FONTS, SPACING, BORDER_RADIUS, SHADOWS } from '../src/constants/theme';
import { Button } from '../src/components/Button';
import { useRideStore } from '../src/stores/rideStore';
import { paymentAPI } from '../src/services/api';

const PAYMENT_METHODS = [
  { id: 'cash', name: 'Espèces', icon: 'cash', color: COLORS.success },
  { id: 'wave', name: 'Wave', icon: 'card', color: '#FF6600' },
  { id: 'orange_money', name: 'Orange Money', icon: 'phone-portrait', color: '#FF7900' },
  { id: 'free_money', name: 'Free Money', icon: 'phone-portrait', color: '#00A8E8' },
];

export default function RideScreen() {
  const router = useRouter();
  const {
    origin,
    destination,
    estimate,
    activeRide,
    rideDriver,
    isLoading,
    requestRide,
    getActiveRide,
    cancelRide,
    rateRide,
    clearRide,
  } = useRideStore();
  
  const [selectedPayment, setSelectedPayment] = useState('cash');
  const [rideStatus, setRideStatus] = useState<'estimate' | 'searching' | 'active' | 'completed'>('estimate');
  const [rating, setRating] = useState(5);
  
  useEffect(() => {
    // Poll for ride updates
    const interval = setInterval(() => {
      if (activeRide && activeRide.status !== 'completed') {
        getActiveRide();
      }
    }, 5000);
    
    return () => clearInterval(interval);
  }, [activeRide]);
  
  useEffect(() => {
    if (activeRide) {
      if (activeRide.status === 'completed') {
        setRideStatus('completed');
      } else {
        setRideStatus('active');
      }
    } else if (estimate) {
      setRideStatus('estimate');
    }
  }, [activeRide, estimate]);
  
  const handleRequestRide = async () => {
    setRideStatus('searching');
    const success = await requestRide(selectedPayment);
    if (success) {
      setRideStatus('active');
    } else {
      setRideStatus('estimate');
    }
  };
  
  const handleCancelRide = () => {
    Alert.alert(
      'Annuler la course',
      'Voulez-vous vraiment annuler cette course ?',
      [
        { text: 'Non', style: 'cancel' },
        {
          text: 'Oui, annuler',
          style: 'destructive',
          onPress: async () => {
            if (activeRide) {
              await cancelRide(activeRide.ride_id);
            }
            clearRide();
            router.back();
          },
        },
      ]
    );
  };
  
  const handleSubmitRating = async () => {
    if (activeRide) {
      await rateRide(activeRide.ride_id, rating);
    }
    clearRide();
    router.back();
  };
  
  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Recherche d\'un conducteur...';
      case 'accepted':
        return 'Conducteur en route vers vous';
      case 'driver_arrived':
        return 'Le conducteur est arrivé !';
      case 'in_progress':
        return 'Course en cours';
      case 'completed':
        return 'Course terminée';
      default:
        return status;
    }
  };
  
  const renderEstimate = () => (
    <>
      {/* Route Summary */}
      <View style={styles.routeCard}>
        <View style={styles.routePoint}>
          <View style={[styles.dot, { backgroundColor: COLORS.accent }]} />
          <View style={styles.routeInfo}>
            <Text style={styles.routeLabel}>Départ</Text>
            <Text style={styles.routeAddress} numberOfLines={2}>
              {origin?.address || 'Non défini'}
            </Text>
          </View>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routePoint}>
          <View style={[styles.dot, { backgroundColor: COLORS.primary }]} />
          <View style={styles.routeInfo}>
            <Text style={styles.routeLabel}>Destination</Text>
            <Text style={styles.routeAddress} numberOfLines={2}>
              {destination?.address || 'Non défini'}
            </Text>
          </View>
        </View>
      </View>
      
      {/* Price Estimate */}
      {estimate && (
        <View style={styles.priceCard}>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Prix estimé</Text>
            <Text style={styles.priceValue}>
              {estimate.price.toLocaleString()} <Text style={styles.currency}>FCFA</Text>
            </Text>
          </View>
          <View style={styles.priceDetails}>
            <View style={styles.priceDetail}>
              <Ionicons name="navigate" size={16} color={COLORS.textSecondary} />
              <Text style={styles.priceDetailText}>{estimate.distance_km.toFixed(1)} km</Text>
            </View>
            <View style={styles.priceDetail}>
              <Ionicons name="time" size={16} color={COLORS.textSecondary} />
              <Text style={styles.priceDetailText}>~{estimate.duration_min} min</Text>
            </View>
            <View style={styles.priceDetail}>
              <Ionicons name="people" size={16} color={COLORS.textSecondary} />
              <Text style={styles.priceDetailText}>
                {estimate.available_drivers.length} conducteur(s)
              </Text>
            </View>
          </View>
        </View>
      )}
      
      {/* Payment Methods */}
      <View style={styles.paymentSection}>
        <Text style={styles.sectionTitle}>Mode de paiement</Text>
        <View style={styles.paymentGrid}>
          {PAYMENT_METHODS.map((method) => (
            <TouchableOpacity
              key={method.id}
              style={[
                styles.paymentOption,
                selectedPayment === method.id && styles.paymentSelected,
              ]}
              onPress={() => setSelectedPayment(method.id)}
            >
              <Ionicons
                name={method.icon as any}
                size={24}
                color={selectedPayment === method.id ? COLORS.primary : method.color}
              />
              <Text style={[
                styles.paymentName,
                selectedPayment === method.id && styles.paymentNameSelected,
              ]}>
                {method.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      
      {/* Request Button */}
      <View style={styles.footer}>
        <Button
          title="Demander un Tiak-Tiak"
          onPress={handleRequestRide}
          loading={isLoading}
          size="large"
        />
      </View>
    </>
  );
  
  const renderSearching = () => (
    <View style={styles.searchingContainer}>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text style={styles.searchingTitle}>Recherche en cours...</Text>
      <Text style={styles.searchingText}>
        Nous cherchons le conducteur le plus proche pour vous.
      </Text>
      <Button
        title="Annuler"
        variant="outline"
        onPress={handleCancelRide}
        style={styles.cancelButton}
      />
    </View>
  );
  
  const renderActiveRide = () => (
    <>
      {/* Status */}
      <View style={styles.statusCard}>
        <View style={[
          styles.statusIndicator,
          { backgroundColor: activeRide?.status === 'in_progress' ? COLORS.success : COLORS.primary }
        ]} />
        <Text style={styles.statusText}>
          {getStatusText(activeRide?.status || '')}
        </Text>
      </View>
      
      {/* Driver Info */}
      {rideDriver && (
        <View style={styles.driverCard}>
          <View style={styles.driverAvatar}>
            <Ionicons name="person" size={32} color={COLORS.textMuted} />
          </View>
          <View style={styles.driverInfo}>
            <Text style={styles.driverName}>{rideDriver.name}</Text>
            <View style={styles.driverRating}>
              <Ionicons name="star" size={14} color={COLORS.warning} />
              <Text style={styles.driverRatingText}>{rideDriver.rating?.toFixed(1) || '5.0'}</Text>
            </View>
            <Text style={styles.vehiclePlate}>{rideDriver.vehicle_plate}</Text>
          </View>
          <View style={styles.driverActions}>
            <TouchableOpacity style={styles.driverAction}>
              <Ionicons name="call" size={24} color={COLORS.success} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.driverAction}>
              <Ionicons name="chatbubble" size={24} color={COLORS.info} />
            </TouchableOpacity>
          </View>
        </View>
      )}
      
      {/* Ride Details */}
      <View style={styles.rideDetails}>
        <View style={styles.rideDetailRow}>
          <Text style={styles.rideDetailLabel}>Prix</Text>
          <Text style={styles.rideDetailValue}>
            {activeRide?.price.toLocaleString()} FCFA
          </Text>
        </View>
        <View style={styles.rideDetailRow}>
          <Text style={styles.rideDetailLabel}>Paiement</Text>
          <Text style={styles.rideDetailValue}>
            {PAYMENT_METHODS.find(p => p.id === activeRide?.payment_method)?.name || activeRide?.payment_method}
          </Text>
        </View>
      </View>
      
      {/* SOS & Share */}
      <View style={styles.safetyActions}>
        <TouchableOpacity style={styles.safetyBtn}>
          <Ionicons name="share-social" size={20} color={COLORS.info} />
          <Text style={styles.safetyBtnText}>Partager le trajet</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.safetyBtn, styles.sosBtn]}>
          <Ionicons name="warning" size={20} color={COLORS.error} />
          <Text style={[styles.safetyBtnText, { color: COLORS.error }]}>SOS</Text>
        </TouchableOpacity>
      </View>
      
      {/* Cancel Button */}
      {activeRide?.status !== 'in_progress' && (
        <Button
          title="Annuler la course"
          variant="outline"
          onPress={handleCancelRide}
          style={styles.cancelRideBtn}
        />
      )}
    </>
  );
  
  const renderCompleted = () => (
    <View style={styles.completedContainer}>
      <View style={styles.completedIcon}>
        <Ionicons name="checkmark-circle" size={80} color={COLORS.success} />
      </View>
      <Text style={styles.completedTitle}>Course terminée !</Text>
      <Text style={styles.completedPrice}>
        {activeRide?.price.toLocaleString()} FCFA
      </Text>
      
      {/* Rating */}
      <View style={styles.ratingSection}>
        <Text style={styles.ratingTitle}>Notez votre conducteur</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity key={star} onPress={() => setRating(star)}>
              <Ionicons
                name={star <= rating ? 'star' : 'star-outline'}
                size={40}
                color={COLORS.warning}
              />
            </TouchableOpacity>
          ))}
        </View>
      </View>
      
      <Button
        title="Terminer"
        onPress={handleSubmitRating}
        size="large"
        style={styles.finishBtn}
      />
    </View>
  );
  
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (rideStatus === 'estimate') {
              clearRide();
            }
            router.back();
          }}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {rideStatus === 'estimate' ? 'Confirmation' :
           rideStatus === 'searching' ? 'Recherche' :
           rideStatus === 'completed' ? 'Terminé' : 'Votre course'}
        </Text>
        <View style={styles.placeholder} />
      </View>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {rideStatus === 'estimate' && renderEstimate()}
        {rideStatus === 'searching' && renderSearching()}
        {rideStatus === 'active' && renderActiveRide()}
        {rideStatus === 'completed' && renderCompleted()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
    padding: SPACING.md,
  },
  routeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  routeInfo: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  routeLabel: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
  },
  routeAddress: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  routeLine: {
    width: 2,
    height: 30,
    backgroundColor: COLORS.border,
    marginLeft: 5,
    marginVertical: SPACING.xs,
  },
  priceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  priceValue: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '700',
    color: COLORS.primary,
  },
  currency: {
    fontSize: FONTS.sizes.md,
    fontWeight: '400',
  },
  priceDetails: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  priceDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  priceDetailText: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
  },
  paymentSection: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  paymentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  paymentOption: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  paymentSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary + '10',
  },
  paymentName: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  paymentNameSelected: {
    color: COLORS.primary,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: SPACING.lg,
  },
  searchingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: SPACING.xxl * 2,
  },
  searchingTitle: {
    fontSize: FONTS.sizes.xl,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: SPACING.lg,
  },
  searchingText: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  cancelButton: {
    marginTop: SPACING.xl,
    minWidth: 150,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: SPACING.md,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusText: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  driverAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  driverInfo: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  driverName: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  driverRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  driverRatingText: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
  },
  vehiclePlate: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: SPACING.xs,
  },
  driverActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  driverAction: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rideDetails: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  rideDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  rideDetailLabel: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
  },
  rideDetailValue: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  safetyActions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  safetyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
  },
  sosBtn: {
    backgroundColor: COLORS.error + '15',
  },
  safetyBtnText: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '600',
    color: COLORS.info,
  },
  cancelRideBtn: {
    marginTop: SPACING.md,
  },
  completedContainer: {
    alignItems: 'center',
    paddingTop: SPACING.xxl,
  },
  completedIcon: {
    marginBottom: SPACING.lg,
  },
  completedTitle: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  completedPrice: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: SPACING.sm,
  },
  ratingSection: {
    alignItems: 'center',
    marginTop: SPACING.xxl,
    marginBottom: SPACING.xl,
  },
  ratingTitle: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  stars: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  finishBtn: {
    width: '100%',
  },
});
