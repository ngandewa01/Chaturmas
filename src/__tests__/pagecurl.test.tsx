import React from 'react';
import { StyleSheet, Text } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { cleanup, render } from '@testing-library/react-native';
import { LiftedPaper, PageFold, ROLL_STRIPS, stripPlacement, type CurlHold } from '@/components/PageCurl';
import { ROLL_MAX, curlPose } from '@/components/curlGeometry';

afterEach(async () => {
  await cleanup();
});

const W = 400;
const H = 740;
const SIZE = { w: W, h: H };
/** The paper one strip of the roll carries, as PageFold sizes them. */
const STRIP = (Math.PI * ROLL_MAX * W) / ROLL_STRIPS;

/** A stand-in shared value, like the ones the test setup's Reanimated stub makes. */
function shared(initial: number) {
  const v = { value: initial, get: () => v.value, set: (n: number) => (v.value = n) };
  return v as unknown as SharedValue<number>;
}

/** A turn held at the middle of the fore-edge and pulled straight across by d. */
const pulled = (d: number): CurlHold => ({ hx: shared(W), hy: shared(H / 2), fx: shared(W - d), fy: shared(H / 2) });

const isShared = (v: object) => 'value' in v && 'get' in v && 'set' in v;

/**
 * The shared values a style follows. Reanimated re-runs a style when the shared values in its closure change,
 * and finds them as it does here (extractInputs in mappers.native.ts): inside arrays and plain objects, but not
 * inside the functions the style calls.
 */
function followed(inputs: unknown, found: unknown[] = []): unknown[] {
  if (Array.isArray(inputs)) for (const input of inputs) if (input) followed(input, found);
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) return found;
  if (isShared(inputs)) found.push(inputs);
  else if (Object.getPrototypeOf(inputs) === Object.prototype) for (const v of Object.values(inputs)) if (v) followed(v, found);
  return found;
}

describe('the layered curl', () => {
  it('moves every one of its styles with the turn, none left where it began', async () => {
    const reanimated = jest.requireMock('react-native-reanimated') as { useAnimatedStyle: (updater: unknown) => unknown };
    const updaters: { __closure?: unknown }[] = [];
    const spy = jest.spyOn(reanimated, 'useAnimatedStyle').mockImplementation((updater: unknown) => {
      updaters.push(updater as { __closure?: unknown });
      return {};
    });
    try {
      const hold = pulled(120);
      await render(
        <>
          <PageFold hold={hold} size={SIZE} sheet={SIZE} page={<Text>front</Text>} shadows />
          <LiftedPaper hold={hold} size={SIZE} sheet={SIZE} paper="#fff" back={<Text>back</Text>} />
        </>,
      );
      // In each part the fold's frame (3); in the page, the roll's shadow and the flap's; in the lifted paper, the
      // flap and three for each strip of the roll.
      expect(updaters.length).toBeGreaterThanOrEqual(2 * 3 + 2 + 1 + 3 * ROLL_STRIPS);
      for (const updater of updaters) {
        expect(updater.__closure).toBeDefined(); // the worklets Babel plugin has run, as in the app
        const inputs = followed(updater.__closure);
        for (const v of [hold.hx, hold.hy, hold.fx, hold.fy]) expect(inputs).toContain(v);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('keeps the static copies of the page to the paper, even a copy whose text runs past its foot', async () => {
    const q = await render(<LiftedPaper hold={pulled(120)} size={SIZE} sheet={SIZE} paper="#fff" back={<Text>back</Text>} />);
    const copies = q.container.queryAll((n) => n.props.importantForAccessibility === 'no-hide-descendants');
    expect(copies.length).toBeGreaterThanOrEqual(ROLL_STRIPS + 1); // one in each strip of the roll, one on the flap
    for (const copy of copies) expect(StyleSheet.flatten(copy.props.style).overflow).toBe('hidden');
  });
});

describe('the strips of the layered roll', () => {
  /** Every strip's placement for a pose, with the paper it shows: its own strip and a pixel either side. */
  const strips = (d: number) => {
    const c = curlPose(W, H / 2, W - d, H / 2, W, H);
    const placed = Array.from({ length: ROLL_STRIPS }, (_, k) => ({ k, mid: (k + 0.5) * STRIP, from: k * STRIP - 1, to: (k + 1) * STRIP + 1, ...stripPlacement(c, k, STRIP) }));
    return { c, placed };
  };

  // Every pull of a turn, a pixel apart, from the first lift to the page carried off.
  const PULLS = Array.from({ length: Math.round(2.2 * W) - 1 }, (_, i) => i + 2);

  it('draws all of the roll at every pull, its top turned over, with no gap', () => {
    const gaps: string[] = [];
    for (const d of PULLS) {
      const { c, placed } = strips(d);
      if (!c.ok) continue;
      const roll = Math.PI * c.r; // the paper the half turn takes
      for (let b = 0; b < roll; b += 0.25) {
        if (!placed.some((s) => s.on && b >= s.from && b <= s.to)) {
          gaps.push(`pull ${d}: paper ${b} px past the fold, on a roll of ${roll.toFixed(1)} px`);
          break;
        }
      }
      // The top of the roll is the back of the paper, so the strip drawn there is turned over.
      const top = placed.filter((s) => s.on && s.from < roll).pop();
      expect(top?.scale).toBeLessThan(0);
    }
    expect(gaps).toEqual([]);
  });

  it('puts the paper where the roll puts it, and carries on as the flap past the roll', () => {
    let worst = 0;
    let worstFlap = 0;
    for (const d of PULLS) {
      const { c, placed } = strips(d);
      if (!c.ok) continue;
      const roll = Math.PI * c.r;
      // Where the paper b past the fold is drawn, from the fold: round the cylinder, then mirrored back as the flap.
      const truth = (b: number) => (b < roll ? c.r * Math.sin(b / c.r) : roll - b);
      for (const s of placed.filter((p) => p.on)) {
        for (let b = Math.max(0, s.from); b <= s.to; b += 0.25) {
          const error = Math.abs(s.shift + s.scale * (b - s.mid) - truth(b));
          // A strip whose middle is past the roll goes on exactly as the flap, which is drawn over it there.
          if (s.mid >= roll && b >= roll) worstFlap = Math.max(worstFlap, error);
          // Everywhere else, close, once the roll is a strip or more across. (A smaller roll, the first few pixels
          // of a pull, is coarser: the strips are sized for the full roll.)
          else if (c.r >= 1.25 * STRIP) worst = Math.max(worst, error);
        }
      }
    }
    expect(worstFlap).toBeLessThan(1e-9);
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(2.5);
  });

  it('draws nothing while the page lies flat', () => {
    const flat = curlPose(W, H / 2, W, H / 2, W, H);
    expect(flat.ok).toBe(false);
    for (let k = 0; k < ROLL_STRIPS; k++) expect(stripPlacement(flat, k, STRIP).on).toBe(false);
  });
});
