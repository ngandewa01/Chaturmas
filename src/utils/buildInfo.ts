import Constants from 'expo-constants';

/** App version and versionCode from the app config (app.json), e.g. "0.2.21 (22)"; empty if unavailable. */
export function buildLabel(): string {
  const cfg = Constants.expoConfig;
  const code = cfg?.android?.versionCode;
  if (!cfg?.version) return '';
  return code == null ? cfg.version : `${cfg.version} (${code})`;
}
