import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';

type Props = {
  size?: number;
  /** Slowly turn the wheel (home banner). */
  spinning?: boolean;
};

const BULBS = 8;

/**
 * FoodRush's roulette wheel, drawn with views: a four-segment wheel in the
 * brand orange, a ring of light bulbs, a hub and a fixed pointer.
 */
export function RouletteMark({ size = 56, spinning = false }: Props) {
  const colors = useColors();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (spinning) {
      rotation.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1, false);
    } else {
      cancelAnimation(rotation);
    }
    return () => cancelAnimation(rotation);
  }, [spinning, rotation]);

  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const ring = size;
  const wheel = size * 0.78;
  const hub = size * 0.26;
  const bulb = Math.max(3, size * 0.07);
  const bulbRadius = (ring - bulb) / 2 - size * 0.025;

  return (
    <View style={{ width: size, height: size + size * 0.08 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={[
          styles.center,
          { width: ring, height: ring, borderRadius: ring / 2, backgroundColor: '#2A1A14', marginTop: size * 0.08 },
        ]}
      >
        {/* bulbs */}
        {Array.from({ length: BULBS }).map((_, i) => {
          const a = (i / BULBS) * Math.PI * 2;
          return (
            <View
              key={i}
              style={{
                position: 'absolute',
                width: bulb,
                height: bulb,
                borderRadius: bulb / 2,
                backgroundColor: i % 2 === 0 ? '#FFE3B3' : '#FFB199',
                left: ring / 2 - bulb / 2 + Math.cos(a) * bulbRadius,
                top: ring / 2 - bulb / 2 + Math.sin(a) * bulbRadius,
              }}
            />
          );
        })}
        {/* wheel: four segments from border wedges */}
        <Animated.View
          style={[
            {
              width: wheel * 0.86,
              height: wheel * 0.86,
              borderRadius: wheel,
              borderWidth: (wheel * 0.86) / 2,
              borderTopColor: colors.primary,
              borderBottomColor: colors.primary,
              borderLeftColor: '#FFD2BF',
              borderRightColor: '#FFD2BF',
            },
            wheelStyle,
          ]}
        />
        {/* hub */}
        <View
          style={[
            styles.center,
            { position: 'absolute', width: hub, height: hub, borderRadius: hub / 2, backgroundColor: '#fff' },
          ]}
        >
          <View style={{ width: hub * 0.4, height: hub * 0.4, borderRadius: hub, backgroundColor: colors.primary }} />
        </View>
      </View>
      {/* pointer */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: size / 2 - size * 0.09,
          width: 0,
          height: 0,
          borderLeftWidth: size * 0.09,
          borderRightWidth: size * 0.09,
          borderTopWidth: size * 0.16,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderTopColor: '#fff',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
