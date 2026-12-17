import { Platform } from 'react-native';

/**
 * The Skia page curl, or null where it cannot run (web, unit tests, or a device that cannot load Skia or
 * compile the shader). Callers then keep the layered React Native curl, so the reader never depends on Skia.
 */
export function loadSkiaCurl(): typeof import('./SkiaCurl') | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('./SkiaCurl') as typeof import('./SkiaCurl');
    return mod.skiaCurlAvailable ? mod : null;
  } catch {
    return null;
  }
}
