// ClayPlayer: plays a compiled Rally scene with react-native-svg and requestAnimationFrame.
// Each layer is an absolutely positioned view whose centre is the layer anchor, so
// translate / rotate / scale behave the same on iOS, Android (Expo Go & dev-client), and Web.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View, type StyleProp, type ViewStyle } from 'react-native';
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

function sample(track: ClayTrack, f: number): number {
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

function DrawnPath({ shape, trim, f }: { shape: ClayShape; trim: ClayTrack; f: number }) {
  const len = shape.len ?? 0;
  const strokeDashoffset = len * (1 - sample(trim, f));
  return (
    <Path
      d={shape.d}
      fill={paintRef(shape.fill)}
      stroke={paintRef(shape.stroke)}
      strokeWidth={shape.sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.op ?? 1}
      strokeDasharray={[len, len]}
      strokeDashoffset={strokeDashoffset}
    />
  );
}

function LayerView({ layer, progress, frames, k }: { layer: ClayLayer; progress: number; frames: number; k: number }) {
  const b = layer.b;
  const { x, y, sx, sy, rot, op } = layer.tracks;
  const trim = layer.tracks.trim;
  const box = b * 2 * k;
  const f = progress * Math.max(1, frames - 1);

  const style: ViewStyle = {
    opacity: sample(op, f),
    transform: [
      { translateX: (sample(x, f) - b) * k },
      { translateY: (sample(y, f) - b) * k },
      { rotate: `${sample(rot, f)}deg` },
      { scaleX: sample(sx, f) },
      { scaleY: sample(sy, f) },
    ],
  };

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
    <View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: box, height: box }, style]}>
      <Svg width={box} height={box} viewBox={`${-b} ${-b} ${2 * b} ${2 * b}`}>
        {gradients.length > 0 ? <Defs>{gradients.map((g) => <GradientDef key={g.id} g={g} />)}</Defs> : null}
        {layer.shapes.map((s, i) =>
          s.len !== undefined && trim !== undefined ? (
            <DrawnPath key={i} shape={s} trim={trim} f={f} />
          ) : (
            <Path
              key={i}
              d={s.d}
              fill={paintRef(s.fill)}
              stroke={paintRef(s.stroke)}
              strokeWidth={s.sw}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={s.op ?? 1}
            />
          ),
        )}
      </Svg>
    </View>
  );
}

export function ClayPlayer({ scene, size = 240, autoPlay = true, loop, onFinish, accessibilityLabel, style }: ClayPlayerProps) {
  const [progress, setProgress] = useState(0);
  const [reduced, setReduced] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const repeat = loop ?? scene.loop;
  const k = size / scene.w;
  const restAt = scene.rest / Math.max(1, scene.frames - 1);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) setReduced(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!autoPlay) {
      return undefined;
    }
    if (reduced) {
      setProgress(restAt);
      if (onFinishRef.current && !repeat) {
        const id = setTimeout(() => onFinishRef.current?.(), 600);
        return () => clearTimeout(id);
      }
      return undefined;
    }

    let rafId: number | null = null;
    const duration = Math.max(1, scene.duration);
    const startTime = Date.now();
    setProgress(0);

    const tick = () => {
      const elapsed = Date.now() - startTime;
      if (repeat) {
        const nextProgress = (elapsed % duration) / duration;
        setProgress(nextProgress);
        rafId = requestAnimationFrame(tick);
      } else if (elapsed >= duration) {
        setProgress(1);
        onFinishRef.current?.();
      } else {
        setProgress(elapsed / duration);
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [autoPlay, reduced, repeat, scene, restAt]);

  return (
    <View
      accessible={accessibilityLabel !== undefined}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[{ width: size, height: (size * scene.h) / scene.w }, style]}
    >
      {scene.layers.map((layer) => (
        <LayerView key={layer.name} layer={layer} progress={progress} frames={scene.frames} k={k} />
      ))}
    </View>
  );
}

export default ClayPlayer;
