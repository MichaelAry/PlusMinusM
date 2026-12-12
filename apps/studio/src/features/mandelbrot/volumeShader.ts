export const viewportVertex = `
varying vec2 screenUV;
void main() {
  screenUV = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const volumeFragment = `
uniform vec3 eye;
uniform mat4 inverseView;
uniform mat4 inverseProjection;
uniform int family;
uniform int iterations;
uniform int raySteps;
uniform float exponent;
uniform float boxScale;
uniform int spongeDepth;
uniform int shimanskiDepth;
uniform float shimanskiTwist;
uniform vec4 julia;
uniform float slice;
uniform float pixelAngle;
uniform vec3 tintA;
uniform vec3 tintB;
varying vec2 screenUV;

// Returns a distance estimate and the smallest radius visited by the orbit.
vec2 mandelbox(vec3 point) {
  vec3 seed = point * 5.0;
  vec3 z = seed;
  float derivative = 1.0;
  float trap = 2.0;
  for (int i = 0; i < 32; ++i) {
    if (i == iterations) break;
    z = 2.0 * clamp(z, -1.0, 1.0) - z;
    float radiusSquared = dot(z, z);
    trap = min(trap, sqrt(radiusSquared));
    float fold = clamp(1.0 / max(radiusSquared, 0.25), 1.0, 4.0);
    z = z * (boxScale * fold) + seed;
    derivative = derivative * (abs(boxScale) * fold) + 1.0;
    if (dot(z,z) > 400.0) break;
  }
  return vec2(length(z) / (5.0 * derivative), trap);
}

vec2 menger(vec3 point) {
  vec3 edges = abs(point) - 1.0;
  float shape = length(max(edges, 0.0)) + min(max(edges.x, max(edges.y, edges.z)), 0.0);
  float scale = 1.0;
  float trap = 0.4;
  for (int i = 0; i < 10; ++i) {
    if (i == spongeDepth) break;
    vec3 repeatPoint = mod(point * scale, 2.0) - 1.0;
    vec3 arms = abs(1.0 - 3.0 * abs(repeatPoint));
    scale *= 3.0;
    float tunnel = (min(max(arms.x, arms.y), min(max(arms.y, arms.z), max(arms.z, arms.x))) - 1.0) / scale;
    shape = max(shape, tunnel);
    trap += tunnel * 0.6;
  }
  return vec2(shape, trap);
}

// A shell perforated by two curved channels in every dyadic octant.
vec2 shimanski(vec3 point) {
  float shape = length(point) - 1.0;
  if (shape > 0.02) return vec2(shape, 0.15);
  float unit = 1.0;
  float trap = 0.35;
  vec3 p = point;
  for (int i = 0; i < 10; ++i) {
    if (i == shimanskiDepth) break;
    float angle = shimanskiTwist * (0.65 + 0.5 * p.z);
    float c = cos(angle), s = sin(angle);
    vec3 q = vec3(c*p.x - s*p.y, s*p.x + c*p.y, p.z);
    // Opposed channels have unequal radii, giving the weave a handedness.
    float tunnelA = length(vec2(q.x + 0.19*q.z, q.y - 0.14)) - 0.23;
    float tunnelB = length(vec2(q.y + 0.14, q.z - 0.19*q.x)) - 0.17;
    float cut = -min(tunnelA, tunnelB);
    shape = max(shape, 0.5*unit*cut);
    trap = min(trap, abs(cut)) + 0.04;
    p = 2.0 * abs(p.zxy) - 1.0;
    unit *= 0.5;
  }
  return vec2(shape, trap);
}

vec2 field(vec3 point) {
  if (family == 4) return shimanski(point);
  if (family == 2) return mandelbox(point);
  if (family == 3) return menger(point);
  vec4 q = vec4(point, slice);
  float derivative = 1.0;
  float trap = 2.0;
  for (int i = 0; i <= 32; ++i) {
    float r = family == 0 ? length(q.xyz) : length(q);
    if (r > 4.0) return vec2(0.5 * log(r) * r / max(derivative, 1e-12), trap);
    trap = min(trap, r);
    if (i == iterations) break;
    if (family == 0) {
      float safeR = max(r, 1e-8);
      float theta = acos(clamp(q.z / safeR, -1.0, 1.0)) * exponent;
      float phi = (abs(q.x) + abs(q.y) > 0.0 ? atan(q.y, q.x) : 0.0) * exponent;
      float power = pow(safeR, exponent - 1.0);
      derivative = exponent * power * derivative + 1.0;
      q.xyz = point + (power * r) * vec3(sin(theta)*cos(phi), sin(theta)*sin(phi), cos(theta));
    } else {
      derivative *= 2.0 * r;
      q = vec4(q.x*q.x - dot(q.yzw, q.yzw), 2.0*q.x*q.yzw) + julia;
    }
  }
  return vec2(0.0, trap);
}

vec3 normalAt(vec3 p, float epsilon, vec3 fallback) {
  vec2 k = vec2(1.0, -1.0);
  vec3 gradient = k.xyy * field(p + epsilon*k.xyy).x +
    k.yyx * field(p + epsilon*k.yyx).x +
    k.yxy * field(p + epsilon*k.yxy).x +
    k.xxx * field(p + epsilon*k.xxx).x;
  return dot(gradient, gradient) > 1e-18 ? normalize(gradient) : fallback;
}

void main() {
  vec4 view = inverseProjection * vec4(screenUV*2.0 - 1.0, 1.0, 1.0);
  vec3 ray = normalize(mat3(inverseView) * view.xyz);
  vec3 color = mix(vec3(0.010,0.016,0.027), vec3(0.040,0.055,0.078), screenUV.y);
  float b = dot(eye, ray);
  float discriminant = b*b - dot(eye, eye) + (family == 2 ? 9.0 : 4.0);
  if (discriminant > 0.0) {
    float bound = sqrt(discriminant);
    float t = max(0.0, -b - bound);
    float end = -b + bound;
    for (int step = 0; step < 220; ++step) {
      if (step >= raySteps || t >= end) break;
      vec3 p = eye + ray*t;
      float epsilon = max(2e-6, pixelAngle*t*0.48);
      vec2 distanceInfo = field(p);
      if (distanceInfo.x <= epsilon) {
        vec3 n = normalAt(p, 2.0*epsilon, -ray);
        vec3 light = normalize(vec3(-0.45,0.75,0.65));
        float diffuse = max(dot(n, light), 0.0);
        float sky = 0.5 + 0.5*n.y;
        float specular = pow(max(dot(n, normalize(light - ray)), 0.0), 28.0);
        float rim = pow(1.0 - max(dot(n, -ray), 0.0), 3.0);
        float occlusion = clamp(1.0 - 0.011*float(step), 0.3, 1.0);
        vec3 base = mix(tintA, tintB, smoothstep(0.08, 0.85, distanceInfo.y));
        color = base*(0.18 + 0.30*sky + 0.78*diffuse)*occlusion
          + vec3(0.21,0.28,0.38)*rim*occlusion + 0.30*specular;
        break;
      }
      t += distanceInfo.x * 0.68;
    }
  }
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(color, 1.0);
}
`;

export const compositeFragment = `
varying vec2 screenUV;
uniform sampler2D preview;
uniform sampler2D tiles;
void main() {
  vec4 tile = texture2D(tiles, screenUV);
  gl_FragColor = vec4(mix(texture2D(preview, screenUV).rgb, tile.rgb, tile.a), 1.0);
}
`;
