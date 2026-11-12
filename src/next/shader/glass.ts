import type { MaterialDefinition, UniformValue } from '../materials';

/**
 * The built-in `glass`. At its defaults it looks like the library's `<LiquidGlass>`: a lens that leaves the
 * middle flat and pulls what lies under a band inside the outline outwards, a frost that softens the backdrop,
 * and a pale tint. It also has a domed edge of its own (`rim`, `bend`), a little dispersion (clear glass only),
 * a Fresnel reflection of a soft studio, a rim light, and a soft shade where the edge meets the surface.
 * Lengths are CSS pixels.
 */
export const GLASS_MATERIAL: MaterialDefinition = {
  id: 'glass',
  uniforms: {
    /** Width of the domed edge, measured inwards from the outline. */
    rim: 8,
    /** How far the steepest part of the edge displaces the backdrop. */
    bend: 0,
    /**
     * The lens: how far the glass displaces the backdrop at the outline's far ends (0: no lens), and how wide
     * the band inside the outline that it bends is, as a share of the shape's shorter half. The middle is flat.
     */
    lens: 80,
    lensDepth: 0.5,
    /** Colour separation at the edge, as a fraction of `bend`. Clear glass only (`frost: 0`). */
    dispersion: 0.006,
    /** Radius of the frost: how far the backdrop is blurred under the glass. 0 is clear glass. */
    frost: 6,
    /** Opacity of the glass, 0 to 1. */
    opacity: 1,
    /** The glass's own colour, and how much of it shows in the middle. */
    tint: [0.91, 0.955, 1],
    tintAmount: 0.34,
    /** The tint at the edge, as a share of the middle's. */
    edgeTint: 1.1,
    /** Strength of the reflection, of the light along the rim, and of the shade inside the edge. */
    reflection: 0.02,
    rimLight: 0.12,
    contact: 0,
  },
  shade: `vec4 slg_shade(vec2 p, vec3 field) {
  // Nothing to bend yet: stay invisible until the layer has its picture.
  if (slg_hasBackdrop() < 0.5) return vec4(0.0);
  float d = field.z;
  vec3 normal = normalize(vec3(-field.xy * slg_domeSlope(d, rim) * 1.2, 1.15));
  vec2 screen = slg_screen(p);
  vec2 offset = -normal.xy * bend;
  if (lens > 0.0) {
    // The lens magnifies from the middle of the shape this point is in, and only in a band inside its outline:
    // the middle is flat, and what lies under the band is pulled outwards, further the further from the middle.
    vec4 box = slg_boxes[0];
    float nearest = 1e5;
    for (int i = 0; i < SLG_CAPACITY; i++) {
      if (i >= slg_count) break;
      vec2 q = abs(p - slg_boxes[i].xy) - slg_boxes[i].zw;
      float m = max(q.x, q.y);
      if (m < nearest) { nearest = m; box = slg_boxes[i]; }
    }
    vec2 local = p - box.xy;
    float band = max(1.0, lensDepth * min(box.z, box.w));
    // (How far into the band, from each pair of sides, joined without a crease along the corners' diagonals.)
    vec2 side = clamp(1.0 + (abs(local) - box.zw) / band, 0.0, 1.0);
    float t = min(1.0 - (1.0 - side.x) * (1.0 - side.y), clamp(1.0 + d / band, 0.0, 1.0) + side.x * side.y);
    offset -= local / max(box.z, box.w) * (t * t * (3.0 - 2.0 * t)) * lens;
  }
  vec2 at = screen + offset;
#ifdef SLG_LEAN
  vec3 color = slg_backdrop(at);
#else
  vec3 color;
  if (frost > 0.25) {
    // Frosted: the point and twelve around it, on two rings turned off the pixel rows.
    color = slg_backdrop(at) * 0.16;
    for (int i = 0; i < 6; i++) {
      float turn = float(i) * 1.0471976 + 0.35;
      vec2 way = vec2(cos(turn), sin(turn));
      color += slg_backdrop(at + way * frost) * 0.06;
      color += slg_backdrop(at + vec2(-way.y, way.x) * frost * 0.5) * 0.08;
    }
  } else {
    color = vec3(
      slg_backdrop(screen + offset * (1.0 + dispersion)).r,
      slg_backdrop(at).g,
      slg_backdrop(screen + offset * (1.0 - dispersion)).b);
  }
#endif
  float edge = smoothstep(-rim - 2.0, -1.0, d);
  color = mix(color, tint, tintAmount * mix(1.0, edgeTint, edge));
  color *= 1.0 - contact * edge * edge;
  vec3 reflected = slg_studio(reflect(vec3(0.0, 0.0, -1.0), normal));
  float fresnel = slg_fresnel(normal.z);
  color = mix(color, reflected, fresnel * reflection) + reflected * fresnel * reflection * 0.25;
  color += vec3(0.96, 0.98, 1.0) * (1.0 - smoothstep(-1.0, 1.0, d)) * smoothstep(-7.0, -2.0, d) * rimLight;
  return vec4(color, opacity);
}`,
};

/** What both clear tunings share: a narrow domed edge that bends, no lens, no frost, a tint that thins at the edge. */
const CLEAR = { rim: 12, bend: 18, lens: 0, frost: 0, opacity: 0.94, edgeTint: 0.25 };

/** `glass` as clear dark glass, for dark surroundings (the material's defaults before 6.1). */
export const GLASS_DARK: Readonly<Record<string, UniformValue>> = {
  ...CLEAR,
  tint: [0.1, 0.11, 0.13],
  tintAmount: 0.34,
  reflection: 0.34,
  rimLight: 0.06,
  contact: 0,
};

/** `glass` as clear pale glass, for light surroundings: a pale tint, a brighter rim, a soft shade inside the edge. */
export const GLASS_LIGHT: Readonly<Record<string, UniformValue>> = {
  ...CLEAR,
  tint: [0.97, 0.98, 1],
  tintAmount: 0.3,
  reflection: 0.42,
  rimLight: 0.14,
  contact: 0.1,
};
