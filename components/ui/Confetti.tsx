import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const COLORS = ['#FFFFFF', '#FFD166', '#06D6A0', '#FF4D6D', '#7B3FE4', '#FFB300', '#4CC9F0'];

type Piece = {
  x: number;
  drift: number;
  size: number;
  round: boolean;
  color: string;
  delay: number;
  duration: number;
  spin: number;
};

function ConfettiPiece({ piece, height }: { piece: Piece; height: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(piece.delay, withTiming(1, { duration: piece.duration, easing: Easing.out(Easing.quad) }));
  }, [piece, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value < 0.85 ? 1 : (1 - progress.value) / 0.15,
    transform: [
      { translateX: piece.drift * progress.value },
      { translateY: -40 + (height + 80) * progress.value },
      { rotate: `${piece.spin * progress.value}deg` },
      { rotateX: `${piece.spin * 1.5 * progress.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: piece.x,
          width: piece.round ? piece.size : piece.size * 0.6,
          height: piece.round ? piece.size : piece.size * 1.4,
          borderRadius: piece.round ? piece.size / 2 : 2,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}

/** A one-shot burst of falling confetti across the screen. */
export function Confetti({ count = 60 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 480);

  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, () => ({
        x: Math.random() * w,
        drift: (Math.random() - 0.5) * 160,
        size: 7 + Math.random() * 7,
        round: Math.random() < 0.35,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        delay: Math.random() * 500,
        duration: 2200 + Math.random() * 1600,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
      })),
    [count, w]
  );

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none', overflow: 'hidden' }]}>
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} piece={p} height={height} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: 0 },
});
