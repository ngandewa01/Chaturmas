import React from 'react';
import { cleanup, render } from '@testing-library/react-native';
import StotraScreen from '@/app/stotra';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
// A preview build: the manifest of the real files.
jest.mock('@/content/pageManifest', () => {
  const actual = jest.requireActual('@/content/pageManifest');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { chooseSource } = require('@/content/activeSource');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildPageManifest } = require('@/content/buildPages');
  return { ...actual, BOOK_MANIFEST: buildPageManifest(chooseSource('real')) };
});

afterEach(async () => {
  await cleanup();
});

it('स्तोत्रे व आरत्या lists the 46 entries of the printed contents, all dimmed because their pages are not in the app yet', async () => {
  const q = await render(
    <ThemeProvider initial="light">
      <StotraScreen />
    </ThemeProvider>,
  );
  expect(q.getByText('नित्यक्रम')).toBeTruthy();
  expect(q.getByText('करुणात्रिपदी')).toBeTruthy();
  expect(q.getByTestId('contents-entry-45')).toBeTruthy();
  expect(q.queryByTestId('contents-entry-46')).toBeNull();
  for (const i of [0, 9, 45]) expect(q.getByTestId(`contents-entry-${i}`).props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
});
