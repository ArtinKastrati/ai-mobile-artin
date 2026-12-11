import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { loadLeaflet, PRISHTINA, TILE_ATTRIBUTION, TILE_URL } from '@/lib/leaflet';
import type { LatLng } from '@/lib/geo';

export type LiveMapProps = {
  restaurant?: LatLng | null;
  home?: LatLng | null;
  driver?: (LatLng & { heading?: number | null }) | null;
  height?: number;
};

// Small drawn pins (no images to load)
const pin = (bg: string, fg: string, path: string, size = 34) => `
  <div style="position:relative;z-index:1;width:${size}px;height:${size}px;border-radius:50%;background:${bg};display:flex;align-items:center;justify-content:center;
    box-shadow:0 2px 6px rgba(0,0,0,.25);border:2px solid #fff;box-sizing:border-box">
    <svg width="${size * 0.5}" height="${size * 0.5}" viewBox="0 0 24 24" fill="${fg}"><path d="${path}"/></svg>
  </div>`;
const STORE = 'M4 4h16l1 5a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2l1-5zm1 9.5V20h14v-6.5a4.9 4.9 0 0 1-3 .1V18H8v-4.4a4.9 4.9 0 0 1-3-.1z';
const HOME = 'M12 3 2 11h3v9h5v-6h4v6h5v-9h3L12 3z';
const ARROW = 'M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z';

const STYLE_ID = 'foodrush-livemap-style';
function addStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    .fr-pin { background: none; border: none; }
    .fr-driver { transition: transform 1.2s linear; }
    .leaflet-zoom-anim .fr-driver { transition: none; }
    .fr-halo { position:absolute; inset:-10px; border-radius:50%; background: rgba(244,81,30,.25); animation: frPulse 1.8s ease-out infinite; }
    @keyframes frPulse { from { transform: scale(.6); opacity: .9 } to { transform: scale(1.4); opacity: 0 } }
  `;
  document.head.appendChild(el);
}

/** Read-only delivery map: restaurant, customer's home and the driver, kept in view. */
export function LiveMap({ restaurant, home, driver, height = 220 }: LiveMapProps) {
  const colors = useColors();
  const containerRef = useRef<any>(null);
  const mapRef = useRef<any>(null);
  const markers = useRef<Record<string, any>>({});
  const fitKey = useRef('');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return;
        addStyle();
        // the page scrolls past the map; pinch or double-tap to zoom
        const map = L.map(containerRef.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView([PRISHTINA.lat, PRISHTINA.lng], 14);
        L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map);
        mapRef.current = map;
        if (typeof ResizeObserver !== 'undefined') {
          const ro = new ResizeObserver(() => map.invalidateSize());
          ro.observe(containerRef.current);
          map.on('unload', () => ro.disconnect());
        }
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markers.current = {};
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const L = (window as any).L;
    if (!ready || !map || !L) return;

    const place = (key: string, p: LatLng | null | undefined, html: string, size: number, extra = '') => {
      const existing = markers.current[key];
      if (!p) {
        if (existing) {
          existing.remove();
          delete markers.current[key];
        }
        return;
      }
      if (existing) existing.setLatLng([p.lat, p.lng]);
      else {
        const icon = L.divIcon({ html, className: `fr-pin ${extra}`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
        markers.current[key] = L.marker([p.lat, p.lng], { icon, keyboard: false, interactive: false }).addTo(map);
      }
    };

    place('restaurant', restaurant, pin('#16161A', '#fff', STORE), 34);
    place('home', home, pin(colors.primary, '#fff', HOME), 34);
    place('driver', driver, `<div style="position:relative"><div class="fr-halo"></div>${pin(colors.primary, '#fff', ARROW, 38)}</div>`, 38, 'fr-driver');

    // Re-frame when a pin appears or disappears, or when one has wandered out of view
    // (not on every driver move, so the map doesn't jump around)
    const points = [restaurant, home, driver].filter(Boolean) as LatLng[];
    if (points.length === 0) return;
    map.invalidateSize(); // the box may have changed size since the map was made
    const key = [restaurant, home, driver].map((p) => (p ? 1 : 0)).join('');
    const view = map.getBounds().pad(-0.08);
    const outside = points.some((p) => !view.contains([p.lat, p.lng]));
    if (key !== fitKey.current || outside) {
      fitKey.current = key;
      // no animation: Leaflet ignores a new view while a previous one is still animating
      if (points.length === 1) map.setView([points[0].lat, points[0].lng], 15, { animate: false });
      else map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [36, 36], maxZoom: 16, animate: false });
    }
  }, [ready, restaurant?.lat, restaurant?.lng, home?.lat, home?.lng, driver?.lat, driver?.lng, colors.primary]);

  return (
    <View style={[styles.box, { height, borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {!ready && !failed ? <ActivityIndicator color={colors.primary} style={StyleSheet.absoluteFill} /> : null}
      {failed ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={{ color: colors.mutedForeground }}>Map unavailable</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
