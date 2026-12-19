// Live location, kept on the phone. Raw coordinates are only used to pick the nearest known road point;
// only that point's id is ever sent to the server.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { Origin } from '@/shared/api';

export type Position = { lat: number; lon: number };

const TIMEOUT_MS = 15000;
/** Road points are about 1.5 km apart, so further than this means outside the covered area. */
const COVERED_KM = 3;

const NO_MODULE = 'This version of the app cannot use location. Choose a place below.';
const REFUSED = 'Location permission was not given. Choose a place below.';
const NOT_FOUND = 'Could not get your location. Choose a place below.';

function webPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error(NO_MODULE));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? REFUSED : NOT_FOUND)),
      { timeout: TIMEOUT_MS, maximumAge: 30000 },
    );
  });
}

async function nativePosition(): Promise<Position> {
  // Older installed builds have no location module. Check first: loading the package there would crash.
  if (!requireOptionalNativeModule('ExpoLocation')) throw new Error(NO_MODULE);
  const Location = require('expo-location') as typeof import('expo-location');
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error(REFUSED);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(NOT_FOUND)), TIMEOUT_MS);
      }),
    ]);
    return { lat: p.coords.latitude, lon: p.coords.longitude };
  } catch {
    throw new Error(NOT_FOUND);
  } finally {
    clearTimeout(timer);
  }
}

export const getPosition = (): Promise<Position> => (Platform.OS === 'web' ? webPosition() : nativePosition());

/** The nearest known road point, or null when the position is outside the covered area. */
export function nearestOrigin(position: Position, origins: Origin[]): { origin: Origin; km: number } | null {
  let best: { origin: Origin; km: number } | null = null;
  const cos = Math.cos((position.lat * Math.PI) / 180);
  for (const origin of origins) {
    const km = Math.hypot(origin.lat - position.lat, (origin.lon - position.lon) * cos) * 111;
    if (!best || km < best.km) best = { origin, km };
  }
  return best && best.km <= COVERED_KM ? best : null;
}
