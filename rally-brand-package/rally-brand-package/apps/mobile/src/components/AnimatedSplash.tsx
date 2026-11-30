// AnimatedSplash: takes over from the static native splash with no flash.
// The first frame is pixel-matched to the native splash (same 120 dp icon tile, same background colour),
// so hiding the native splash on the first layout is invisible. Then the shuttle hops and lands with a
// spring, the wordmark rises letter by letter, everything holds 300 ms and the overlay cross-fades out.
//
// Usage (app root):
//   const [splashDone, setSplashDone] = useState(false);
//   return (<>
//     <App />
//     {splashDone ? null : <AnimatedSplash ready={fontsLoaded} onFinish={() => setSplashDone(true)} />}
//   </>);
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ClayPlayer } from '../animations/ClayPlayer';
import { splashDark } from '../animations/scenes/splashDark';
import { splashLight } from '../animations/scenes/splashLight';
import { colors, motion } from '../theme/tokens';

// Keep the native splash up until this component has drawn its first frame.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export type AnimatedSplashProps = {
  /** Called after the cross-fade. Unmount the splash here. */
  onFinish: () => void;
  /** Set false while fonts or the session are still loading. The splash waits on its last frame. */
  ready?: boolean;
};

export function AnimatedSplash({ onFinish, ready = true }: AnimatedSplashProps) {
  const dark = useColorScheme() === 'dark';
  const [started, setStarted] = useState(false);
  const [played, setPlayed] = useState(false);
  const fade = useSharedValue(1);

  const onLayout = useCallback(() => {
    // Wait one frame so our first frame is on screen before the native splash goes away.
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => undefined);
      setStarted(true);
    });
  }, []);

  const onPlayed = useCallback(() => setPlayed(true), []);

  useEffect(() => {
    if (played && ready) {
      fade.value = withTiming(0, { duration: motion.duration.splashFade }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [played, ready]);

  const style = useAnimatedStyle(() => ({ opacity: fade.value }));

  return (
    <Animated.View
      onLayout={onLayout} pointerEvents={played && ready ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: dark ? colors.teal950 : colors.cream }, style]}
    >
      <ClayPlayer scene={dark ? splashDark : splashLight} size={400} autoPlay={started} onFinish={onPlayed} accessibilityLabel="Rally" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
});

export default AnimatedSplash;
