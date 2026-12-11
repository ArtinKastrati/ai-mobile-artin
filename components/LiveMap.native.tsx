import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import type { LatLng } from '@/lib/geo';

export type LiveMapProps = {
  restaurant?: LatLng | null;
  home?: LatLng | null;
  driver?: (LatLng & { heading?: number | null }) | null;
  height?: number;
};

// Android's map (Google Maps) needs an API key set at build time; see MapPicker.native.tsx.
const mapAvailable = Platform.OS !== 'android' || Boolean(Constants.expoConfig?.extra?.hasGoogleMapsKey);

const toCoord = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

/** Read-only delivery map: restaurant, customer's home and the driver, kept in view. */
export function LiveMap({ restaurant, home, driver, height = 220 }: LiveMapProps) {
  const colors = useColors();
  const { t } = usePreferences();
  const mapRef = useRef<MapView>(null);
  const fitKey = useRef('');

  useEffect(() => {
    const points = [restaurant, home, driver].filter(Boolean) as LatLng[];
    const key = [restaurant, home, driver].map((p) => (p ? 1 : 0)).join('');
    if (!mapRef.current || key === fitKey.current || points.length === 0) return;
    fitKey.current = key;
    mapRef.current.fitToCoordinates(points.map(toCoord), {
      edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
      animated: true,
    });
  }, [restaurant, home, driver]);

  if (!mapAvailable) {
    return (
      <View style={[styles.box, styles.fallback, { height: 64, borderColor: colors.border, backgroundColor: colors.card }]}>
        <Ionicons name="map-outline" size={20} color={colors.muted} />
        <Text style={[styles.fallbackText, { color: colors.mutedForeground }]}>{t('driver.mapUnavailable')}</Text>
      </View>
    );
  }

  const start = driver ?? restaurant ?? home ?? { lat: 42.6629, lng: 21.1655 };

  return (
    <View style={[styles.box, { height, borderColor: colors.border }]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...toCoord(start), latitudeDelta: 0.03, longitudeDelta: 0.03 }}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {restaurant ? (
          <Marker coordinate={toCoord(restaurant)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.pin, { backgroundColor: '#16161A' }]}>
              <Ionicons name="storefront" size={16} color="#fff" />
            </View>
          </Marker>
        ) : null}
        {home ? (
          <Marker coordinate={toCoord(home)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.pin, { backgroundColor: colors.primary }]}>
              <Ionicons name="home" size={16} color="#fff" />
            </View>
          </Marker>
        ) : null}
        {driver ? (
          <Marker coordinate={toCoord(driver)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={[styles.pin, styles.driverPin, { borderColor: colors.primary }]}>
              <Ionicons name="bicycle" size={18} color={colors.primary} />
            </View>
          </Marker>
        ) : null}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  fallback: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  fallbackText: { flex: 1, fontSize: 13, fontFamily: 'App-SemiBold' },
  pin: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  driverPin: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', borderWidth: 2.5 },
});
