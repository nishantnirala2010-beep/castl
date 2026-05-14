import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, LocationMode } from '../types';
import { db } from '../firebase';
import { doc, updateDoc } from 'firebase/firestore';

interface LocationState {
  mode: LocationMode;
  city: string;
  coords: { lat: number; lng: number } | null;
  loading: boolean;
  error: string | null;
}

interface LocationContextType extends LocationState {
  setMode: (mode: LocationMode) => void;
  setManualCity: (city: string, coords: { lat: number; lng: number }) => void;
  refreshLocation: () => Promise<void>;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export function LocationProvider({ children, profile }: { children: React.ReactNode; profile: UserProfile | null }) {
  const [state, setState] = useState<LocationState>({
    mode: profile?.locationMode || 'local',
    city: profile?.selectedCity || profile?.city || 'Detecting...',
    coords: profile?.location || null,
    loading: false,
    error: null,
  });

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (profile?.uid) {
      try {
        await updateDoc(doc(db, 'users', profile.uid), updates);
      } catch (err) {
        console.error("Failed to update profile location:", err);
      }
    }
  };

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      // Trying to use a free API for reverse geocoding if Google is not yet configured
      // Nominatim (OpenStreetMap) is free and doesn't require a key
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`);
      const data = await response.json();
      
      const city = data.address.city || data.address.town || data.address.village || data.address.state_district || "Unknown City";
      const countryCode = data.address.country_code?.toUpperCase() || "IN";
      
      return `${city}, ${countryCode}`;
    } catch (err) {
      console.error("Reverse geocoding failed:", err);
      return "Unknown Location";
    }
  };

  const refreshLocation = async () => {
    if (!navigator.geolocation) {
      setState(prev => ({ ...prev, error: "Geolocation not supported" }));
      return;
    }

    setState(prev => ({ ...prev, loading: true, error: null }));

    return new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          const cityString = await reverseGeocode(latitude, longitude);
          
          const newState: LocationState = {
            ...state,
            city: cityString,
            coords: { lat: latitude, lng: longitude },
            loading: false,
          };
          
          setState(newState);
          
          if (state.mode === 'local') {
            await updateProfile({
              city: cityString,
              location: { lat: latitude, lng: longitude }
            });
          }
          resolve();
        },
        (error) => {
          setState(prev => ({ ...prev, loading: false, error: error.message }));
          resolve();
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
      );
    });
  };

  useEffect(() => {
    if (state.mode === 'local' && !state.coords) {
      refreshLocation();
    }
  }, [state.mode]);

  const setMode = async (mode: LocationMode) => {
    setState(prev => ({ ...prev, mode }));
    await updateProfile({ locationMode: mode });
    if (mode === 'local') {
      refreshLocation();
    }
  };

  const setManualCity = async (city: string, coords: { lat: number; lng: number }) => {
    setState(prev => ({ ...prev, mode: 'manual', city, coords }));
    await updateProfile({ 
      locationMode: 'manual', 
      selectedCity: city,
      location: coords
    });
  };

  return (
    <LocationContext.Provider value={{ ...state, setMode, setManualCity, refreshLocation }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const context = useContext(LocationContext);
  if (context === undefined) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
}
