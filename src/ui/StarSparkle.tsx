import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

import { BrandMark } from './BrandMark';
import { useNativeDriver, useReducedMotion } from './motion';

/**
 * The Saloqo star while the app loads, with one glint on it (owner, 29 Dec 2026): once, never in a loop, and not at all when the
 * phone asks for less motion.
 */
export function StarSparkle({ size = 64 }: { size?: number }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [glint] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still !== false) return;
    const run = Animated.timing(glint, { toValue: 1, duration: 900, delay: 150, easing: Easing.out(Easing.quad), useNativeDriver });
    run.start();
    return () => run.stop();
  }, [still, glint]);
  const spark = Math.round(size * 0.42);
  return (
    <View style={{ width: size, height: size }} testID="star-sparkle">
      <BrandMark size={size} />
      {still === false ? (
        <Animated.View
          pointerEvents="none"
          aria-hidden
          style={[
            styles.glint,
            { width: spark, height: spark, top: size * 0.12, start: size * 0.45 },
            {
              opacity: glint.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 0] }),
              transform: [
                { scale: glint.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.2, 1, 0.4] }) },
                { rotate: glint.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '60deg'] }) },
              ],
            },
          ]}
        >
          <Svg width={spark} height={spark} viewBox="0 0 24 24">
            <Path d="M12 0C12.8 8 16 11.2 24 12C16 12.8 12.8 16 12 24C11.2 16 8 12.8 0 12C8 11.2 11.2 8 12 0Z" fill={colors.onHeader} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  glint: { position: 'absolute' },
});
