// ClayPlayer: plays a compiled Rally scene with react-native-svg and Reanimated.
// Each layer is an absolutely positioned view whose centre is the layer anchor, so
// translate / rotate / scale behave the same on iOS and Android.
import React, { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, cancelAnimation, runOnJS, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

export type ClayStop = { o: number; c: string; a: number };
export type ClayGradient = {
  id: string; t: string; stops: ClayStop[];
  x1?: number; y1?: number; x2?: number; y2?: number; cx?: number; cy?: number; r?: number;
};
export type ClayPaint = string | ClayGradient;
export type ClayShape = { d: string; fill?: ClayPaint; stroke?: ClayPaint; sw?: number; op?: number; len?: number };
export type ClayTrack = number | number[];
export type ClayTracks = { x: ClayTrack; y: ClayTrack; sx: ClayTrack; sy: ClayTrack; rot: ClayTrack; op: ClayTrack; trim?: ClayTrack };
export type ClayLayer = { name: string; b: number; shapes: ClayShape[]; tracks: ClayTracks };
export type ClayScene = { name: string; w: number; h: number; duration: number; loop: boolean; frames: number; rest: number; layers: ClayLayer[] };

export type ClayPlayerProps = {
  scene: ClayScene;
  /** Rendered width in dp. Height follows the scene aspect ratio. */
  size?: number;
  autoPlay?: boolean;
  loop?: boolean;
  /** Called once when a non-looping scene ends (after 600 ms when reduce motion is on). */
  onFinish?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

const AnimatedPath = Animated.createAnimatedComponent(Path);

function sample(track: ClayTrack, f: number): number {
  'worklet';
  if (typeof track === 'number') {
    return track;
  }
  const last = track.length - 1;
  const i = Math.max(0, Math.min(last, Math.floor(f)));
  const j = Math.min(last, i + 1);
  return track[i] + (track[j] - track[i]) * Math.max(0, Math.min(1, f - i));
}

function paintRef(p: ClayPaint | undefined): string {
  if (p === undefined) {
    return 'none';
  }
  return typeof p === 'string' ? p : `url(#${p.id})`;
}

function GradientDef({ g }: { g: ClayGradient }) {
  const stops = g.stops.map((s, i) => <Stop key={i} offset={s.o} stopColor={s.c} stopOpacity={s.a} />);
  if (g.t === 'lin') {
    return (
      <LinearGradient id={g.id} gradientUnits="userSpaceOnUse" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2}>
        {stops}
      </LinearGradient>
    );
  }
  return (
    <RadialGradient id={g.id} gradientUnits="userSpaceOnUse" cx={g.cx} cy={g.cy} fx={g.cx} fy={g.cy} r={g.r}>
      {stops}
    </RadialGradient>
  );
}

function DrawnPath({ shape, trim, progress, frames }: { shape: ClayShape; trim: ClayTrack; progress: SharedValue<number>; frames: number }) {
  const len = shape.len ?? 0;
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - sample(trim, progress.value * (frames - 1))) }));
  return (
    <AnimatedPath
      d={shape.d} fill={paintRef(shape.fill)} stroke={paintRef(shape.stroke)} strokeWidth={shape.sw} strokeLinecap="round" strokeLinejoin="round"
      opacity={shape.op ?? 1} strokeDasharray={[len, len]} animatedProps={animatedProps}
    />
  );
}

function LayerView({ layer, progress, frames, k }: { layer: ClayLayer; progress: SharedValue<number>; frames: number; k: number }) {
  const b = layer.b;
  const { x, y, sx, sy, rot, op } = layer.tracks;
  const trim = layer.tracks.trim;
  const box = b * 2 * k;
  const style = useAnimatedStyle(() => {
    const f = progress.value * (frames - 1);
    return {
      opacity: sample(op, f),
      transform: [
        { translateX: (sample(x, f) - b) * k },
        { translateY: (sample(y, f) - b) * k },
        { rotate: `${sample(rot, f)}deg` },
        { scaleX: sample(sx, f) },
        { scaleY: sample(sy, f) },
      ],
    };
  });
  const gradients: ClayGradient[] = [];
  for (const s of layer.shapes) {
    if (s.fill !== undefined && typeof s.fill !== 'string') {
      gradients.push(s.fill);
    }
    if (s.stroke !== undefined && typeof s.stroke !== 'string') {
      gradients.push(s.stroke);
    }
  }
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: box, height: box }, style]}>
      <Svg width={box} height={box} viewBox={`${-b} ${-b} ${2 * b} ${2 * b}`}>
        {gradients.length > 0 ? <Defs>{gradients.map((g) => <GradientDef key={g.id} g={g} />)}</Defs> : null}
        {layer.shapes.map((s, i) =>
          s.len !== undefined && trim !== undefined ? (
            <DrawnPath key={i} shape={s} trim={trim} progress={progress} frames={frames} />
          ) : (
            <Path
              key={i} d={s.d} fill={paintRef(s.fill)} stroke={paintRef(s.stroke)} strokeWidth={s.sw} strokeLinecap="round" strokeLinejoin="round"
              opacity={s.op ?? 1}
            />
          ),
        )}
      </Svg>
    </Animated.View>
  );
}

export function ClayPlayer({ scene, size = 240, autoPlay = true, loop, onFinish, accessibilityLabel, style }: ClayPlayerProps) {
  const progress = useSharedValue(0);
  const reduced = useReducedMotion();
  const repeat = loop ?? scene.loop;
  const k = size / scene.w;
  const restAt = scene.rest / Math.max(1, scene.frames - 1);

  useEffect(() => {
    if (!autoPlay) {
      return undefined;
    }
    if (reduced) {
      // Reduce motion: show the settled frame, no movement.
      progress.value = restAt;
      if (onFinish && !repeat) {
        const id = setTimeout(onFinish, 600);
        return () => clearTimeout(id);
      }
      return undefined;
    }
    progress.value = 0;
    if (repeat) {
      progress.value = withRepeat(withTiming(1, { duration: scene.duration, easing: Easing.linear }), -1, false);
    } else {
      progress.value = withTiming(1, { duration: scene.duration, easing: Easing.linear }, (finished) => {
        if (finished && onFinish) {
          runOnJS(onFinish)();
        }
      });
    }
    return () => cancelAnimation(progress);
    // onFinish is intentionally not a dependency: a new callback identity must not restart the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, reduced, repeat, scene, restAt, progress]);

  return (
    <View
      accessible={accessibilityLabel !== undefined} accessibilityRole="image" accessibilityLabel={accessibilityLabel}
      style={[{ width: size, height: (size * scene.h) / scene.w }, style]}
    >
      {scene.layers.map((layer) => (
        <LayerView key={layer.name} layer={layer} progress={progress} frames={scene.frames} k={k} />
      ))}
    </View>
  );
}

export default ClayPlayer;
