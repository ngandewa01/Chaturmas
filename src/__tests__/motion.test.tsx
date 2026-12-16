import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { FadeRise, CrossFade, SettleIcon } from '@/components/Motion';
import { ThemeProvider } from '@/theme/ThemeProvider';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

describe('motion primitives render their children', () => {
  it('FadeRise, CrossFade and SettleIcon keep content visible', async () => {
    const view = await render(
      <ThemeProvider initial="light">
        <FadeRise index={3}><Text>a</Text></FadeRise>
        <CrossFade keyValue="modern"><Text>b</Text></CrossFade>
        <SettleIcon active><Text>c</Text></SettleIcon>
      </ThemeProvider>,
    );
    expect(view.getByText('a')).toBeTruthy();
    expect(view.getByText('b')).toBeTruthy();
    expect(view.getByText('c')).toBeTruthy();
  });
});
