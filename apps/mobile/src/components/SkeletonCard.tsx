// SkeletonCard: clay list-card placeholder with a 1.4 s shimmer sweep at 20 degrees.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radii, skeleton } from '../theme/tokens';

export function SkeletonCard({ height = 96, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);
  const [reduced, setReduced] = useState(false);
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (reduced) {
      return undefined;
    }
    t.setValue(0);
    const loop = Animated.loop(
      Animated.timing(t, {
        toValue: 1,
        duration: skeleton.sweepMs,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, t]);

  const band = Math.max(1, width * skeleton.bandWidth);
  const translateX = t.interpolate({
    inputRange: [0, 1],
    outputRange: [-band, width + band],
  });

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.card, { height }, style]}
    >
      <View style={styles.avatar} />
      <View style={styles.lines}>
        <View style={[styles.line, { width: '70%' }]} />
        <View style={[styles.line, { width: '45%' }]} />
      </View>
      {reduced || width === 0 ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.band,
            {
              width: band,
              height: height * 2.4,
              top: -height * 0.7,
              transform: [{ translateX }, { rotate: `${skeleton.angleDeg}deg` }],
            },
          ]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="shimmer" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={skeleton.highlight} stopOpacity={0} />
                <Stop offset="0.5" stopColor={skeleton.highlight} stopOpacity={skeleton.highlightOpacity} />
                <Stop offset="1" stopColor={skeleton.highlight} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#shimmer)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: '#FFFFFF', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', padding: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#EFEFF2' },
  lines: { flex: 1, marginLeft: 14, gap: 10 },
  line: { height: 12, borderRadius: 6, backgroundColor: '#EFEFF2' },
  band: { position: 'absolute', left: 0 },
});

export default SkeletonCard;
