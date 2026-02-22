import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authAPI } from '../services/api';

interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string;
  phone?: string;
  role: string;
  rating: number;
  total_rides: number;
}

interface Driver {
  driver_id: string;
  user_id: string;
  kyc_status: string;
  vehicle_plate?: string;
  vehicle_model?: string;
  is_online: boolean;
  wallet_balance: number;
}

interface Wallet {
  wallet_id: string;
  user_id: string;
  balance: number;
  currency: string;
}

interface AuthState {
  user: User | null;
  driver: Driver | null;
  wallet: Wallet | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  
  setUser: (user: User | null) => void;
  setDriver: (driver: Driver | null) => void;
  setWallet: (wallet: Wallet | null) => void;
  setLoading: (loading: boolean) => void;
  
  login: (sessionId: string) => Promise<boolean>;
  checkAuth: () => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  driver: null,
  wallet: null,
  isLoading: true,
  isAuthenticated: false,
  
  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setDriver: (driver) => set({ driver }),
  setWallet: (wallet) => set({ wallet }),
  setLoading: (isLoading) => set({ isLoading }),
  
  login: async (sessionId: string) => {
    try {
      set({ isLoading: true });
      const response = await authAPI.createSession(sessionId);
      
      if (response.data.success) {
        const { user } = response.data;
        set({ 
          user, 
          isAuthenticated: true,
          isLoading: false 
        });
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login error:', error);
      set({ isLoading: false });
      return false;
    }
  },
  
  checkAuth: async () => {
    try {
      set({ isLoading: true });
      const response = await authAPI.getMe();
      
      if (response.data.user) {
        set({
          user: response.data.user,
          driver: response.data.driver,
          wallet: response.data.wallet,
          isAuthenticated: true,
          isLoading: false,
        });
        return true;
      }
      return false;
    } catch (error) {
      console.error('Auth check error:', error);
      set({
        user: null,
        driver: null,
        wallet: null,
        isAuthenticated: false,
        isLoading: false,
      });
      return false;
    }
  },
  
  logout: async () => {
    try {
      await authAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      await AsyncStorage.removeItem('session_token');
      set({
        user: null,
        driver: null,
        wallet: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },
}));
