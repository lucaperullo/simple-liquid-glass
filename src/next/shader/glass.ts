import type { MaterialDefinition, UniformValue } from '../materials';

/**
 * The built-in `glass`: a wide domed edge that bends the backdrop like a lens, a frost that softens what lies
 * under it, and a pale tint, so it looks like the library's `<LiquidGlass>` at its defaults. It also has a
 * little dispersion (clear glass only), a Fresnel reflection of a soft studio, a rim light, and a soft shade
 * where the edge meets the surface. Lengths are CSS pixels.
 */
export const GLASS_MATERIAL: MaterialDefinition = {
  id: 'glass',
  uniforms: {
    /** Width of the curved edge, measured inwards from the outline. */
    rim: 38,
    /** How far the steepest part of the edge displaces the backdrop. */
    bend: 62,
    /** Colour separation at the edge, as a fraction of `bend`. Clear glass only (`frost: 0`). */
    dispersion: 0.006,
    /** Radius of the frost: how far the backdrop is blurred under the glass. 0 is clear glass. */
    frost: 11,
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

/** What both clear tunings share: a narrow edge, a small bend, no frost, a tint that thins at the edge. */
const CLEAR = { rim: 12, bend: 18, frost: 0, opacity: 0.94, edgeTint: 0.25 };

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
