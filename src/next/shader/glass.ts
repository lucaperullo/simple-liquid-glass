import type { MaterialDefinition, UniformValue } from '../materials';

/**
 * The built-in `glass`. At its defaults it draws what `<LiquidGlass>` draws at its defaults, from the same
 * model: the lens (a dome over the shape that fades towards its middle, with a lip just inside the outline),
 * the sheen and glow along the edge, the backdrop's colours deepened, a white veil and a line of light inside
 * the top edge. On top of that it can frost the backdrop (`frost`), and it keeps the clear glass of 6.0.0
 * (`GLASS_DARK`, `GLASS_LIGHT`): a domed edge that bends, a Fresnel reflection of a soft studio, a rim light.
 * Lengths are CSS pixels.
 */
export const GLASS_MATERIAL: MaterialDefinition = {
  id: 'glass',
  uniforms: {
    /**
     * The lens of `<LiquidGlass>`: the most it displaces the backdrop is half of `lens` (0: no lens); it reaches
     * `lensDepth` of the shape's shorter half in from the outline, over a dome `lensCurve` of that half high;
     * `lip` is the extra bend just inside the outline, in a band `lipWidth` of that half wide.
     */
    lens: 80,
    lensDepth: 0.2,
    lensCurve: 0.55,
    lip: 0.25,
    lipWidth: 0.08,
    /**
     * Light on the glass, as `<LiquidGlass>` has it: a sheen along the outline (`sheenWidth` wide, pooling
     * towards `sheenAngle`, in degrees) and a glow reaching in from it, both scaled by `specular`; and
     * `highlight`, a line of light just inside the top edge (a third as strong inside the bottom one).
     */
    specular: 1,
    sheen: 0.95,
    sheenWidth: 2,
    sheenFalloff: 1.5,
    sheenAngle: 50,
    glow: 0.15,
    glowReach: 1,
    glowFalloff: 1.5,
    highlight: 0.627,
    /** How vivid the backdrop is under the glass: 1 leaves its colours as they are. */
    saturation: 1.4,
    /** Radius of the frost: how far the backdrop is blurred under the glass. 0 is clear glass. */
    frost: 0,
    /** Opacity of the glass, 0 to 1. */
    opacity: 1,
    /** The glass's own colour, how much of it shows in the middle, and the edge's share of that. */
    tint: [1, 1, 1],
    tintAmount: 0.4,
    edgeTint: 1,
    /** The clear glass of 6.0.0: width of its domed edge and how far that displaces the backdrop. */
    rim: 12,
    bend: 0,
    /** Colour separation of that bend, as a fraction of it. */
    dispersion: 0,
    /** Strength of the reflection, of the light along the rim, and of the shade inside the edge. */
    reflection: 0,
    rimLight: 0,
    contact: 0,
  },
  shade: `// tanh(sqrt(pi) x): the error function, near enough.
float slg_glassErf(float x) {
  float e = exp(clamp(3.5449077 * x, -30.0, 30.0));
  return (e - 1.0) / (e + 1.0);
}
vec4 slg_shade(vec2 p, vec3 field) {
  // Nothing to bend yet: stay invisible until the layer has its picture.
  if (slg_hasBackdrop() < 0.5) return vec4(0.0);
  float d = field.z;
  vec3 normal = normalize(vec3(-field.xy * slg_domeSlope(d, rim) * 1.2, 1.15));
  vec2 screen = slg_screen(p);
  vec2 offset = -normal.xy * bend;
  float shine = 0.0;
  if (lens > 0.0 || specular > 0.0) {
    // The shape this point is in, and the point from its middle.
    vec2 local = p - slg_box.xy;
    vec2 size = slg_box.zw;
    float least = min(size.x, size.y);
    // The lens fades out towards the middle: an error-function ramp across a copy of the outline lensDepth in.
    float depth = max(0.001, min(lensDepth * least, least - 1.0));
    vec2 inner = max(size - depth, 0.0);
    float innerRadius = max(0.0, min(slg_boxRadius, min(inner.x, inner.y)));
    vec2 k = abs(local) - inner + innerRadius;
    float innerDistance = length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - innerRadius;
    float gate = 0.5 * (1.0 + slg_glassErf(innerDistance * 0.7071068 / depth));
    if (lens > 0.0) {
      // The slope of a spherical cap along each axis, scaled so that its mean is a half.
      float cap = max(0.01, min(lensCurve * least, least - 1.0));
      vec2 radius = (size * size + cap * cap) / (2.0 * cap);
      vec2 x = min(abs(local), radius * 0.999);
      vec2 mean = (radius - sqrt(radius * radius - size * size)) / size;
      vec2 slope = x / sqrt(radius * radius - x * x) * 0.5 / mean;
      vec2 bent = 0.5 * slope * gate;
      // The lip: more of the same bend in a band inside the outline, none at the outline itself.
      float s = clamp(1.0 + d / max(2.0, lipWidth * least), 0.0, 1.0);
      float steep = length(slope);
      if (steep > 0.0001) bent += slope * (0.5 * lip * 6.75 * s * s * (1.0 - s) * gate / steep);
      offset -= sign(local) * min(bent, 0.5) * lens;
    }
    // Sheen and glow, pooling where the outline faces the light.
    vec2 from = clamp(local / size, -1.0, 1.0);
    float turn = radians(sheenAngle);
    float facing = min(1.0, abs(from.x * cos(turn) + from.y * sin(turn)) * 0.7071068);
    float band = clamp(1.0 + d / max(0.001, sheenWidth), 0.0, 1.0);
    shine = sheen * pow(band, sheenFalloff) * (0.16 + 0.84 * pow(facing, 1.6));
    float t = 1.0 - min(1.0, -d / max(2.0, glowReach * least));
    shine += glow * pow(t * t * (3.0 - 2.0 * t), glowFalloff) * gate * (0.6 + 0.4 * facing);
    shine = min(shine, 1.0) * 0.4980392 * specular;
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
      float around = float(i) * 1.0471976 + 0.35;
      vec2 way = vec2(cos(around), sin(around));
      color += slg_backdrop(at + way * frost) * 0.06;
      color += slg_backdrop(at + vec2(-way.y, way.x) * frost * 0.5) * 0.08;
    }
  } else if (dispersion > 0.0) {
    color = vec3(
      slg_backdrop(screen + offset * (1.0 + dispersion)).r,
      slg_backdrop(at).g,
      slg_backdrop(screen + offset * (1.0 - dispersion)).b);
  } else {
    color = slg_backdrop(at);
  }
#endif
  color = clamp(mix(vec3(dot(color, vec3(0.213, 0.715, 0.072))), color, saturation), 0.0, 1.0);
  color = min(color + shine, 1.0);
  float edge = smoothstep(-rim - 2.0, -1.0, d);
  color = mix(color, tint, tintAmount * mix(1.0, edgeTint, edge));
  color *= 1.0 - contact * edge * edge;
  // A line of light inside the top edge, and a fainter one inside the bottom edge.
  color = mix(color, vec3(1.0), highlight * 0.5 * (1.0 - slg_glassErf((field.y - d) * 0.7071068)));
  color = mix(color, vec3(1.0), highlight * 0.303 * 0.5 * (1.0 - slg_glassErf((-field.y - d) * 0.7071068)));
  vec3 reflected = slg_studio(reflect(vec3(0.0, 0.0, -1.0), normal));
  float fresnel = slg_fresnel(normal.z);
  color = mix(color, reflected, fresnel * reflection) + reflected * fresnel * reflection * 0.25;
  color += vec3(0.96, 0.98, 1.0) * (1.0 - smoothstep(-1.0, 1.0, d)) * smoothstep(-7.0, -2.0, d) * rimLight;
  return vec4(color, opacity);
}`,
};

/** What both clear tunings share: a domed edge that bends, no lens, no light of the lens's, a tint that thins at the edge. */
const CLEAR = { lens: 0, specular: 0, highlight: 0, saturation: 1, rim: 12, bend: 18, dispersion: 0.006, opacity: 0.94, edgeTint: 0.25 };

/** `glass` as clear dark glass, for dark surroundings (the material's defaults in 6.0.0). */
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
