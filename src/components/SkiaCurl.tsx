import React from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';
import { Canvas, Fill, Group, ImageShader, Shader, Skia, makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import { CURL_SKSL } from './curlShader';
import { holdPose, type Bleed, type CurlHold, type PageSize } from './PageCurl';

// The lifting page's layer has zIndex 1; the canvas must be above it or the curl is hidden behind the flat page.
const styles = StyleSheet.create({ canvas: { position: 'absolute', zIndex: 3 } });

/**
 * The shader, checked once on the CPU. Native Skia throws on SkSL it cannot compile (skiaLoader catches that and
 * keeps the layered curl); the web build returns null. This check does not depend on the device: the GPU
 * program is built on the first draw, and a driver that rejected it would leave the canvas empty, with nothing
 * here to notice. Only a device run can show that.
 */
const effect = Skia.RuntimeEffect.Make(CURL_SKSL);
export const skiaCurlAvailable = effect !== null;
export { makeImageFromView };

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * The page curl drawn by one GPU shader over two page textures. The pose is worked out from shared values on
 * the UI thread, so a turn makes no React renders.
 *
 * `size` is the page area the textures cover (from its top-left); `sheet` is the paper within it, from the
 * same corner. The canvas reaches `bleed` past the area on each side, so that the curl is not cut off by the
 * page's frame: it carries on to the screen's edge, or under the header.
 */
export function SkiaCurl({
  hold,
  size,
  sheet,
  bleed,
  paper,
  front,
  under,
}: {
  hold: CurlHold;
  size: PageSize;
  sheet: PageSize;
  bleed: Bleed;
  paper: string;
  front: SkImage;
  under: SkImage;
}) {
  const rgb = hexToRgb(paper);
  const px = 1 / PixelRatio.get(); // Skia draws in density-independent pixels
  const uniforms = useDerivedValue(() => {
    const c = holdPose(hold, sheet);
    // In curlShader.ts's order: page, area, px, O, n, r, paper.
    return { page: [sheet.w, sheet.h], area: [size.w, size.h], px, O: [c.ox, c.oy], n: [c.nx, c.ny], r: c.ok ? c.r : 0, paper: rgb };
  });
  if (!effect) return null;
  const rect = { x: 0, y: 0, width: size.w, height: size.h };
  return (
    <Canvas pointerEvents="none" style={[styles.canvas, { left: -bleed.left, top: -bleed.top, right: -bleed.right, bottom: -bleed.bottom }]}>
      {/* Page coordinates: the shader and the textures both have their origin at the page's top-left. */}
      <Group transform={[{ translateX: bleed.left }, { translateY: bleed.top }]}>
        <Fill>
          <Shader source={effect} uniforms={uniforms}>
            <ImageShader image={front} fit="fill" rect={rect} />
            <ImageShader image={under} fit="fill" rect={rect} />
          </Shader>
        </Fill>
      </Group>
    </Canvas>
  );
}
