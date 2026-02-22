import { create } from 'zustand';
import { rideAPI, driverAPI } from '../services/api';

interface Location {
  lat: number;
  lng: number;
  address: string;
}

interface Driver {
  driver_id: string;
  name: string;
  picture?: string;
  rating: number;
  vehicle_plate?: string;
  vehicle_model?: string;
  distance_km?: number;
  eta_min?: number;
  current_lat?: number;
  current_lng?: number;
  phone?: string;
}

interface Passenger {
  name: string;
  picture?: string;
  rating: number;
  phone?: string;
}

interface Ride {
  ride_id: string;
  passenger_id: string;
  driver_id?: string;
  status: string;
  origin_lat: number;
  origin_lng: number;
  origin_address: string;
  dest_lat: number;
  dest_lng: number;
  dest_address: string;
  distance_km: number;
  duration_min: number;
  price: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
}

interface RideEstimate {
  price: number;
  distance_km: number;
  duration_min: number;
  commission: number;
  breakdown: {
    base_fare: number;
    distance_cost: number;
    time_cost: number;
  };
  available_drivers: Driver[];
  currency: string;
}

interface RideState {
  origin: Location | null;
  destination: Location | null;
  estimate: RideEstimate | null;
  activeRide: Ride | null;
  rideDriver: Driver | null;
  ridePassenger: Passenger | null;
  availableRides: Ride[];
  rideHistory: Ride[];
  isLoading: boolean;
  error: string | null;
  
  setOrigin: (location: Location | null) => void;
  setDestination: (location: Location | null) => void;
  
  getEstimate: () => Promise<RideEstimate | null>;
  requestRide: (paymentMethod: string) => Promise<boolean>;
  getActiveRide: () => Promise<void>;
  cancelRide: (rideId: string) => Promise<boolean>;
  rateRide: (rideId: string, rating: number, comment?: string) => Promise<boolean>;
  getHistory: () => Promise<void>;
  
  // Driver actions
  getAvailableRides: () => Promise<void>;
  acceptRide: (rideId: string) => Promise<boolean>;
  arrivedAtPickup: (rideId: string) => Promise<boolean>;
  startRide: (rideId: string) => Promise<boolean>;
  completeRide: (rideId: string) => Promise<boolean>;
  
  clearRide: () => void;
}

export const useRideStore = create<RideState>((set, get) => ({
  origin: null,
  destination: null,
  estimate: null,
  activeRide: null,
  rideDriver: null,
  ridePassenger: null,
  availableRides: [],
  rideHistory: [],
  isLoading: false,
  error: null,
  
  setOrigin: (origin) => set({ origin }),
  setDestination: (destination) => set({ destination }),
  
  getEstimate: async () => {
    const { origin, destination } = get();
    if (!origin || !destination) return null;
    
    try {
      set({ isLoading: true, error: null });
      const response = await rideAPI.estimate({
        origin_lat: origin.lat,
        origin_lng: origin.lng,
        origin_address: origin.address,
        dest_lat: destination.lat,
        dest_lng: destination.lng,
        dest_address: destination.address,
      });
      
      const estimate = response.data;
      set({ estimate, isLoading: false });
      return estimate;
    } catch (error: any) {
      console.error('Estimate error:', error);
      set({ 
        error: error.response?.data?.detail || 'Erreur lors de l\'estimation',
        isLoading: false 
      });
      return null;
    }
  },
  
  requestRide: async (paymentMethod: string) => {
    const { origin, destination } = get();
    if (!origin || !destination) return false;
    
    try {
      set({ isLoading: true, error: null });
      const response = await rideAPI.request({
        origin_lat: origin.lat,
        origin_lng: origin.lng,
        origin_address: origin.address,
        dest_lat: destination.lat,
        dest_lng: destination.lng,
        dest_address: destination.address,
        payment_method: paymentMethod,
      });
      
      if (response.data.success) {
        set({ 
          activeRide: response.data.ride,
          isLoading: false 
        });
        return true;
      }
      return false;
    } catch (error: any) {
      console.error('Request ride error:', error);
      set({ 
        error: error.response?.data?.detail || 'Erreur lors de la demande',
        isLoading: false 
      });
      return false;
    }
  },
  
  getActiveRide: async () => {
    try {
      set({ isLoading: true });
      const response = await rideAPI.getActive();
      
      set({ 
        activeRide: response.data.ride,
        rideDriver: response.data.driver,
        ridePassenger: response.data.passenger,
        isLoading: false 
      });
    } catch (error) {
      console.error('Get active ride error:', error);
      set({ isLoading: false });
    }
  },
  
  cancelRide: async (rideId: string) => {
    try {
      set({ isLoading: true });
      await rideAPI.cancel(rideId);
      set({ 
        activeRide: null,
        rideDriver: null,
        isLoading: false 
      });
      return true;
    } catch (error: any) {
      console.error('Cancel ride error:', error);
      set({ 
        error: error.response?.data?.detail || 'Erreur lors de l\'annulation',
        isLoading: false 
      });
      return false;
    }
  },
  
  rateRide: async (rideId: string, rating: number, comment?: string) => {
    try {
      await rideAPI.rate(rideId, rating, comment);
      return true;
    } catch (error) {
      console.error('Rate ride error:', error);
      return false;
    }
  },
  
  getHistory: async () => {
    try {
      set({ isLoading: true });
      const response = await rideAPI.getHistory(50, 0);
      set({ 
        rideHistory: response.data.rides,
        isLoading: false 
      });
    } catch (error) {
      console.error('Get history error:', error);
      set({ isLoading: false });
    }
  },
  
  // Driver actions
  getAvailableRides: async () => {
    try {
      const response = await driverAPI.getAvailableRides();
      set({ availableRides: response.data.rides });
    } catch (error) {
      console.error('Get available rides error:', error);
    }
  },
  
  acceptRide: async (rideId: string) => {
    try {
      set({ isLoading: true });
      const response = await driverAPI.acceptRide(rideId);
      
      if (response.data.success) {
        set({ 
          activeRide: response.data.ride,
          isLoading: false 
        });
        return true;
      }
      return false;
    } catch (error: any) {
      console.error('Accept ride error:', error);
      set({ 
        error: error.response?.data?.detail || 'Erreur lors de l\'acceptation',
        isLoading: false 
      });
      return false;
    }
  },
  
  arrivedAtPickup: async (rideId: string) => {
    try {
      await driverAPI.arrivedAtPickup(rideId);
      await get().getActiveRide();
      return true;
    } catch (error) {
      console.error('Arrived error:', error);
      return false;
    }
  },
  
  startRide: async (rideId: string) => {
    try {
      await driverAPI.startRide(rideId);
      await get().getActiveRide();
      return true;
    } catch (error) {
      console.error('Start ride error:', error);
      return false;
    }
  },
  
  completeRide: async (rideId: string) => {
    try {
      await driverAPI.completeRide(rideId);
      set({ activeRide: null, ridePassenger: null });
      return true;
    } catch (error) {
      console.error('Complete ride error:', error);
      return false;
    }
  },
  
  clearRide: () => set({
    origin: null,
    destination: null,
    estimate: null,
    activeRide: null,
    rideDriver: null,
    ridePassenger: null,
    error: null,
  }),
}));
