import React, {
  type ComponentRef,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

/**
 * Tracks live software keyboard height across iOS and Android (always 0 on Web).
 * Uses only built-in React Native APIs so it works seamlessly inside Expo Go and EAS builds.
 */
export function useKeyboardHeight(): number {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return keyboardHeight;
}

interface KeyboardScrollContextValue {
  scrollToFocused: (delayMs?: number) => void;
  keyboardHeight: number;
}

const KeyboardScrollContext = createContext<KeyboardScrollContextValue>({
  scrollToFocused: () => {},
  keyboardHeight: 0,
});

const activeScrollTriggers = new Set<(delayMs?: number) => void>();

/**
 * Call from any TextInput `onFocus` (or right after chaining `.focus()` via keyboard Next)
 * to smoothly scroll the focused input above the open keyboard.
 */
export function triggerKeyboardScrollIntoView(delayMs = 100) {
  for (const trigger of activeScrollTriggers) {
    trigger(delayMs);
  }
}

export function useKeyboardAwareScroll() {
  return useContext(KeyboardScrollContext);
}

export type ScrollViewInstance = ComponentRef<typeof ScrollView>;

export interface KeyboardAwareScrollProps extends Omit<ScrollViewProps, "style"> {
  children: ReactNode;
  /** Optional hovering/sticky top bar rendered outside the ScrollView so it stays pinned at the top. */
  header?: ReactNode;
  /** Optional bottom bar (e.g. sticky Pay button or chat composer) that rises cleanly above the keyboard. */
  footer?: ReactNode;
  /** Extra breathing room (px) kept below the focused TextInput above the keyboard/footer. Defaults to 28. */
  extraScrollHeight?: number;
  /** Extra keyboardVerticalOffset for iOS KeyboardAvoidingView (e.g. if a native header is present). */
  keyboardVerticalOffset?: number;
  /** Tailwind classes applied to the outer full-screen container. */
  containerClassName?: string;
  /** Tailwind classes applied to the ScrollView itself. */
  className?: string;
  /** Style applied to the outer container. */
  containerStyle?: StyleProp<ViewStyle>;
  /** Style applied to the ScrollView. */
  style?: StyleProp<ViewStyle>;
  /** Auto-scroll to end when keyboard opens (handy for chat / message boards). */
  scrollToEndOnKeyboardShow?: boolean;
  /** Expose underlying ScrollView ref if caller needs imperative scrolling. */
  scrollRef?: React.RefObject<ScrollViewInstance | null>;
}

/**
 * Drop-in keyboard-aware scrollable screen container that keeps any focused TextInput
 * visible above the software keyboard on Android (including Expo Go & Android 15+ edge-to-edge),
 * iOS, and Web — without requiring extra native modules.
 */
export function KeyboardAwareScroll({
  children,
  header,
  footer,
  extraScrollHeight = 28,
  keyboardVerticalOffset = 0,
  containerClassName = "flex-1 bg-page",
  className = "flex-1",
  containerStyle,
  style,
  contentContainerStyle,
  scrollToEndOnKeyboardShow = false,
  scrollRef: externalScrollRef,
  onScroll,
  ...rest
}: KeyboardAwareScrollProps) {
  const internalScrollRef = useRef<ScrollViewInstance | null>(null);
  const scrollRef = externalScrollRef ?? internalScrollRef;

  const keyboardHeight = useKeyboardHeight();
  const keyboardHeightRef = useRef(0);
  keyboardHeightRef.current = keyboardHeight;

  const scrollYRef = useRef(0);
  const baseContainerHeightRef = useRef(0);
  const currentContainerHeightRef = useRef(0);
  const [androidOsShrink, setAndroidOsShrink] = useState(0);
  const footerHeightRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleContainerLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    currentContainerHeightRef.current = h;
    if (keyboardHeightRef.current === 0) {
      if (h > baseContainerHeightRef.current || baseContainerHeightRef.current === 0) {
        baseContainerHeightRef.current = h;
      }
      setAndroidOsShrink(0);
    } else if (Platform.OS === "android" && baseContainerHeightRef.current > 0) {
      setAndroidOsShrink(Math.max(0, baseContainerHeightRef.current - h));
    }
  }, []);

  const handleFooterLayout = useCallback((e: LayoutChangeEvent) => {
    footerHeightRef.current = e.nativeEvent.layout.height;
  }, []);

  const scrollToFocused = useCallback(
    (delayMs = 100) => {
      if (Platform.OS === "web") return;
      if (timerRef.current) clearTimeout(timerRef.current);

      timerRef.current = setTimeout(() => {
        const kbH = keyboardHeightRef.current;
        if (kbH <= 0) return;

        if (scrollToEndOnKeyboardShow) {
          scrollRef.current?.scrollToEnd({ animated: true });
          return;
        }

        const focused = (TextInput.State as any)?.currentlyFocusedInput?.();
        if (!focused || typeof focused.measureInWindow !== "function") return;

        focused.measureInWindow((_x: number, y: number, _w: number, h: number) => {
          if (typeof y !== "number" || typeof h !== "number") return;
          const windowHeight = Dimensions.get("window").height;
          const visibleBottom =
            windowHeight - kbH - footerHeightRef.current - extraScrollHeight;
          const inputBottom = y + h;

          if (inputBottom > visibleBottom) {
            const delta = inputBottom - visibleBottom;
            scrollRef.current?.scrollTo({
              y: Math.max(0, scrollYRef.current + delta),
              animated: true,
            });
          } else if (y < 64) {
            const delta = 64 - y;
            scrollRef.current?.scrollTo({
              y: Math.max(0, scrollYRef.current - delta),
              animated: true,
            });
          }
        });
      }, delayMs);
    },
    [extraScrollHeight, scrollRef, scrollToEndOnKeyboardShow]
  );

  useEffect(() => {
    activeScrollTriggers.add(scrollToFocused);
    return () => {
      activeScrollTriggers.delete(scrollToFocused);
    };
  }, [scrollToFocused]);

  useEffect(() => {
    if (Platform.OS === "android") {
      if (keyboardHeight > 0 && baseContainerHeightRef.current > 0 && currentContainerHeightRef.current > 0) {
        setAndroidOsShrink(Math.max(0, baseContainerHeightRef.current - currentContainerHeightRef.current));
      } else if (keyboardHeight === 0) {
        setAndroidOsShrink(0);
      }
    }
    if (keyboardHeight > 0) {
      // Wait a tick for layout inset / KeyboardAvoidingView resize before measuring
      scrollToFocused(Platform.OS === "android" ? 140 : 80);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [keyboardHeight, scrollToFocused]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll]
  );

  // On Android, compensate only for whatever part of the keyboard the OS did NOT already resize away.
  // On Expo Go / Android 15 edge-to-edge osShrink is 0 -> lifts by full keyboardHeight.
  // On adjustResize builds osShrink ≈ keyboardHeight -> adds 0 (prevents double-padding).
  const androidExtraBottom =
    Platform.OS === "android" && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidOsShrink)
      : 0;

  return (
    <KeyboardScrollContext.Provider value={{ scrollToFocused, keyboardHeight }}>
      <View
        className={containerClassName}
        style={[containerStyle, androidExtraBottom > 0 ? { paddingBottom: androidExtraBottom } : null]}
        onLayout={handleContainerLayout}
      >
        {header}
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={keyboardVerticalOffset}
        >
          <ScrollView
            ref={scrollRef}
            className={className}
            style={style}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            scrollEventThrottle={16}
            onScroll={handleScroll}
            onTouchEnd={() => {
              if (keyboardHeightRef.current > 0) {
                scrollToFocused(140);
              }
            }}
            contentContainerStyle={contentContainerStyle}
            {...rest}
          >
            {children}
            {keyboardHeight > 0 ? <View style={{ height: 24 }} /> : null}
          </ScrollView>

          {footer ? (
            <View onLayout={handleFooterLayout}>{footer}</View>
          ) : null}
        </KeyboardAvoidingView>
      </View>
    </KeyboardScrollContext.Provider>
  );
}

/**
 * Keyboard-safe wrapper for <Modal> sheets containing TextInputs.
 */
export function KeyboardSafeModalView({
  children,
  className = "flex-1 justify-end bg-black/50",
}: {
  children: ReactNode;
  className?: string;
}) {
  const keyboardHeight = useKeyboardHeight();
  const baseH = useRef(0);
  const curH = useRef(0);
  const [osShrink, setOsShrink] = useState(0);

  useEffect(() => {
    if (Platform.OS === "android") {
      if (keyboardHeight > 0 && baseH.current > 0 && curH.current > 0) {
        setOsShrink(Math.max(0, baseH.current - curH.current));
      } else if (keyboardHeight === 0) {
        setOsShrink(0);
      }
    }
  }, [keyboardHeight]);

  const androidInset =
    Platform.OS === "android" && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - osShrink)
      : 0;

  return (
    <View
      className={className}
      style={androidInset > 0 ? { paddingBottom: androidInset } : undefined}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        curH.current = h;
        if (keyboardHeight === 0) {
          if (h > baseH.current || baseH.current === 0) baseH.current = h;
          setOsShrink(0);
        } else if (Platform.OS === "android" && baseH.current > 0) {
          setOsShrink(Math.max(0, baseH.current - h));
        }
      }}
    >
      <KeyboardAvoidingView
        className="w-full"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
