import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Platform } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/context/DataContext';
import { MenuItem, Restaurant } from '@/data/mockData';
import { haptics } from '@/lib/haptics';
import { sizedImage } from '@/lib/image';
import { CustomizationSheet } from '@/components/CustomizationSheet';
import { Confetti } from '@/components/ui/Confetti';
import { RouletteMark } from '@/components/RouletteMark';
import { IconButton } from '@/components/ui/IconButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { font, radius, space, type } from '@/constants/theme';

type Mood = 'any' | 'starving' | 'light' | 'sweet' | 'cheap';

const SWEET = ['dessert', 'desserts', 'cakes', 'coffee', 'drinks', 'ëmbëlsira'];
const LIGHT = ['salads', 'salad', 'sides', 'nigiri', 'rolls', 'bowls', 'healthy'];

function matchesMood(item: MenuItem, rest: Restaurant | undefined, mood: Mood) {
  const cat = item.category.toLowerCase();
  const sweet = SWEET.includes(cat) || !!rest?.categories.some((c) => c === 'dessert' || c === 'coffee');
  switch (mood) {
    case 'sweet':
      return sweet;
    case 'light':
      return !sweet && (LIGHT.includes(cat) || item.price < 4);
    case 'starving':
      return !sweet && item.price >= 4.5;
    case 'cheap':
      return item.price <= 5;
    default:
      return true;
  }
}

/** "Can't decide?" — a slot-machine spinner that lands on a real dish. */
export function RushRoulette({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = usePreferences();
  const { menuItems, restaurants } = useData();

  const [mood, setMood] = useState<Mood>('any');
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'landed'>('idle');
  const [burst, setBurst] = useState(0);
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const pool = useMemo(() => {
    const list = menuItems.filter((m) => m.isAvailable !== false && matchesMood(m, restaurants.find((r) => r.id === m.restaurantId), mood));
    // Shuffle so every spin feels fresh
    return [...list].sort(() => Math.random() - 0.5);
  }, [menuItems, restaurants, mood]);

  const dish = pool.length ? pool[index % pool.length] : undefined;
  const rest = dish ? restaurants.find((r) => r.id === dish.restaurantId) : undefined;

  // Reel motion: every tick drops the card in from above
  const tick = useSharedValue(0);
  const pop = useSharedValue(1);
  const glow = useSharedValue(0);
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tick.value }, { scale: pop.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const idlePulse = useSharedValue(1);
  const spinBtnStyle = useAnimatedStyle(() => ({ transform: [{ scale: idlePulse.value }] }));

  useEffect(() => {
    if (!visible) return;
    idlePulse.value = withRepeat(withSequence(withTiming(1.05, { duration: 700 }), withTiming(1, { duration: 700 })), -1, false);
  }, [visible, idlePulse]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!visible) {
      timers.current.forEach(clearTimeout);
      setPhase('idle');
      glow.value = 0;
    }
  }, [visible, glow]);

  const spin = () => {
    if (!pool.length || phase === 'spinning') return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    haptics.medium();
    setPhase('spinning');
    glow.value = withTiming(0, { duration: 150 });

    // ~28 ticks, fast at first then easing out like a real reel
    const steps = 28;
    const target = Math.floor(Math.random() * pool.length);
    let elapsed = 0;
    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      elapsed += 40 + Math.pow(p, 3) * 360;
      const isLast = i === steps;
      timers.current.push(
        setTimeout(() => {
          setIndex(isLast ? target : (target + steps - i) % pool.length);
          tick.value = withSequence(withTiming(-26, { duration: 0 }), withTiming(0, { duration: Math.min(140, 30 + p * 140), easing: Easing.out(Easing.quad) }));
          if (isLast) {
            haptics.notificationSuccess();
            pop.value = withSequence(withSpring(1.07, { damping: 6, stiffness: 300 }), withSpring(1, { damping: 10 }));
            glow.value = withTiming(1, { duration: 300 });
            setPhase('landed');
            setBurst((b) => b + 1);
          } else {
            haptics.selection();
          }
        }, elapsed)
      );
    }
  };

  const moods: { key: Mood; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { key: 'any', label: t('roulette.moodAny'), icon: 'sparkles' },
    { key: 'starving', label: t('roulette.moodStarving'), icon: 'flame' },
    { key: 'light', label: t('roulette.moodLight'), icon: 'leaf' },
    { key: 'sweet', label: t('roulette.moodSweet'), icon: 'ice-cream' },
    { key: 'cheap', label: t('roulette.moodCheap'), icon: 'pricetag' },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('common.cancel')} />
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.header}>
            <RouletteMark size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[type.h1, { color: colors.foreground }]}>{t('roulette.title')}</Text>
              <Text style={[type.small, { color: colors.mutedForeground }]}>{t('roulette.subtitle')}</Text>
            </View>
            <IconButton icon="close" size={36} onPress={onClose} accessibilityLabel={t('common.cancel')} />
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moods}>
            {moods.map((m) => {
              const on = mood === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => {
                    if (phase === 'spinning') return;
                    haptics.selection();
                    setMood(m.key);
                    setIndex(0);
                    setPhase('idle');
                    glow.value = 0;
                  }}
                  style={[styles.mood, { backgroundColor: on ? colors.foreground : colors.surfaceAlt }]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                >
                  <Ionicons name={m.icon} size={14} color={on ? colors.background : colors.foreground} />
                  <Text style={[type.smallBold, { color: on ? colors.background : colors.foreground }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* The reel window */}
          <View style={[styles.machine, { backgroundColor: colors.foreground }]}>
            <View style={[styles.lights]}>
              {Array.from({ length: 9 }).map((_, i) => (
                <View key={i} style={[styles.bulb, { backgroundColor: phase === 'spinning' ? (i % 2 === index % 2 ? '#FFD166' : '#F4511E') : phase === 'landed' ? '#FFD166' : '#5c5c66' }]} />
              ))}
            </View>
            <View style={[styles.window, { backgroundColor: colors.card }]}>
              <Animated.View style={[StyleSheet.absoluteFill, styles.glow, glowStyle]} />
              {dish ? (
                <Animated.View style={[styles.card, cardStyle]}>
                  <View style={[styles.dishImg, { backgroundColor: colors.surfaceAlt }]}>
                    <Image source={{ uri: sizedImage(dish.imageUrl, 320) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={phase === 'spinning' ? 0 : 150} />
                    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.55)']} style={StyleSheet.absoluteFill} />
                    <View style={styles.pricePill}>
                      <Text style={styles.priceText}>€{dish.price.toFixed(2)}</Text>
                    </View>
                  </View>
                  {phase === 'landed' && (
                    <Text style={[type.label, { color: colors.primary, marginTop: space.sm }]}>{t('roulette.result')}</Text>
                  )}
                  <Text style={[type.h2, { color: colors.foreground, marginTop: phase === 'landed' ? 2 : space.sm }]} numberOfLines={1}>{dish.name}</Text>
                  <Text style={[type.small, { color: colors.mutedForeground }]} numberOfLines={1}>{rest?.name}  ·  {rest?.deliveryTime}</Text>
                </Animated.View>
              ) : (
                <View style={styles.emptyReel}>
                  <Ionicons name="sad-outline" size={30} color={colors.muted} />
                  <Text style={[type.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('roulette.empty')}</Text>
                </View>
              )}
            </View>
          </View>

          {phase === 'landed' && dish && rest ? (
            <View style={styles.actions}>
              <PressableScale
                onPress={() => {
                  haptics.light();
                  setSheetItem(dish);
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                accessibilityRole="button"
              >
                <Ionicons name="bag-add" size={18} color="#fff" />
                <Text style={styles.primaryText}>{t('roulette.add')}</Text>
              </PressableScale>
              <View style={styles.row}>
                <PressableScale onPress={spin} style={[styles.secondaryBtn, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="button">
                  <Ionicons name="refresh" size={16} color={colors.foreground} />
                  <Text style={[type.bodyBold, { color: colors.foreground }]}>{t('roulette.spinAgain')}</Text>
                </PressableScale>
                <PressableScale
                  onPress={() => {
                    onClose();
                    router.push(`/restaurant/${rest.id}`);
                  }}
                  style={[styles.secondaryBtn, { backgroundColor: colors.surfaceAlt }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="storefront-outline" size={16} color={colors.foreground} />
                  <Text style={[type.bodyBold, { color: colors.foreground }]} numberOfLines={1}>{t('roulette.view')}</Text>
                </PressableScale>
              </View>
            </View>
          ) : (
            <Animated.View style={phase === 'idle' ? spinBtnStyle : undefined}>
              <PressableScale
                onPress={spin}
                disabled={!pool.length || phase === 'spinning'}
                style={[styles.spinBtn, { opacity: !pool.length ? 0.5 : 1 }]}
                accessibilityRole="button"
              >
                <LinearGradient colors={['#F4511E', '#FF8A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                <Ionicons name={phase === 'spinning' ? 'sync' : 'dice'} size={22} color="#fff" />
                <Text style={styles.spinText}>{phase === 'spinning' ? t('roulette.spinning') : t('roulette.spin')}</Text>
              </PressableScale>
            </Animated.View>
          )}
        </View>
        {burst > 0 && phase === 'landed' ? <Confetti key={burst} count={50} /> : null}
      </View>

      {sheetItem && rest ? (
        <CustomizationSheet
          visible={!!sheetItem}
          item={sheetItem}
          restaurant={rest}
          onClose={() => {
            setSheetItem(null);
            onClose();
          }}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.md, paddingTop: space.md, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  moods: { gap: space.xs },
  mood: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: radius.pill },
  machine: { borderRadius: radius.xl, padding: space.sm, gap: space.sm },
  lights: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.xs },
  bulb: { width: 10, height: 10, borderRadius: 5 },
  window: { borderRadius: radius.lg, padding: space.sm, overflow: 'hidden', minHeight: 270 },
  glow: { borderRadius: radius.lg, borderWidth: 3, borderColor: '#FFD166' },
  card: {},
  dishImg: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md, overflow: 'hidden' },
  pricePill: { position: 'absolute', right: 10, bottom: 10, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  priceText: { fontSize: 14, fontFamily: font.extrabold, color: '#16161A' },
  emptyReel: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.lg },
  spinBtn: { height: 60, borderRadius: radius.pill, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  spinText: { color: '#fff', fontSize: 18, fontFamily: font.extrabold, letterSpacing: 1, textTransform: 'uppercase' },
  actions: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  primaryBtn: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#fff', fontSize: 16, fontFamily: font.bold },
  secondaryBtn: { flex: 1, height: 48, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
});
