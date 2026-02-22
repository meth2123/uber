import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

// Add auth token to requests
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('session_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.error('Error getting token:', error);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      await AsyncStorage.removeItem('session_token');
      // You might want to redirect to login here
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  createSession: (sessionId: string) =>
    api.post('/auth/session', { session_id: sessionId }),
  getMe: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

// User API
export const userAPI = {
  updateProfile: (data: { phone?: string; name?: string }) =>
    api.put('/users/profile', data),
};

// Ride API
export const rideAPI = {
  estimate: (data: {
    origin_lat: number;
    origin_lng: number;
    origin_address: string;
    dest_lat: number;
    dest_lng: number;
    dest_address: string;
  }) => api.post('/rides/estimate', data),
  
  request: (data: {
    origin_lat: number;
    origin_lng: number;
    origin_address: string;
    dest_lat: number;
    dest_lng: number;
    dest_address: string;
    payment_method: string;
  }) => api.post('/rides/request', data),
  
  getActive: () => api.get('/rides/active'),
  getHistory: (limit?: number, skip?: number) =>
    api.get('/rides/history', { params: { limit, skip } }),
  cancel: (rideId: string) => api.post(`/rides/${rideId}/cancel`),
  rate: (rideId: string, rating: number, comment?: string) =>
    api.post(`/rides/${rideId}/rate`, { ride_id: rideId, rating, comment }),
};

// Driver API
export const driverAPI = {
  register: (data: { vehicle_plate: string; vehicle_model: string }) =>
    api.post('/drivers/register', data),
  updateStatus: (isOnline: boolean) =>
    api.put('/drivers/status', { is_online: isOnline }),
  updateLocation: (lat: number, lng: number) =>
    api.put('/drivers/location', { lat, lng }),
  getAvailableRides: () => api.get('/drivers/available-rides'),
  acceptRide: (rideId: string) =>
    api.post('/drivers/accept-ride', { ride_id: rideId }),
  arrivedAtPickup: (rideId: string) =>
    api.post(`/drivers/ride/${rideId}/arrived`),
  startRide: (rideId: string) =>
    api.post(`/drivers/ride/${rideId}/start`),
  completeRide: (rideId: string) =>
    api.post(`/drivers/ride/${rideId}/complete`),
  getEarnings: () => api.get('/drivers/earnings'),
};

// Wallet API
export const walletAPI = {
  get: () => api.get('/wallet'),
};

// Payment API
export const paymentAPI = {
  initiateMobileMoney: (rideId: string, provider: string) =>
    api.post(`/payments/mobile-money?ride_id=${rideId}&provider=${provider}`),
};

export default api;
