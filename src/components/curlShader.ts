/**
 * SkSL for the page curl (see docs/reader-architecture.md; docs/page-curl-prototype/curl.sksl is a copy for
 * the CanvasKit prototype and must be kept identical). `front` is the page being lifted, `under` the page below.
 */
export const CURL_SKSL = `
uniform shader front;   // the page being lifted (premultiplied alpha: its margins are transparent)
uniform shader under;   // the page underneath
uniform float2 size;    // page size in pixels
uniform float2 m;       // a point on the contact line, under the finger
uniform float2 n;       // unit normal of the contact line, pointing at the lifted part
uniform float r;        // roll radius at the apex (the point of the cone, under the finger)
uniform float3 paper;   // paper colour (for the underside)
uniform float lift;     // 0..1: how much of the paper beyond the roll lies flat over the page (a corner lift shows its flap)
uniform float2 a;       // apex of the cone: the thinnest part of the roll, on the contact line under the finger
uniform float k;        // how fast the radius grows along the fold, so the roll is a cone and not a band

const float PI = 3.14159265;

bool inside(float2 q) { return q.x >= 0.0 && q.y >= 0.0 && q.x <= size.x && q.y <= size.y; }

// Colours are premultiplied, so shading scales the colour and keeps the alpha: transparent stays transparent.
half4 shade(half4 c, float k) { return half4(c.rgb * k, c.a); }
half4 over(half4 top, half4 bottom) { return top + bottom * (1.0 - top.a); }

// A page texel seen from behind: the printed text shows faintly, mirrored, through the paper.
half4 underside(half4 c, float lit, float shine) {
  half3 col = mix(c.rgb, half3(paper) * c.a, 0.62);
  return half4(col * lit + half3(shine * c.a), c.a);
}

half4 main(float2 p) {
  float s = dot(p - m, n);                 // signed distance past the contact line
  float along = dot(p - a, float2(-n.y, n.x));                       // distance along the fold from the apex
  float R = min(r + k * (sqrt(along * along + 3600.0) - 60.0), 80.0);   // local radius: grows away from the apex, rounded so the fold edge is a smooth curve

  if (s <= 0.0) {                          // the page that has not been lifted
    half4 page = shade(front.eval(p), 1.0 - 0.16 * exp(s / (R * 0.8)));   // soft shadow of the roll
    if (lift > 0.0) {                      // the flap: paper past the roll, lying back over the page
      float2 srcF = p + n * (PI * R - 2.0 * s);
      if (inside(srcF)) {
        float lit = 0.92 + 0.06 * (1.0 - exp(s / (R * 3.0)));   // ends where the roll's shading begins, so there is no line between them
        half4 flap = underside(front.eval(srcF), lit, 0.0);
        float edge = min(min(srcF.x, size.x - srcF.x), min(srcF.y, size.y - srcF.y));
        flap = shade(flap, 0.90 + 0.10 * clamp(edge / 3.0, 0.0, 1.0));    // the paper's edge reads as a thin line
        page = mix(page, over(flap, page), lift);
      } else {
        // the flap's shadow on the page: taps beyond its leading edge, softer the further they reach
        float hit = 0.0;
        float jit = fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715))));   // per-pixel jitter hides the tap steps
        for (int i = 0; i < 10; i++) {
          float d = (float(i) + jit) * 11.0;
          hit += inside(srcF - n * d) ? (1.0 - d / 120.0) * 0.18 : 0.0;
        }
        page = shade(page, 1.0 - 0.26 * lift * hit);
      }
    }
    return page;
  }

  if (s < R) {                             // the roll
    float t1 = asin(s / R);                // rising side, printed face up
    float t2 = PI - t1;                    // falling side, underside up (on top)
    half4 lower = shade(under.eval(p), 0.66);
    float2 src1 = p + n * (R * t1 - s);
    if (inside(src1)) lower = shade(front.eval(src1), 0.82 + 0.18 * sin(t1));
    float2 src2 = p + n * (R * t2 - s);
    if (inside(src2)) {
      float st = max(sin(t2), 0.0);
      half4 top = underside(front.eval(src2), 0.92 + 0.08 * st, 0.0);   // continuous with the flap; the outer silhouette is the only edge
      return over(top, lower);
    }
    return lower;
  }

  float shadow = 0.38 * exp(-(s - R) / (R * 2.4));   // the next page, shadowed by the roll
  return shade(under.eval(p), 1.0 - shadow);
}
`;
