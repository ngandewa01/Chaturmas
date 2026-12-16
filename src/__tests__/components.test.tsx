import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { PrimaryButton, SecondaryButton, IconButton } from '@/components/Buttons';
import { BookmarkButton, ReadingProgress, ThemeSelector, SearchBar, LoadingState } from '@/components/Controls';
import { ContentCard, BookCard } from '@/components/Cards';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText } = require('react-native');
  return { Ionicons: (props: { name: string }) => <RNText>{props.name}</RNText> };
});

let q: Awaited<ReturnType<typeof render>>;

afterEach(async () => {
  await cleanup();
});
const wrap = async (ui: React.ReactElement) => {
  q = await render(<ThemeProvider initial="light">{ui}</ThemeProvider>);
  return q;
};

describe('buttons', () => {
  it('PrimaryButton fires onPress and exposes a button role with its label', async () => {
    const onPress = jest.fn();
    await wrap(<PrimaryButton label="पुढे जा" onPress={onPress} />);
    const button = q.getByRole('button', { name: 'पुढे जा' });
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('disabled PrimaryButton does not fire and reports disabled state', async () => {
    const onPress = jest.fn();
    await wrap(<PrimaryButton label="लवकरच" onPress={onPress} disabled />);
    const button = q.getByRole('button', { name: 'लवकरच' });
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('SecondaryButton fires onPress', async () => {
    const onPress = jest.fn();
    await wrap(<SecondaryButton label="पुनर्संचयित" onPress={onPress} />);
    fireEvent.press(q.getByRole('button', { name: 'पुनर्संचयित' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('IconButton requires and exposes an accessible label', async () => {
    const onPress = jest.fn();
    await wrap(<IconButton icon="close" label="बंद करा" onPress={onPress} />);
    fireEvent.press(q.getByRole('button', { name: 'बंद करा' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('disabled IconButton (no previous page) does not fire and is announced as unavailable', async () => {
    const onPress = jest.fn();
    await wrap(<IconButton icon="chevron-back" label="मागील पान" onPress={onPress} disabled />);
    const button = q.getByRole('button', { name: 'मागील पान' });
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('controls', () => {
  it('ThemeSelector reports the chosen preference as a radio group', async () => {
    const onChange = jest.fn();
    await wrap(<ThemeSelector value="system" onChange={onChange} />);
    expect(q.getByRole('radio', { name: 'गडद' })).toBeTruthy();
    fireEvent.press(q.getByRole('radio', { name: 'गडद' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  it('BookmarkButton exposes checked state and an action label', async () => {
    const onToggle = jest.fn();
    const { rerender } = await wrap(<BookmarkButton active={false} onToggle={onToggle} label="पान 2" />);
    expect(q.getByRole('button', { name: 'पान 2 जोडा' })).toBeTruthy();
    await rerender(<ThemeProvider initial="light"><BookmarkButton active onToggle={onToggle} label="पान 2" /></ThemeProvider>);
    expect(q.getByRole('button', { name: 'पान 2 काढा' }).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
  });

  it('ReadingProgress clamps and announces its value', async () => {
    await wrap(<ReadingProgress value={1.7} label="वाचन प्रगती" />);
    const bar = q.getByRole('progressbar', { name: 'वाचन प्रगती' });
    expect(bar.props.accessibilityValue).toEqual(expect.objectContaining({ now: 100, min: 0, max: 100 }));
  });

  it('SearchBar reports text changes and offers a clear action', async () => {
    const onChange = jest.fn();
    await wrap(<SearchBar value="व्रत" onChangeText={onChange} />);
    fireEvent.press(q.getByRole('button', { name: 'शोध पुसा' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('LoadingState is announced as a progress indicator', async () => {
    await wrap(<LoadingState label="लोड होत आहे" />);
    expect(q.getByRole('progressbar', { name: 'लोड होत आहे' })).toBeTruthy();
  });
});

describe('cards', () => {
  it('ContentCard and BookCard are buttons with descriptive labels', async () => {
    const onCard = jest.fn();
    const onBook = jest.fn();
    await wrap(
      <>
        <ContentCard title="व्रते" subtitle="उपासना" onPress={onCard} />
        <BookCard title="संपूर्ण चातुर्मास" subtitle="मुख्य ग्रंथ" pages={0} progress={0.25} onPress={onBook} />
      </>,
    );
    fireEvent.press(q.getByRole('button', { name: 'व्रते. उपासना' }));
    expect(onCard).toHaveBeenCalled();
    fireEvent.press(q.getByRole('button', { name: 'संपूर्ण चातुर्मास, मुख्य ग्रंथ, 25% वाचून झाले' }));
    expect(onBook).toHaveBeenCalled();
  });
});
