/**
 * SkSL for the page curl (see docs/reader-architecture.md; docs/page-curl-prototype/curl.sksl is a copy for
 * the CanvasKit prototype and must be kept identical). `front` is the page being lifted, `under` the page below.
 */
export const CURL_SKSL = `
// A page curled round a cone, as on a Kindle. Geometry in src/components/curlGeometry.ts.
//
// The page is held at a corner and pulled; the fold meets the page edge at the apex A. Round the apex, paper at
// distance rho and angle theta (measured from the fold, towards the lifted side) is carried onto a cone of
// half-angle gamma lying along the fold: it rises round the cone (angle phi = theta / sin(gamma)), wraps half way
// (phi = pi), then lies back as a flap, unrolled like a fan, so the flap's free edge is a curve that narrows to
// the apex. Every screen pixel is inverted back to the page in closed form.
uniform shader front;   // the page being lifted (premultiplied alpha: its margins are transparent)
uniform shader under;   // the page underneath
uniform float2 size;    // page size in pixels
uniform float2 A;       // the apex: where the fold leaves the page edge
uniform float2 t;       // unit vector from the apex along the fold, into the page
uniform float2 n;       // unit normal of the fold, pointing at the lifted part
uniform float gamma;    // half-angle of the cone, radians
uniform float3 paper;   // paper colour (for the underside)
uniform float lift;     // 0..1: how much of the flap shows (a corner lift shows it, a mid-height drag is mostly the roll)

const float PI = 3.14159265;

bool inside(float2 q) { return q.x >= 0.0 && q.y >= 0.0 && q.x <= size.x && q.y <= size.y; }

// Colours are premultiplied, so shading scales the colour and keeps the alpha: transparent stays transparent.
half4 shade(half4 c, float k) { return half4(c.rgb * k, c.a); }
half4 over(half4 top, half4 bottom) { return top + bottom * (1.0 - top.a); }

// A page texel seen from behind: the printed text shows faintly, mirrored, through the paper.
half4 underside(half4 c, float lit) {
  half3 col = mix(c.rgb, half3(paper) * c.a, 0.62);
  return half4(col * lit, c.a);
}

// Where paper at polar (rho, theta) round the apex sits on the flat page.
float2 paperAt(float rho, float theta) { return A + t * (rho * cos(theta)) + n * (rho * sin(theta)); }

// The flap: the paper beyond the roll, lying back over the page. Returns its page position, or (-1,-1) if none.
float2 flapAt(float u, float v) {
  float rho = u / cos(2.0 * gamma);
  float theta = PI * sin(gamma) - v / rho;
  if (theta >= PI) return float2(-1.0);
  return paperAt(rho, theta);
}

half4 main(float2 p) {
  float s = sin(gamma);
  float s2 = s * s;
  float c2 = cos(gamma) * cos(gamma);
  float u = dot(p - A, t);
  float v = dot(p - A, n);
  float ring = min(6.0 + max(u, 0.0) * s, 30.0);   // how wide the shadows are: the cone's radius here, capped so far ends stay crisp

  if (v <= 0.0) {                          // the page that has not been lifted
    half4 page = shade(front.eval(p), 1.0 - 0.16 * exp(v / (ring * 0.8)) * clamp(u / ring, 0.0, 1.0));   // soft shadow of the roll
    if (lift > 0.0 && u > 0.0) {
      float2 q = flapAt(u, v);
      if (inside(q)) {
        half4 flap = underside(front.eval(q), 0.92 + 0.06 * (1.0 - exp(v / 60.0)));
        float edge = min(min(q.x, size.x - q.x), min(q.y, size.y - q.y));
        flap = shade(flap, 0.90 + 0.10 * clamp(edge / 3.0, 0.0, 1.0));    // the paper's edge reads as a thin line
        page = mix(page, over(flap, page), lift);
      } else {
        // the flap's shadow on the page: taps beyond its free edge, softer the further they reach
        float hit = 0.0;
        float jit = fract(52.9829189 * fract(dot(p, float2(0.06711056, 0.00583715))));   // per-pixel jitter hides the tap steps
        for (int i = 0; i < 10; i++) {
          float d = (float(i) + jit) * 11.0;
          hit += inside(flapAt(u, v + d)) ? (1.0 - d / 120.0) * 0.18 : 0.0;
        }
        page = shade(page, 1.0 - 0.26 * lift * hit);
      }
    }
    return page;
  }

  if (u > 0.0) {                           // the roll
    float T = v / u;
    float amp = sqrt(1.0 + T * T * s2);
    float arg = T * c2 / (s * amp);
    if (arg <= 1.0) {
      float delta = atan(T * s);
      float a = asin(arg);
      float phi1 = delta + a;              // rising side, printed face up
      float phi2 = delta + PI - a;         // falling side, underside up (on top)
      half4 lower = shade(under.eval(p), 0.66);
      if (phi1 > 0.0 && phi1 < PI) {
        float rho1 = u / (c2 + s2 * cos(phi1));
        float2 q1 = paperAt(rho1, phi1 * s);
        if (inside(q1)) lower = shade(front.eval(q1), 0.82 + 0.18 * sin(phi1));
      }
      if (phi2 > 0.0 && phi2 < PI) {
        float rho2 = u / (c2 + s2 * cos(phi2));
        float2 q2 = paperAt(rho2, phi2 * s);
        if (inside(q2)) return over(underside(front.eval(q2), 0.92 + 0.08 * sin(phi2)), lower);   // continuous with the flap
      }
      return lower;
    }
  }

  // beyond the roll: the next page, shadowed by it
  float dist = (u > 0.0) ? v - u * s / sqrt(cos(2.0 * gamma)) : v;
  return shade(under.eval(p), 1.0 - 0.26 * exp(-dist / (ring * 2.0)));
}
`;
