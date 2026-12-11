import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import MapView from 'react-native-maps';
import Constants from 'expo-constants';
import { usePreferences } from '@/context/PreferencesContext';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { haptics } from '@/lib/haptics';

type Props = {
  onAddressSelected?: (address: string) => void;
  onDragStateChange?: (dragging: boolean) => void;
  /** Where the pin starts (an address being edited). The address text is left alone until the pin moves. */
  initial?: { lat: number; lng: number };
  /** The pin's position whenever it settles. */
  onLocationChange?: (lat: number, lng: number) => void;
};

// Android's map (Google Maps) needs an API key, set at build time through
// app.config.js. Without one, show a note instead of a map that would crash.
const mapAvailable = Platform.OS !== 'android' || Boolean(Constants.expoConfig?.extra?.hasGoogleMapsKey);

export function MapPicker(props: Props) {
  return mapAvailable ? <NativeMapPicker {...props} /> : <MapUnavailable />;
}

function MapUnavailable() {
  const colors = useColors();
  const { t } = usePreferences();
  return (
    <View style={[fallbackStyles.box, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Ionicons name="map-outline" size={22} color={colors.muted} />
      <Text style={[fallbackStyles.text, { color: colors.mutedForeground }]}>{t('addresses.mapUnavailable')}</Text>
    </View>
  );
}

const fallbackStyles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1 },
  text: { flex: 1, fontSize: 13, fontFamily: 'App-SemiBold' },
});

function NativeMapPicker({ onAddressSelected, onDragStateChange, initial, onLocationChange }: Props) {
  const colors = useColors();
  const [activeAddress, setActiveAddress] = useState('Locating address...');
  const [loading, setLoading] = useState(true);

  // Pristina center coordinates
  const initialRegion = {
    latitude: initial?.lat ?? 42.6629,
    longitude: initial?.lng ?? 21.1655,
    latitudeDelta: initial ? 0.004 : 0.012,
    longitudeDelta: initial ? 0.004 : 0.012,
  };

  const reverseGeocode = async (lat: number, lon: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18`,
        {
          headers: {
            'User-Agent': 'FoodRush-App',
          },
        }
      );
      const data = await response.json();
      if (data && data.display_name) {
        const parts = data.display_name.split(',');
        const cleanAddress = parts.slice(0, 3).join(',').trim();
        setActiveAddress(cleanAddress);
        onAddressSelected?.(cleanAddress);
      } else {
        const fallback = `Coord: ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
        setActiveAddress(fallback);
        onAddressSelected?.(fallback);
      }
    } catch (e) {
      console.warn('Geocoding error:', e);
      const fallback = `Coord: ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      setActiveAddress(fallback);
      onAddressSelected?.(fallback);
    }
  };

  useEffect(() => {
    // A new address starts from the map centre; an edited one keeps its text
    if (initial) setActiveAddress(`${initial.lat.toFixed(5)}, ${initial.lng.toFixed(5)}`);
    else {
      reverseGeocode(initialRegion.latitude, initialRegion.longitude);
      onLocationChange?.(initialRegion.latitude, initialRegion.longitude);
    }
    setLoading(false);
  }, []);

  const handleRegionChange = () => {
    if (onDragStateChange) {
      onDragStateChange(true);
    }
  };

  const handleRegionChangeComplete = (region: any) => {
    if (onDragStateChange) {
      onDragStateChange(false);
    }
    haptics.light();
    onLocationChange?.(region.latitude, region.longitude);
    reverseGeocode(region.latitude, region.longitude);
  };

  return (
    <View style={[styles.container, { borderColor: colors.border }]}>
      <View style={styles.mapViewport}>
        <MapView
          style={StyleSheet.absoluteFillObject}
          initialRegion={initialRegion}
          onRegionChange={handleRegionChange}
          onRegionChangeComplete={handleRegionChangeComplete}
        />

        {loading && (
          <View style={StyleSheet.absoluteFill}>
            <ActivityIndicator size="large" color={colors.primary} style={{ flex: 1 }} />
          </View>
        )}

        {/* Central Pin overlay (fixed in middle of map viewport) */}
        {!loading && (
          <View style={styles.pinWrapper} pointerEvents="none">
            <View style={[styles.pinCircle, { backgroundColor: colors.primary }]}>
              <Ionicons name="location" size={16} color="#fff" />
            </View>
            <View style={[styles.pinLine, { backgroundColor: colors.primary }]} />
            <View style={styles.pinShadow} />
          </View>
        )}
      </View>

      {/* Floating address details banner */}
      <View style={[styles.addressBanner, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        <Ionicons name="map" size={16} color={colors.primary} />
        <Text style={[styles.addressText, { color: colors.foreground }]} numberOfLines={1}>
          {activeAddress}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 200,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  mapViewport: {
    flex: 1,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    transform: [{ translateY: -14 }],
  },
  pinCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  pinLine: {
    width: 3,
    height: 12,
  },
  pinShadow: {
    width: 6,
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 3,
  },
  addressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    zIndex: 1000,
  },
  addressText: {
    flex: 1,
    fontSize: 12,
    fontFamily: 'App-SemiBold',
  },
});
