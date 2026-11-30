// Typed references to every bundled Rally asset. Generated; edit the build, not this file.
import type { ImageSourcePropType } from 'react-native';
import copyJson from './illustrations/copy.json';

export const illustrations = {
  'empty-no-bookings': require('./illustrations/empty-no-bookings.png') as ImageSourcePropType,
  'empty-no-courts-free': require('./illustrations/empty-no-courts-free.png') as ImageSourcePropType,
  'empty-no-games-nearby': require('./illustrations/empty-no-games-nearby.png') as ImageSourcePropType,
  'empty-no-notifications': require('./illustrations/empty-no-notifications.png') as ImageSourcePropType,
  'empty-no-players-yet': require('./illustrations/empty-no-players-yet.png') as ImageSourcePropType,
  'empty-no-search-results': require('./illustrations/empty-no-search-results.png') as ImageSourcePropType,
  'error-generic': require('./illustrations/error-generic.png') as ImageSourcePropType,
  'error-location-off': require('./illustrations/error-location-off.png') as ImageSourcePropType,
  'error-offline': require('./illustrations/error-offline.png') as ImageSourcePropType,
  'error-payment-failed': require('./illustrations/error-payment-failed.png') as ImageSourcePropType,
  'error-session-expired': require('./illustrations/error-session-expired.png') as ImageSourcePropType,
  'error-slot-taken': require('./illustrations/error-slot-taken.png') as ImageSourcePropType,
  'onboarding-find-a-court': require('./illustrations/onboarding-find-a-court.png') as ImageSourcePropType,
  'onboarding-join-a-game': require('./illustrations/onboarding-join-a-game.png') as ImageSourcePropType,
  'onboarding-play-and-rate': require('./illustrations/onboarding-play-and-rate.png') as ImageSourcePropType,
  'success-booking-confirmed': require('./illustrations/success-booking-confirmed.png') as ImageSourcePropType,
  'success-game-created': require('./illustrations/success-game-created.png') as ImageSourcePropType,
  'success-rating-sent': require('./illustrations/success-rating-sent.png') as ImageSourcePropType,
  'success-refund-processed': require('./illustrations/success-refund-processed.png') as ImageSourcePropType,
} as const;
export type IllustrationName = keyof typeof illustrations;

export const badges = {
  'level-1': require('./icons-ui/badges/level-1.png') as ImageSourcePropType,
  'level-2': require('./icons-ui/badges/level-2.png') as ImageSourcePropType,
  'level-3': require('./icons-ui/badges/level-3.png') as ImageSourcePropType,
  'level-4': require('./icons-ui/badges/level-4.png') as ImageSourcePropType,
  'level-5': require('./icons-ui/badges/level-5.png') as ImageSourcePropType,
  'level-6': require('./icons-ui/badges/level-6.png') as ImageSourcePropType,
  'level-7': require('./icons-ui/badges/level-7.png') as ImageSourcePropType,
  'reliability-new': require('./icons-ui/badges/reliability-new.png') as ImageSourcePropType,
  'reliability-reliable': require('./icons-ui/badges/reliability-reliable.png') as ImageSourcePropType,
  'reliability-very-reliable': require('./icons-ui/badges/reliability-very-reliable.png') as ImageSourcePropType,
} as const;
export type BadgeName = keyof typeof badges;

export const avatars = {
  'avatar-01': require('./icons-ui/avatars/avatar-01.png') as ImageSourcePropType,
  'avatar-02': require('./icons-ui/avatars/avatar-02.png') as ImageSourcePropType,
  'avatar-03': require('./icons-ui/avatars/avatar-03.png') as ImageSourcePropType,
  'avatar-04': require('./icons-ui/avatars/avatar-04.png') as ImageSourcePropType,
  'avatar-05': require('./icons-ui/avatars/avatar-05.png') as ImageSourcePropType,
  'avatar-06': require('./icons-ui/avatars/avatar-06.png') as ImageSourcePropType,
  'avatar-07': require('./icons-ui/avatars/avatar-07.png') as ImageSourcePropType,
  'avatar-08': require('./icons-ui/avatars/avatar-08.png') as ImageSourcePropType,
  'avatar-09': require('./icons-ui/avatars/avatar-09.png') as ImageSourcePropType,
  'avatar-10': require('./icons-ui/avatars/avatar-10.png') as ImageSourcePropType,
  'avatar-11': require('./icons-ui/avatars/avatar-11.png') as ImageSourcePropType,
  'avatar-12': require('./icons-ui/avatars/avatar-12.png') as ImageSourcePropType,
  'avatar-monogram-template': require('./icons-ui/avatars/avatar-monogram-template.png') as ImageSourcePropType,
} as const;
export type AvatarName = keyof typeof avatars;

export const pins = {
  'pin-club-selected': require('./icons-ui/pins/pin-club-selected.png') as ImageSourcePropType,
  'pin-club': require('./icons-ui/pins/pin-club.png') as ImageSourcePropType,
  'user-location-dot': require('./icons-ui/pins/user-location-dot.png') as ImageSourcePropType,
} as const;
export type PinName = keyof typeof pins;

export const tabIconsFilled = {
  'tab-bookings-filled': require('./icons-ui/filled/tab-bookings-filled.png') as ImageSourcePropType,
  'tab-games-filled': require('./icons-ui/filled/tab-games-filled.png') as ImageSourcePropType,
  'tab-home-filled': require('./icons-ui/filled/tab-home-filled.png') as ImageSourcePropType,
  'tab-profile-filled': require('./icons-ui/filled/tab-profile-filled.png') as ImageSourcePropType,
  'tab-search-filled': require('./icons-ui/filled/tab-search-filled.png') as ImageSourcePropType,
} as const;
export type TabIconsFilledName = keyof typeof tabIconsFilled;

export const logos = {
  'brand-sheet': require('./brand/brand-sheet.png') as ImageSourcePropType,
  'logo-admin-color-dark': require('./brand/logo-admin-color-dark.png') as ImageSourcePropType,
  'logo-admin-color-light': require('./brand/logo-admin-color-light.png') as ImageSourcePropType,
  'logo-icon-color-dark': require('./brand/logo-icon-color-dark.png') as ImageSourcePropType,
  'logo-icon-color-light': require('./brand/logo-icon-color-light.png') as ImageSourcePropType,
  'logo-icon-teal900': require('./brand/logo-icon-teal900.png') as ImageSourcePropType,
  'logo-icon-white': require('./brand/logo-icon-white.png') as ImageSourcePropType,
  'logo-primary-color-dark': require('./brand/logo-primary-color-dark.png') as ImageSourcePropType,
  'logo-primary-color-light': require('./brand/logo-primary-color-light.png') as ImageSourcePropType,
  'logo-primary-teal900': require('./brand/logo-primary-teal900.png') as ImageSourcePropType,
  'logo-primary-white': require('./brand/logo-primary-white.png') as ImageSourcePropType,
  'logo-stacked-color-dark': require('./brand/logo-stacked-color-dark.png') as ImageSourcePropType,
  'logo-stacked-color-light': require('./brand/logo-stacked-color-light.png') as ImageSourcePropType,
  'logo-stacked-teal900': require('./brand/logo-stacked-teal900.png') as ImageSourcePropType,
  'logo-stacked-white': require('./brand/logo-stacked-white.png') as ImageSourcePropType,
  'logo-wordmark-color-dark': require('./brand/logo-wordmark-color-dark.png') as ImageSourcePropType,
  'logo-wordmark-color-light': require('./brand/logo-wordmark-color-light.png') as ImageSourcePropType,
  'logo-wordmark-teal900': require('./brand/logo-wordmark-teal900.png') as ImageSourcePropType,
  'logo-wordmark-white': require('./brand/logo-wordmark-white.png') as ImageSourcePropType,
  'powered-by-neutral': require('./brand/powered-by-neutral.png') as ImageSourcePropType,
  'powered-by-white': require('./brand/powered-by-white.png') as ImageSourcePropType,
} as const;
export type LogoName = keyof typeof logos;

export const lottie = {
  'booking-confirmed': require('./animations/booking-confirmed.lottie.json') as object,
  'joined-game': require('./animations/joined-game.lottie.json') as object,
  'loading': require('./animations/loading.lottie.json') as object,
  'payment-failed': require('./animations/payment-failed.lottie.json') as object,
  'payment-success': require('./animations/payment-success.lottie.json') as object,
  'splash-dark': require('./animations/splash-dark.lottie.json') as object,
  'splash-light': require('./animations/splash-light.lottie.json') as object,
} as const;
export type LottieName = keyof typeof lottie;

export const court = require('./icons-ui/court/court-top-down.png') as ImageSourcePropType;
export const splashIcon = {
  light: require('./splash/splash-icon-light.png') as ImageSourcePropType,
  dark: require('./splash/splash-icon-dark.png') as ImageSourcePropType,
} as const;

export type IllustrationCopy = { headline: string; body: string; button: string };
export const illustrationCopy = copyJson as Record<IllustrationName, IllustrationCopy>;
