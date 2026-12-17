/**
 * SkSL for the page curl (see docs/reader-architecture.md; docs/page-curl-prototype/curl.sksl is a copy for
 * the CanvasKit prototype and must be kept identical). `front` is the page being lifted, `under` the page below.
 */
export const CURL_SKSL = `
uniform shader front;   // the page being lifted
uniform shader under;   // the page underneath
uniform float2 size;    // page size in pixels
uniform float2 m;       // a point on the contact line, under the finger
uniform float2 n;       // unit normal of the contact line, pointing at the lifted part
uniform float r;        // cylinder radius
uniform float3 paper;   // paper colour (for the underside)
uniform float lift;     // 0..1: how much of the paper beyond the roll lies flat over the page (a corner lift shows its flap)

const float PI = 3.14159265;

bool inside(float2 q) { return q.x >= 0.0 && q.y >= 0.0 && q.x <= size.x && q.y <= size.y; }

half4 main(float2 p) {
  float s = dot(p - m, n);                 // signed distance past the contact line

  if (s <= 0.0) {                          // the page that has not been lifted
    half4 c = front.eval(p);
    float rollShade = 0.16 * exp(s / (r * 0.8)); // soft shadow of the roll on the page
    half3 page = c.rgb * (1.0 - rollShade);
    if (lift > 0.0) {                      // the flap: paper past the roll, lying back over the page
      float2 srcF = p + n * (PI * r - 2.0 * s);
      if (inside(srcF)) {
        half3 t = front.eval(srcF).rgb;
        half3 flap = mix(t, half3(paper), 0.80) * (0.70 + 0.30 * (1.0 - exp(s / (r * 3.0))));
        float edge = min(min(srcF.x, size.x - srcF.x), min(srcF.y, size.y - srcF.y));
        flap *= 0.88 + 0.12 * clamp(edge / 3.0, 0.0, 1.0);      // the paper's edge reads as a thin line
        page = mix(page, flap, lift);
      }
    }
    return half4(page, 1.0);
  }

  if (s < r) {                             // the roll
    float k = s / r;                       // sin of the angle round the cylinder
    float t1 = asin(k);                    // rising side, printed face up
    float t2 = PI - t1;                    // falling side, underside up (on top)
    float2 src2 = p + n * (r * t2 - s);
    if (inside(src2)) {
      half3 c = front.eval(src2).rgb;
      half3 col = mix(c, half3(paper), 0.80);       // text shows faintly, mirrored
      float lit = 0.58 + 0.42 * pow(max(sin(t2), 0.0), 0.8);   // dark as it turns away
      float shine = 0.22 * pow(max(sin(t2), 0.0), 14.0);       // highlight along the top of the roll
      return half4(col * lit + shine, 1.0);
    }
    float2 src1 = p + n * (r * t1 - s);
    if (inside(src1)) {
      half3 c = front.eval(src1).rgb;
      float lit = 0.80 + 0.20 * sin(t1);
      return half4(c * lit, 1.0);
    }
  }

  half4 u = under.eval(p);                 // the next page, shadowed by the roll
  float shadow = 0.34 * exp(-max(s - r, 0.0) / (r * 0.9));
  return half4(u.rgb * (1.0 - shadow), 1.0);
}
`;
