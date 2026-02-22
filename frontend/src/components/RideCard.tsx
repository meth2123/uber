import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, BORDER_RADIUS, FONTS, SPACING, SHADOWS } from '../constants/theme';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface RideCardProps {
  ride: {
    ride_id: string;
    origin_address: string;
    dest_address: string;
    price: number;
    status: string;
    distance_km: number;
    duration_min: number;
    created_at: string;
    payment_method: string;
  };
  onPress?: () => void;
}

export const RideCard: React.FC<RideCardProps> = ({ ride, onPress }) => {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return COLORS.success;
      case 'cancelled':
        return COLORS.error;
      case 'in_progress':
        return COLORS.primary;
      default:
        return COLORS.warning;
    }
  };
  
  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return 'Terminée';
      case 'cancelled':
        return 'Annulée';
      case 'in_progress':
        return 'En cours';
      case 'pending':
        return 'En attente';
      case 'accepted':
        return 'Acceptée';
      case 'driver_arrived':
        return 'Conducteur arrivé';
      default:
        return status;
    }
  };
  
  const getPaymentIcon = (method: string) => {
    switch (method) {
      case 'wave':
        return 'card';
      case 'orange_money':
        return 'phone-portrait';
      case 'free_money':
        return 'phone-portrait';
      case 'wallet':
        return 'wallet';
      default:
        return 'cash';
    }
  };
  
  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.header}>
        <Text style={styles.date}>
          {format(new Date(ride.created_at), 'dd MMM yyyy, HH:mm', { locale: fr })}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(ride.status) + '20' }]}>
          <Text style={[styles.statusText, { color: getStatusColor(ride.status) }]}>
            {getStatusText(ride.status)}
          </Text>
        </View>
      </View>
      
      <View style={styles.locations}>
        <View style={styles.locationRow}>
          <View style={[styles.dot, { backgroundColor: COLORS.accent }]} />
          <Text style={styles.locationText} numberOfLines={1}>
            {ride.origin_address}
          </Text>
        </View>
        <View style={styles.locationLine} />
        <View style={styles.locationRow}>
          <View style={[styles.dot, { backgroundColor: COLORS.primary }]} />
          <Text style={styles.locationText} numberOfLines={1}>
            {ride.dest_address}
          </Text>
        </View>
      </View>
      
      <View style={styles.footer}>
        <View style={styles.infoItem}>
          <Ionicons name="navigate" size={14} color={COLORS.textSecondary} />
          <Text style={styles.infoText}>{ride.distance_km.toFixed(1)} km</Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name="time" size={14} color={COLORS.textSecondary} />
          <Text style={styles.infoText}>{ride.duration_min} min</Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name={getPaymentIcon(ride.payment_method) as any} size={14} color={COLORS.textSecondary} />
          <Text style={styles.infoText}>{ride.payment_method}</Text>
        </View>
        <Text style={styles.price}>{ride.price.toLocaleString()} FCFA</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.small,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  date: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.textSecondary,
  },
  statusBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.sm,
  },
  statusText: {
    fontSize: FONTS.sizes.xs,
    fontWeight: '600',
  },
  locations: {
    marginBottom: SPACING.md,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  locationLine: {
    width: 2,
    height: 20,
    backgroundColor: COLORS.border,
    marginLeft: 4,
    marginVertical: 2,
  },
  locationText: {
    flex: 1,
    fontSize: FONTS.sizes.sm,
    color: COLORS.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  infoText: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
  },
  price: {
    flex: 1,
    textAlign: 'right',
    fontSize: FONTS.sizes.lg,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
