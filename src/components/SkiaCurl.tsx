import React from 'react';
import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { Canvas, Fill, ImageShader, Shader, Skia, makeImageFromView, type SkImage } from '@shopify/react-native-skia';
import { CURL_SKSL } from './curlShader';
import { curlUniforms, type PageSize } from './PageCurl';

/** The compiled shader; null if the device rejects it, in which case callers keep the layered curl. */
// The lifting page's layer has zIndex 1; the canvas must be above it or the curl is hidden behind the flat page.
const styles = StyleSheet.create({ canvas: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 3 } });

const effect = Skia.RuntimeEffect.Make(CURL_SKSL);
export const skiaCurlAvailable = effect !== null;
export { makeImageFromView };

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * The page curl drawn by one GPU shader over two page textures. Everything that moves is a Reanimated
 * shared value read on the UI thread, so a turn makes no React renders.
 */
export function SkiaCurl({
  p,
  grab,
  lean,
  size,
  paper,
  front,
  under,
}: {
  p: SharedValue<number>;
  grab: SharedValue<number>;
  lean: SharedValue<number>;
  size: PageSize;
  paper: string;
  front: SkImage;
  under: SkImage;
}) {
  const { w, h } = size;
  const rgb = hexToRgb(paper);
  const uniforms = useDerivedValue(() => {
    const u = curlUniforms(p.get(), w, h, grab.get(), lean.get());
    return { size: [w, h], A: [u.ax, u.ay], t: [u.tx, u.ty], n: [u.nx, u.ny], gamma: u.gamma, lift: u.lift, paper: rgb };
  });
  if (!effect) return null;
  const rect = { x: 0, y: 0, width: w, height: h };
  return (
    <Canvas style={styles.canvas} pointerEvents="none">
      <Fill>
        <Shader source={effect} uniforms={uniforms}>
          <ImageShader image={front} fit="fill" rect={rect} />
          <ImageShader image={under} fit="fill" rect={rect} />
        </Shader>
      </Fill>
    </Canvas>
  );
}
