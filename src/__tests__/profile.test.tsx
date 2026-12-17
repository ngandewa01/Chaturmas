import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import ProfileScreen from '@/app/(tabs)/profile';
import { buildLabel } from '@/utils/buildInfo';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockConfig: { expoConfig: { version?: string; android?: { versionCode?: number } } | null } = {
  expoConfig: { version: '0.2.21', android: { versionCode: 22 } },
};
jest.mock('expo-constants', () => ({ __esModule: true, default: { get expoConfig() { return mockConfig.expoConfig; } } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});

afterEach(async () => {
  await cleanup();
  mockConfig.expoConfig = { version: '0.2.21', android: { versionCode: 22 } };
});

const show = (theme: 'light' | 'dark' = 'light') =>
  render(
    <ThemeProvider initial={theme}>
      <ProfileScreen />
    </ThemeProvider>,
  );

describe('Profile version label', () => {
  it('shows version and versionCode from the app config', async () => {
    const q = await show();
    expect(q.getByTestId('build-version').props.children.join('')).toBe('आवृत्ती 0.2.21 (22)');
  });

  it('follows the config when it changes', async () => {
    mockConfig.expoConfig = { version: '0.3.0', android: { versionCode: 30 } };
    const q = await show('dark');
    expect(q.getByText('आवृत्ती 0.3.0 (30)')).toBeTruthy();
  });

  it('omits the code when absent and the label when there is no version', async () => {
    mockConfig.expoConfig = { version: '1.0.0' };
    expect(buildLabel()).toBe('1.0.0');
    mockConfig.expoConfig = null;
    expect(buildLabel()).toBe('');
    const q = await show();
    expect(q.queryByTestId('build-version')).toBeNull();
  });

  it('leaves the rest of Profile working', async () => {
    const q = await show();
    fireEvent.press(q.getByRole('button', { name: /वाचन सेटिंग्ज/ }));
    expect(router.push).toHaveBeenCalledWith('/reader');
    expect(q.getByText('जाहिरातमुक्त आवृत्ती')).toBeTruthy();
  });
});
