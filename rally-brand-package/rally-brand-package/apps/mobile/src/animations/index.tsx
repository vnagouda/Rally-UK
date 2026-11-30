// Ready-made Rally animations. Each one respects the system reduce-motion setting.
import React from 'react';
import { ClayPlayer, type ClayPlayerProps } from './ClayPlayer';
import { bookingConfirmed } from './scenes/bookingConfirmed';
import { joinedGame } from './scenes/joinedGame';
import { loading } from './scenes/loading';
import { paymentFailed } from './scenes/paymentFailed';
import { paymentSuccess } from './scenes/paymentSuccess';

type Props = Omit<ClayPlayerProps, 'scene'>;

export function BookingConfirmedAnimation(props: Props) {
  return <ClayPlayer scene={bookingConfirmed} accessibilityLabel="Booking confirmed" {...props} />;
}
export function JoinedGameAnimation(props: Props) {
  return <ClayPlayer scene={joinedGame} accessibilityLabel="You joined the game" {...props} />;
}
export function PaymentSuccessAnimation(props: Props) {
  return <ClayPlayer scene={paymentSuccess} accessibilityLabel="Payment successful" {...props} />;
}
export function PaymentFailedAnimation(props: Props) {
  return <ClayPlayer scene={paymentFailed} accessibilityLabel="Payment failed" {...props} />;
}
export function LoadingAnimation(props: Props) {
  return <ClayPlayer scene={loading} accessibilityLabel="Loading" size={120} {...props} />;
}

export { ClayPlayer } from './ClayPlayer';
export type { ClayPlayerProps, ClayScene } from './ClayPlayer';
