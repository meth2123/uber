import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SPACING, BORDER_RADIUS, SHADOWS } from '../../src/constants/theme';
import { walletAPI } from '../../src/services/api';

interface Transaction {
  transaction_id: string;
  amount: number;
  type: string;
  status: string;
  payment_method?: string;
  created_at: string;
}

export default function WalletScreen() {
  const [wallet, setWallet] = useState<any>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const fetchWallet = async () => {
    try {
      const response = await walletAPI.get();
      setWallet(response.data.wallet);
      setTransactions(response.data.transactions || []);
    } catch (error) {
      console.error('Error fetching wallet:', error);
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    fetchWallet();
  }, []);
  
  const onRefresh = async () => {
    setRefreshing(true);
    await fetchWallet();
    setRefreshing(false);
  };
  
  const getTransactionIcon = (type: string) => {
    switch (type) {
      case 'payment':
        return 'arrow-down';
      case 'withdrawal':
        return 'arrow-up';
      case 'top_up':
        return 'add';
      case 'commission':
        return 'trending-down';
      default:
        return 'swap-horizontal';
    }
  };
  
  const getTransactionColor = (type: string) => {
    switch (type) {
      case 'payment':
      case 'top_up':
        return COLORS.success;
      case 'withdrawal':
      case 'commission':
        return COLORS.error;
      default:
        return COLORS.textSecondary;
    }
  };
  
  const getTransactionLabel = (type: string) => {
    switch (type) {
      case 'payment':
        return 'Paiement reçu';
      case 'withdrawal':
        return 'Retrait';
      case 'top_up':
        return 'Recharge';
      case 'commission':
        return 'Commission';
      default:
        return 'Transaction';
    }
  };
  
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }
  
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Portefeuille</Text>
        </View>
        
        {/* Balance Card */}
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Solde disponible</Text>
          <Text style={styles.balanceAmount}>
            {(wallet?.balance || 0).toLocaleString()} <Text style={styles.currency}>FCFA</Text>
          </Text>
          
          <View style={styles.balanceActions}>
            <TouchableOpacity style={styles.balanceAction}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.success + '20' }]}>
                <Ionicons name="add" size={24} color={COLORS.success} />
              </View>
              <Text style={styles.actionText}>Recharger</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.balanceAction}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.primary + '20' }]}>
                <Ionicons name="arrow-up" size={24} color={COLORS.primary} />
              </View>
              <Text style={styles.actionText}>Retirer</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.balanceAction}>
              <View style={[styles.actionIcon, { backgroundColor: COLORS.info + '20' }]}>
                <Ionicons name="swap-horizontal" size={24} color={COLORS.info} />
              </View>
              <Text style={styles.actionText}>Transférer</Text>
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Payment Methods */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Moyens de paiement</Text>
          
          <TouchableOpacity style={styles.paymentMethod}>
            <View style={[styles.paymentIcon, { backgroundColor: '#FF6600' }]}>
              <Text style={styles.paymentIconText}>W</Text>
            </View>
            <View style={styles.paymentInfo}>
              <Text style={styles.paymentName}>Wave</Text>
              <Text style={styles.paymentDesc}>Paiement mobile</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.paymentMethod}>
            <View style={[styles.paymentIcon, { backgroundColor: '#FF7900' }]}>
              <Text style={styles.paymentIconText}>OM</Text>
            </View>
            <View style={styles.paymentInfo}>
              <Text style={styles.paymentName}>Orange Money</Text>
              <Text style={styles.paymentDesc}>Paiement mobile</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.paymentMethod}>
            <View style={[styles.paymentIcon, { backgroundColor: '#00A8E8' }]}>
              <Text style={styles.paymentIconText}>FM</Text>
            </View>
            <View style={styles.paymentInfo}>
              <Text style={styles.paymentName}>Free Money</Text>
              <Text style={styles.paymentDesc}>Paiement mobile</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
        
        {/* Recent Transactions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Transactions récentes</Text>
          
          {transactions.length === 0 ? (
            <View style={styles.emptyTransactions}>
              <Ionicons name="receipt-outline" size={48} color={COLORS.textMuted} />
              <Text style={styles.emptyText}>Aucune transaction</Text>
            </View>
          ) : (
            transactions.map((txn) => (
              <View key={txn.transaction_id} style={styles.transaction}>
                <View style={[
                  styles.txnIcon,
                  { backgroundColor: getTransactionColor(txn.type) + '20' }
                ]}>
                  <Ionicons
                    name={getTransactionIcon(txn.type) as any}
                    size={20}
                    color={getTransactionColor(txn.type)}
                  />
                </View>
                <View style={styles.txnInfo}>
                  <Text style={styles.txnType}>{getTransactionLabel(txn.type)}</Text>
                  <Text style={styles.txnDate}>
                    {new Date(txn.created_at).toLocaleDateString('fr-FR')}
                  </Text>
                </View>
                <Text style={[
                  styles.txnAmount,
                  { color: getTransactionColor(txn.type) }
                ]}>
                  {txn.type === 'withdrawal' || txn.type === 'commission' ? '-' : '+'}
                  {txn.amount.toLocaleString()} FCFA
                </Text>
              </View>
            ))
          )}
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
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  title: {
    fontSize: FONTS.sizes.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  balanceCard: {
    backgroundColor: COLORS.primary,
    marginHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.xl,
    padding: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  balanceLabel: {
    fontSize: FONTS.sizes.sm,
    color: COLORS.white + 'CC',
  },
  balanceAmount: {
    fontSize: 36,
    fontWeight: '700',
    color: COLORS.white,
    marginTop: SPACING.xs,
  },
  currency: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '400',
  },
  balanceActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: SPACING.xl,
    paddingTop: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.white + '30',
  },
  balanceAction: {
    alignItems: 'center',
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  actionText: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.white,
  },
  section: {
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONTS.sizes.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  paymentMethod: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  paymentIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  paymentIconText: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '700',
    color: COLORS.white,
  },
  paymentInfo: {
    flex: 1,
  },
  paymentName: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  paymentDesc: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
  },
  emptyTransactions: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
  },
  emptyText: {
    fontSize: FONTS.sizes.md,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
  },
  transaction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: BORDER_RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  txnIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  txnInfo: {
    flex: 1,
  },
  txnType: {
    fontSize: FONTS.sizes.md,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  txnDate: {
    fontSize: FONTS.sizes.xs,
    color: COLORS.textSecondary,
  },
  txnAmount: {
    fontSize: FONTS.sizes.md,
    fontWeight: '600',
  },
});
