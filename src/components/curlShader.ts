/**
 * SkSL for the page curl. The geometry and its notation are in src/components/curlGeometry.ts; curlLayers there
 * does the same arithmetic in TypeScript and the tests hold the two together. The offline prototype
 * (docs/page-curl-prototype/render.js) loads this file directly, so there is no copy to keep in step.
 *
 * Per pixel and in closed form: the pixel's distance past the fold is worked back to the paper that lands
 * there (the flap, the back of the paper on the roll, the printed face inside the roll) and the pieces that
 * are on the page are drawn, over the flat page or the page underneath. No loops; at most three texture reads
 * per pixel. Shadows are worked out from distances, so they are smooth and cost one formula each.
 *
 * Uniforms, in declaration order (SkiaCurl and the prototype pass them like this):
 *   page (w, h), area (w, h), px, O, n, r, paper (rgb 0..1)
 */
export const CURL_SKSL = `
uniform shader front;   // the page being turned (premultiplied alpha; anything outside the paper is transparent)
uniform shader under;   // the page underneath
uniform float2 page;    // the paper's size, starting at the textures' origin
uniform float2 area;    // the page area round the paper (the paper fills it on a flat page): shadows stay inside it
uniform float px;       // one screen pixel, in these units: edges are anti-aliased over one pixel
uniform float2 O;       // a point on the fold line
uniform float2 n;       // unit normal of the fold, towards the lifted paper
uniform float r;        // the roll's radius; below half a pixel the page lies flat
uniform float3 paper;   // paper colour, for the back of the page

const float PI = 3.14159265;

// Signed distance from q to the edge of a size.x by size.y box at the origin: negative inside.
float boxDist(float2 q, float2 size) {
  float2 d = abs(q - 0.5 * size) - 0.5 * size;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// How much of a pixel lies inside an edge that is d away (d < 0: inside).
float coverage(float d) { return clamp(0.5 - d / px, 0.0, 1.0); }

// How far q, a point of the paper on the roll, is from the paper's edge on screen. Across the roll (along n) the
// paper is foreshortened by g, along the roll not at all, so it depends on which way the nearest edge lies: the
// fore-edge comes closer, the top and bottom edges do not, and edges are anti-aliased over one screen pixel.
float rollEdge(float2 q, float g) {
  float2 h = 0.5 * page;
  float2 d = abs(q - h) - h;
  float2 s = sign(q - h);
  float2 o = max(d, 0.0);
  float lo = length(o);
  float2 way = lo > 0.0 ? s * o / lo : (d.x > d.y ? float2(s.x, 0.0) : float2(0.0, s.y));   // out of the paper
  float a = dot(way, n) / g;
  float b = dot(way, float2(-n.y, n.x));
  return boxDist(q, page) / max(sqrt(a * a + b * b), 1.0);
}

float4 over(float4 top, float4 bottom) { return top + bottom * (1.0 - top.a); }

// A shadow of strength s at p. It darkens the textures and, where they are clear, whatever is drawn under the
// canvas, but nothing beyond the page area.
float4 shade(float4 col, float s, float2 p) { return over(float4(0.0, 0.0, 0.0, s * coverage(boxDist(p, area))), col); }

// The back of the page: paper, with the print showing through mirrored at 72% of its contrast, as on the
// reference, as through thin paper.
float4 backOf(float4 c) { return float4(mix(paper * c.a, c.rgb, 0.72), c.a); }

// Soft light on the roll, from m = (distance past the fold / radius)^2, the squared sine of the paper's tilt:
// 1 where it lies flat, 0.57 edge-on at the roll's outline. Fitted to the reference; never black.
float light(float m) { float m2 = m * m; return 1.0 - 0.3 * m - 0.13 * m2 * m2; }

// A soft shadow beside a paper edge, gap away from it: 9% at the edge, fading almost linearly to nothing a
// sixth of the roll's radius away (about 40 px on the reference), so it grows in with the curl.
float edgeShadow(float gap) { return 0.09 * pow(1.0 - clamp(gap / (0.17 * r), 0.0, 1.0), 1.3); }

half4 main(float2 p) {
  if (r < 0.5 * px) return half4(front.eval(p));
  float v = dot(p - O, n);   // distance past the fold

  if (v < 0.0) {
    // The flat page, perhaps under the flap: the lifted paper mirrored back across the fold.
    float4 cur = front.eval(p);
    float2 q = p + n * (PI * r - 2.0 * v);
    float gap = boxDist(q, page);   // > 0: the flap does not reach this pixel, and gap is how far its edge is
    float4 col = shade(cur, edgeShadow(gap), p);   // the flap's shadow on the page
    float cover = coverage(gap);
    if (cover > 0.0) col = over(backOf(front.eval(q)) * cover, col);
    return half4(col);
  }

  // The lifted side: the roll, then the page underneath in the roll's shadow (12% at the outline, as on the
  // reference, and a little deeper under the roll where the paper has run out).
  float beyond = v - r;
  float4 col = shade(under.eval(p), 0.12 * exp(-max(beyond, 0.0) / (0.235 * r)) + 0.1 * clamp(-beyond / r, 0.0, 1.0), p);
  if (beyond < px) {
    float x = min(v / r, 1.0);
    float as = asin(x);                  // the angle round the roll of the rising side; the top side is at pi - as
    float lit = light(x * x);            // both sides are tilted alike here
    float g = max(sqrt(1.0 - x * x), 0.2);   // screen length per paper length across the roll
    float rim = coverage(beyond);            // anti-aliased outline
    // Rising side: the printed face, seen inside the roll.
    float2 q1 = p + n * (r * as - v);
    float c1 = coverage(rollEdge(q1, g)) * rim;
    if (c1 > 0.0) {
      float4 f = front.eval(q1);
      col = over(float4(f.rgb * lit, f.a) * c1, col);
    }
    // Falling side: the back of the paper, on top, continuous with the flap. Where the paper's edge arches
    // over the roll, it shades what is below it the way the flap's edge shades the page.
    float2 q2 = p + n * (r * (PI - as) - v);
    float gap2 = rollEdge(q2, g);
    col = shade(col, edgeShadow(gap2) * rim, p);
    float c2 = coverage(gap2) * rim;
    if (c2 > 0.0) {
      float4 f = backOf(front.eval(q2));
      col = over(float4(f.rgb * lit, f.a) * c2, col);
    }
  }
  return half4(col);
}
`;
