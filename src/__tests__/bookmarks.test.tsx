import React from 'react';
import { Text } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { PrimaryButton } from '@/components/Buttons';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { BookmarksProvider, useBookmarks } from '@/state/BookmarksProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});

afterEach(async () => {
  await cleanup();
});

describe('bookmarks state', () => {
  function Probe() {
    const { bookmarks, toggle } = useBookmarks();
    const mark = { id: 'modern:page-1', title: 'पान 1', route: '/reader/modern' };
    return (
      <>
        <Text>{String(bookmarks.length)}</Text>
        <PrimaryButton label="toggle" onPress={() => toggle(mark)} />
      </>
    );
  }

  it('toggles a bookmark on and off', async () => {
    const view = await render(
      <ThemeProvider initial="light">
        <BookmarksProvider>
          <Probe />
        </BookmarksProvider>
      </ThemeProvider>,
    );
    expect(view.getByText('0')).toBeTruthy();
    await act(async () => {
      fireEvent.press(view.getByRole('button', { name: 'toggle' }));
    });
    expect(view.getByText('1')).toBeTruthy();
    await act(async () => {
      fireEvent.press(view.getByRole('button', { name: 'toggle' }));
    });
    expect(view.getByText('0')).toBeTruthy();
  });
});
