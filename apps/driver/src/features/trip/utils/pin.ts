/** Khớp Rider: `ride.otpCode` hoặc fallback `4829`. */
export const RIDE_PIN_FALLBACK = '4829';

export function resolveExpectedPin(otpCode: string | null | undefined): string {
  const digits = String(otpCode ?? '')
    .replace(/\D/g, '')
    .slice(0, 4);
  return digits.length === 4 ? digits : RIDE_PIN_FALLBACK;
}

export function isValidPinInput(value: string): boolean {
  return /^\d{4}$/.test(value);
}
