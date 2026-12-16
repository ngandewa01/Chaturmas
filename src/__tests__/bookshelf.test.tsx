import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { Bookshelf } from '@/components/Bookshelf';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});

afterEach(async () => {
  await cleanup();
});

describe('Bookshelf', () => {
  it('uses the singular count for one book and opens it on press', async () => {
    const onOpen = jest.fn();
    const q = await render(
      <ThemeProvider initial="light">
        <Bookshelf title="चातुर्मास" emptySlots={2} books={[{ id: 'a', title: 'संपूर्ण चातुर्मास', progress: 0.25, color: '#172D59', onOpen }]} />
      </ThemeProvider>,
    );
    expect(q.getByText('1 पुस्तक')).toBeTruthy();
    expect(q.getAllByLabelText('रिकामी जागा, लवकरच')).toHaveLength(2);
    fireEvent.press(q.getByRole('button', { name: 'संपूर्ण चातुर्मास, 25% वाचून झाले' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('uses a custom count and the title alone as label when there is no progress', async () => {
    const q = await render(
      <ThemeProvider initial="light">
        <Bookshelf title="उपासना" tone="blue" countLabel="1 विभाग" books={[{ id: 'v', title: 'पूजा विधी', color: '#526F59', onOpen: () => {} }]} />
      </ThemeProvider>,
    );
    expect(q.getByText('1 विभाग')).toBeTruthy();
    expect(q.getByRole('button', { name: 'पूजा विधी' })).toBeTruthy();
  });

  it('uses the plural count for an empty shelf', async () => {
    const q = await render(
      <ThemeProvider initial="dark">
        <Bookshelf title="इतर ग्रंथ" tone="blue" books={[]} emptySlots={3} />
      </ThemeProvider>,
    );
    expect(q.getByText('0 पुस्तके')).toBeTruthy();
  });
});
