import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ContentsListScreen } from '@/screens/ContentsListScreen';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

afterEach(async () => {
  await cleanup();
});

it('lists entries with their printed pages, opens only those whose page exists, and says why the rest do nothing', async () => {
  const q = await render(
    <ThemeProvider initial="light">
      <ContentsListScreen title="चाचणी विभाग" note="टीप" items={[{ title: 'चाचणी एक', page: '१', pageId: 'main.p001' }, { title: 'चाचणी दोन', page: '५' }, { title: 'चाचणी तीन' }]} />
    </ThemeProvider>,
  );
  expect(q.getByText('चाचणी एक')).toBeTruthy();
  expect(q.getByText('५')).toBeTruthy();
  expect(q.getByTestId('contents-note')).toBeTruthy();
  await fireEvent.press(q.getByTestId('contents-entry-0'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/reader', params: { page: 'main.p001' } });
  expect(q.getByTestId('contents-entry-1').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  await fireEvent.press(q.getByTestId('contents-entry-1'));
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(q.getByLabelText('चाचणी दोन, पान ५')).toBeTruthy();
  expect(q.getByLabelText('चाचणी तीन')).toBeTruthy();
});
