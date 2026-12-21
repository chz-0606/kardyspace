import { useEffect, useRef, useState } from 'react';
import type { CoverConfig } from '@/types/api';
import type { ThemeSource } from '@/hooks/useTheme';

export interface OrbitalCoverStageProps {
  config: CoverConfig;
  dark: boolean;
  themeSource: ThemeSource;
  /** true = 从站内点击「退出」或「预览」触发，播放升空拉远回退动画；false = 新标签页首屏直出 */
  animateIn?: boolean;
  /** WebGL 首帧完成绘制（或降级模式就绪）时通知外层柔和退去过渡雾纱 */
  onReady?: () => void;
  onStartEnter: () => void;
  onFinishEnter: () => void;
}

type Vec3 = [number, number, number];

interface CameraState {
  ro: Vec3;
  fwd: Vec3;
  right: Vec3;
  up: Vec3;
  focal: number;
  sunDir: Vec3;
  flareDir: Vec3;
  term: number;
}

interface SkyNode {
  dir: Vec3;
  mag: number;
  rgb: [number, number, number];
  spike: boolean;
}

interface FieldStar {
  dir: Vec3;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
  rgb: [number, number, number];
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  depth: number;
  alpha: number;
}

interface ProjectedNode {
  x: number;
  y: number;
  vis: number;
  hoverBoost: number;
  mag: number;
  rgb: [number, number, number];
  spike: boolean;
  isSecondary: boolean;
}

function vSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vAdd(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vScale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function vDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function vCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vNorm(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

let cachedNoiseData: Uint8Array | null = null;

function getProceduralNoiseData(): Uint8Array {
  if (cachedNoiseData) return cachedNoiseData;
  const N = 256;
  const rand = mulberry32(20261221);
  const grid1 = new Float32Array(N * N);
  const grid2 = new Float32Array(N * N);
  const grid3 = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    grid1[i] = rand();
    grid2[i] = rand();
    grid3[i] = rand();
  }

  const sampleTile = (g: Float32Array, x: number, y: number, period: number) => {
    const fx = ((x % period) + period) % period;
    const fy = ((y % period) + period) % period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const step = N / period;
    const a = g[y0 * step * N + x0 * step];
    const b = g[y0 * step * N + x1 * step];
    const c = g[y1 * step * N + x0 * step];
    const d = g[y1 * step * N + x1 * step];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };

  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const r =
        sampleTile(grid1, u * 8, v * 8, 8) * 0.52 +
        sampleTile(grid1, u * 16, v * 16, 16) * 0.28 +
        sampleTile(grid1, u * 32, v * 32, 32) * 0.14 +
        sampleTile(grid1, u * 64, v * 64, 64) * 0.06;
      const g =
        sampleTile(grid2, u * 16, v * 16, 16) * 0.55 +
        sampleTile(grid2, u * 32, v * 32, 32) * 0.30 +
        sampleTile(grid2, u * 64, v * 64, 64) * 0.15;
      const bBase = sampleTile(grid3, u * 32, v * 32, 32);
      const bSpark = grid3[y * N + x];
      const b = Math.pow(bBase * 0.55 + bSpark * 0.45, 2.2);
      const a = sampleTile(grid2, u * 64, v * 64, 64);

      const idx = (y * N + x) * 4;
      data[idx] = Math.min(255, Math.floor(r * 255));
      data[idx + 1] = Math.min(255, Math.floor(g * 255));
      data[idx + 2] = Math.min(255, Math.floor(b * 255));
      data[idx + 3] = Math.min(255, Math.floor(a * 255));
    }
  }
  cachedNoiseData = data;
  return data;
}

function createProceduralNoiseTexture(gl: WebGLRenderingContext): WebGLTexture | null {
  const N = 256;
  const data = getProceduralNoiseData();
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

const VERT_SRC = `
  attribute vec2 a_pos;
  void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const FRAG_SRC = `
  precision highp float;

  uniform vec2 u_res;
  uniform float u_time;
  uniform vec3 u_ro;
  uniform vec3 u_fwd;
  uniform vec3 u_right;
  uniform vec3 u_up;
  uniform float u_focal;
  uniform vec3 u_sunDir;
  uniform vec3 u_flareDir;
  uniform float u_term;
  uniform float u_mist;
  uniform float u_dissolve;
  uniform float u_dark;
  uniform float u_showRing;
  uniform sampler2D u_noiseTex;

  const float R_PLANET = 1.000;
  const float R_CLOUD  = 1.018;
  const float R_ATMO   = 1.132;

  vec2 intersectSphere(vec3 ro, vec3 rd, float r) {
    float b = dot(ro, rd);
    float c = dot(ro, ro) - r * r;
    float h = b * b - c;
    if (h < 0.0) return vec2(-1.0);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
  }

  mat2 rot2(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
  }

  vec4 sampleSphereNoise(vec3 p, float scale) {
    vec3 n = abs(p);
    n = pow(n, vec3(4.0));
    n /= (n.x + n.y + n.z + 1e-5);
    vec4 cx = texture2D(u_noiseTex, p.yz * scale);
    vec4 cy = texture2D(u_noiseTex, p.xz * scale);
    vec4 cz = texture2D(u_noiseTex, p.xy * scale);
    return cx * n.x + cy * n.y + cz * n.z;
  }

  float sampleClouds(vec3 p, float t) {
    vec3 q = p;
    q.xz = rot2(t * 0.022) * q.xz;
    vec4 n1 = sampleSphereNoise(q, 0.88);
    vec3 warp = vec3(n1.g - 0.5, n1.r - 0.5, n1.a - 0.5) * 0.34;
    vec4 n2 = sampleSphereNoise(q + warp + vec3(0.0, t * 0.004, 0.0), 1.95);
    vec4 n3 = sampleSphereNoise(q * 2.4 - warp * 0.6, 2.6);
    float c = n1.r * 0.48 + n2.g * 0.38 + n3.a * 0.14;
    float latBand = 0.86 + 0.24 * cos(q.y * 5.6);
    return smoothstep(0.49, 0.75, c * latBand);
  }

  void sampleSurface(vec3 p, float t, out float landMask, out float detail, out float cityMask) {
    vec3 q = p;
    q.xz = rot2(t * 0.014) * q.xz;
    vec4 n1 = sampleSphereNoise(q, 0.72);
    vec4 n2 = sampleSphereNoise(q * 2.3 + vec3(1.7, 0.4, -0.9), 1.15);
    float h = n1.r * 0.70 + n2.g * 0.30;
    landMask = smoothstep(0.50, 0.56, h);
    detail = n2.g;

    float coastal = smoothstep(0.50, 0.55, h) * (1.0 - smoothstep(0.61, 0.69, h));
    vec4 cityMacro = sampleSphereNoise(q * 2.4 + vec3(0.4, 1.1, -0.6), 1.35);
    vec4 cityMicro = sampleSphereNoise(q * 5.8 + vec3(2.1, -0.7, 1.3), 2.4);
    float cluster = smoothstep(0.53, 0.79, cityMacro.r) * smoothstep(0.44, 0.80, cityMicro.b);
    cityMask = coastal * cluster;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  vec3 starGrid(vec2 uv, float scale, float thresh, float t) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    float r = hash21(id);
    if (r < thresh) return vec3(0.0);
    vec2 offs = vec2(hash21(id + 13.1) - 0.5, hash21(id + 47.9) - 0.5) * 0.68;
    float d = length(gv - offs);
    float sz = mix(0.014, 0.044, fract(r * 83.7));
    float core = smoothstep(sz, 0.0, d);
    float tw = 0.74 + 0.26 * sin(t * (1.1 + fract(r * 29.1) * 2.1) + r * 62.8);
    vec3 tint = mix(vec3(0.76, 0.89, 1.0), vec3(1.0, 0.92, 0.80), fract(r * 17.3));
    return tint * pow(core, 2.2) * tw;
  }

  float sampleRingProfile(vec3 hit, out float rZone) {
    float r = length(hit);
    if (r < 1.16 || r > 1.56) { rZone = 0.0; return 0.0; }
    float u = (r - 1.16) / (1.56 - 1.16);
    rZone = u;

    float fine1 = texture2D(u_noiseTex, vec2(u * 3.1 + 0.13, 0.27)).r;
    float fine2 = texture2D(u_noiseTex, vec2(u * 9.2 + 0.41, 0.63)).g;
    float fine3 = texture2D(u_noiseTex, vec2(u * 21.0 + 0.07, 0.81)).a;
    float ang = atan(hit.z, hit.x) * 0.1591549 + 0.5;
    float sparkle = texture2D(u_noiseTex, vec2(u * 6.0, ang * 2.0 + u_time * 0.0035)).b;
    float ringlets = 0.48 + 0.26 * fine1 + 0.18 * fine2 + 0.14 * fine3 + 0.16 * sparkle;

    float cRing = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.19, 0.28, u)) * 0.24;
    float bRing = smoothstep(0.18, 0.27, u) * (1.0 - smoothstep(0.595, 0.622, u)) * 0.86;
    float aRing = smoothstep(0.642, 0.672, u) * (1.0 - smoothstep(0.84, 1.00, u)) * 0.58;
    float encke = 1.0 - 0.48 * exp(-pow((u - 0.85) * 82.0, 2.0));
    float cassini = 1.0 - 0.72 * exp(-pow((u - 0.632) * 58.0, 2.0));
    float gapVeil = exp(-pow((u - 0.632) * 24.0, 2.0)) * 0.10;

    float profile = (cRing + bRing + aRing * encke + gapVeil) * cassini;
    return clamp(profile * ringlets, 0.0, 1.0);
  }

  vec3 applyRingOptical(
    vec3 bgCol, vec3 ro, vec3 rd, vec3 sunDir, vec3 flareDir,
    float minT, float maxT, bool isFront, bool onPlanet
  ) {
    if (u_showRing < 0.004) return bgCol;
    vec3 ringN = normalize(vec3(-0.30, 0.84, -0.45));
    float denom = dot(rd, ringN);
    if (abs(denom) < 0.0025) return bgCol;
    float t = -dot(ro, ringN) / denom;
    if (t <= minT || t >= maxT) return bgCol;

    vec3 hit = ro + rd * t;
    float rZone = 0.0;
    float dens = sampleRingProfile(hit, rZone) * u_showRing;
    if (dens < 0.004) return bgCol;

    vec3 ringLightDir = normalize(vec3(sunDir.x, sunDir.y + 0.16, max(sunDir.z + 0.42, 0.08)));
    float sunProj = dot(-hit, ringLightDir);
    float perpDist = length(hit + ringLightDir * max(sunProj, 0.0));
    float inSun = (sunProj > 0.0) ? smoothstep(R_PLANET * 0.92, R_PLANET * 1.06, perpDist) : 1.0;
    float penumbraGlow = (sunProj > 0.0)
      ? exp(-pow((perpDist - R_PLANET * 1.00) * 15.0, 2.0)) * 0.40
      : 0.0;

    float litSide = smoothstep(-0.32, 0.62, dot(normalize(hit), ringLightDir));
    float fwdScatter = pow(max(dot(rd, flareDir), 0.0), 2.8) * 0.68;
    float grazingSoft = smoothstep(0.015, 0.14, abs(denom));

    vec3 iceCool = mix(vec3(0.76, 0.93, 1.00), vec3(0.48, 0.78, 0.96), u_dark);
    vec3 iceWarm = mix(vec3(1.00, 0.97, 0.91), vec3(1.00, 0.89, 0.74), u_dark);
    vec3 penumbraTint = vec3(1.00, 0.68, 0.44);

    vec3 ringTint = mix(iceCool, iceWarm, clamp(litSide * (0.45 + 0.55 * u_term) + fwdScatter * 0.45, 0.0, 1.0));
    ringTint = mix(ringTint, vec3(0.92, 0.97, 1.00), smoothstep(0.64, 0.88, rZone) * 0.28);

    float earthShine = mix(0.24, 0.11, u_dark) * (1.0 - inSun * 0.65);
    float dayBright = mix(1.06, 0.84, u_dark);
    float scatterIntensity = earthShine + (0.42 + 0.78 * litSide + fwdScatter) * inSun * dayBright;

    float frontWeight = isFront ? mix(0.28, 0.42, litSide) : mix(0.38, 0.56, inSun);
    float optDens = dens * grazingSoft * frontWeight;

    float bgLuma = dot(bgCol, vec3(0.299, 0.587, 0.114));
    float daySkyRelief = (!onPlanet) ? (1.0 - smoothstep(0.14, 0.58, bgLuma) * (1.0 - u_dark * 0.65)) : mix(0.42, 0.78, u_dark);
    float absorb = optDens * (isFront ? 0.14 : 0.16) * daySkyRelief;

    vec3 scatterCol = ringTint * scatterIntensity + penumbraTint * penumbraGlow;
    float scatterGain = isFront ? mix(0.76, 0.86, u_dark) : mix(0.66, 0.82, u_dark);
    float glareDamp = 1.0 - smoothstep(0.76, 1.45, bgLuma) * (isFront ? 0.26 : 0.36);

    return bgCol * (1.0 - absorb) + scatterCol * optDens * scatterGain * max(0.32, glareDamp);
  }

  float ringShadowOnPlanet(vec3 hitPos, vec3 sunDir) {
    if (u_showRing < 0.004) return 1.0;
    vec3 ringN = normalize(vec3(-0.30, 0.84, -0.45));
    vec3 ringLightDir = normalize(vec3(sunDir.x, sunDir.y + 0.16, max(sunDir.z + 0.42, 0.08)));
    float denom = dot(ringLightDir, ringN);
    if (abs(denom) < 0.0025) return 1.0;
    float t = -dot(hitPos, ringN) / denom;
    if (t <= 0.0) return 1.0;
    vec3 rHit = hitPos + ringLightDir * t;
    float rZone = 0.0;
    float rDens = sampleRingProfile(rHit, rZone) * u_showRing;
    return 1.0 - smoothstep(0.08, 0.90, rDens) * 0.18;
  }

  void main() {
    vec2 sc = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
    vec3 rd = normalize(u_fwd * u_focal + u_right * sc.x + u_up * sc.y);
    vec3 sunDir = normalize(u_sunDir);
    vec3 flareDir = normalize(u_flareDir);

    vec2 hitPlanet = intersectSphere(u_ro, rd, R_PLANET);
    vec2 hitCloud  = intersectSphere(u_ro, rd, R_CLOUD);
    vec2 hitAtmo   = intersectSphere(u_ro, rd, R_ATMO);
    bool onPlanet  = hitPlanet.x > 0.0;

    float skyGradT = smoothstep(0.54, -0.34, sc.y);
    vec3 darkSky  = mix(vec3(0.014, 0.026, 0.050), vec3(0.032, 0.064, 0.108), skyGradT);
    vec3 dawnSkyTop = vec3(0.030, 0.074, 0.152);
    vec3 dawnSkyMid = vec3(0.098, 0.236, 0.352);
    vec3 dawnSkyLow = vec3(0.285, 0.505, 0.585);
    vec3 dawnSky = mix(dawnSkyTop, dawnSkyMid, smoothstep(0.55, 0.04, sc.y));
    dawnSky = mix(dawnSky, dawnSkyLow, smoothstep(0.06, -0.36, sc.y));
    float dawnGlowZone = smoothstep(-0.28, 0.80, sc.x) * smoothstep(0.42, -0.25, sc.y);
    dawnSky += vec3(0.29, 0.21, 0.14) * dawnGlowZone * (0.45 + 0.55 * u_term);

    vec3 col = mix(dawnSky, darkSky, u_dark);

    if (!onPlanet) {
      float lon = atan(rd.z, rd.x) * 0.3183099;
      float lat = asin(clamp(rd.y, -1.0, 1.0)) * 0.6366198;
      vec2 skyUV = vec2(lon, lat);

      float flareDot = max(dot(rd, flareDir), 0.0);
      float dawnExtinct = 1.0 - smoothstep(0.48, 0.96, flareDot) * (0.30 + 0.55 * u_term);
      float stratStarVis = mix(smoothstep(-0.18, 0.36, sc.y) * 0.88 + 0.12, 1.0, u_dark);
      vec3 stars = vec3(0.0);
      stars += starGrid(skyUV, 26.0, 0.910, u_time) * 1.48;
      stars += starGrid(skyUV + vec2(2.7, 1.3), 54.0, 0.892, u_time) * 0.82;
      stars += starGrid(skyUV + vec2(6.1, 4.4), 96.0, 0.908, u_time) * 0.44;
      col += stars * clamp(dawnExtinct, 0.12, 1.0) * stratStarVis;

      float mw = exp(-abs(lat - lon * 0.42 - 0.18) * 6.5);
      float mwNoise = texture2D(u_noiseTex, skyUV * 2.2).r;
      col += vec3(0.04, 0.085, 0.135) * mw * mwNoise * mix(0.42, 0.65, u_dark);
    }

    float planetMidT = max(0.0, -dot(u_ro, rd));
    if (!onPlanet) {
      col = applyRingOptical(col, u_ro, rd, sunDir, flareDir, planetMidT, 100.0, false, false);
    }

    if (onPlanet) {
      vec3 pHit = u_ro + rd * hitPlanet.x;
      vec3 N = normalize(pHit);
      float NdotL = dot(N, sunDir);
      float dayDiffuse = smoothstep(-0.08, 0.42, NdotL);
      float twilightBand = exp(-pow((NdotL + 0.02) * 6.8, 2.0));
      float nightMask = smoothstep(0.05, -0.22, NdotL);
      float fresnel = pow(1.0 - max(dot(N, -rd), 0.0), 3.3);

      float landMask, surfDetail, cityMask;
      sampleSurface(N, u_time, landMask, surfDetail, cityMask);

      vec3 cloudShadowPt = normalize(pHit + sunDir * 0.042);
      float cloudShadowVal = sampleClouds(cloudShadowPt, u_time);
      float rShadow = ringShadowOnPlanet(pHit, sunDir);
      float groundShadow = (1.0 - cloudShadowVal * 0.72) * rShadow;

      vec3 oceanDay = mix(vec3(0.115, 0.510, 0.660), vec3(0.075, 0.410, 0.545), u_dark);
      vec3 oceanNight = mix(vec3(0.036, 0.132, 0.225), vec3(0.022, 0.092, 0.168), u_dark);
      vec3 oceanCol = mix(oceanNight, oceanDay, dayDiffuse);
      vec3 landCol  = mix(vec3(0.052, 0.115, 0.148), vec3(0.245, 0.395, 0.375), dayDiffuse) * (0.84 + 0.32 * surfDetail);
      vec3 groundCol = mix(oceanCol, landCol, landMask) * (mix(0.16, 0.10, u_dark) + 1.15 * dayDiffuse * groundShadow);

      vec3 halfV = normalize(sunDir - rd);
      float spec = pow(max(dot(N, halfV), 0.0), 26.0) * (1.0 - landMask) * dayDiffuse * groundShadow;
      float grazeSpec = pow(max(dot(N, halfV), 0.0), 10.0) * (1.0 - landMask) * twilightBand * groundShadow;
      groundCol += vec3(1.0, 0.93, 0.80) * spec * 1.18 + vec3(1.0, 0.68, 0.40) * grazeSpec * 0.42;

      groundCol += vec3(0.86, 0.46, 0.24) * twilightBand * (0.09 + 0.26 * landMask) * (0.35 + 0.45 * u_term) * groundShadow;

      float twinkle = 0.84 + 0.16 * sin(u_time * 1.9 + pHit.x * 38.0 + pHit.z * 26.0);
      vec3 cityGlow = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.90, 0.66), surfDetail);
      groundCol += cityGlow * cityMask * nightMask * (1.0 - cloudShadowVal * 0.78) * twinkle * mix(1.42, 1.62, u_dark);

      vec3 surfFinal = groundCol;
      if (hitCloud.x > 0.0) {
        vec3 cHit = u_ro + rd * hitCloud.x;
        vec3 cN = normalize(cHit);
        float cDens = sampleClouds(cN, u_time);
        float cTowardSun = sampleClouds(normalize(cN + sunDir * 0.036), u_time);
        float cloudRelief = clamp((cDens - cTowardSun) * 4.5 + 0.56, 0.10, 1.55);

        float cNdotL = dot(cN, sunDir);
        float cDay = smoothstep(-0.06, 0.36, cNdotL);
        float cTwil = exp(-pow((cNdotL + 0.005) * 7.8, 2.0));

        vec3 cloudNight = mix(vec3(0.044, 0.098, 0.162), vec3(0.025, 0.058, 0.098), u_dark);
        vec3 cloudDay   = mix(vec3(0.87, 0.96, 1.0), vec3(1.0, 0.99, 0.96), cDay);
        vec3 cloudTwil  = vec3(1.0, 0.67, 0.42);

        vec3 cloudCol = mix(cloudNight, cloudDay, cDay * cloudRelief * rShadow);
        cloudCol += cloudTwil * cTwil * (0.45 + 0.78 * cloudRelief) * rShadow;
        surfFinal = mix(surfFinal, cloudCol, clamp(cDens * 0.88, 0.0, 0.92));
      }

      vec3 rimAtmo = mix(vec3(0.32, 0.82, 0.98), vec3(1.0, 0.74, 0.48), twilightBand * 0.78 + dayDiffuse * 0.18);
      surfFinal += rimAtmo * fresnel * (mix(0.42, 0.28, u_dark) + 1.25 * max(dayDiffuse, twilightBand * 0.92));
      col = surfFinal;
    }

    if (hitAtmo.y > 0.0) {
      float t0 = max(0.0, hitAtmo.x);
      float t1 = onPlanet ? hitPlanet.x : hitAtmo.y;
      float pathLen = max(0.0, t1 - t0);

      float tClosest = clamp(-dot(u_ro, rd), t0, t1);
      vec3 closestPt = u_ro + rd * tClosest;
      float altitude = max(0.0, length(closestPt) - R_PLANET) / (R_ATMO - R_PLANET);

      vec3 limbN = normalize(closestPt);
      float limbSun = dot(limbN, sunDir);
      float sunSide = smoothstep(-0.28, 0.55, limbSun);
      float sunEdge = smoothstep(0.05, 0.78, limbSun);

      float opticalDepth = pathLen * exp(-altitude * mix(3.7, 4.2, u_dark));
      float razorRim = exp(-altitude * 15.0) * (0.38 + 1.42 * sunSide);

      vec3 cExosphere = vec3(0.18, 0.54, 0.88);
      vec3 cCyan      = vec3(0.38, 0.84, 0.98);
      vec3 cMint      = vec3(0.40, 0.90, 0.82);
      vec3 cPeach     = vec3(1.00, 0.74, 0.48);
      vec3 cSunCore   = vec3(1.00, 0.98, 0.91);

      vec3 atmoTint = mix(cExosphere, cCyan, smoothstep(0.66, 0.14, altitude));
      atmoTint = mix(atmoTint, cMint, smoothstep(0.46, 0.05, altitude) * (0.48 + 0.52 * sunSide));
      atmoTint = mix(atmoTint, cPeach, sunEdge * smoothstep(0.62, 0.02, altitude) * (0.45 + 0.55 * u_term));

      float atmoGain = onPlanet ? 0.52 : mix(1.32, 1.14, u_dark);
      col += atmoTint * opticalDepth * (0.48 + 1.40 * sunSide) * atmoGain;
      if (!onPlanet) {
        col += mix(cCyan, cSunCore, sunEdge * 0.74) * razorRim * 0.88;
      }
    }

    float frontMaxT = onPlanet ? hitPlanet.x : planetMidT;
    col = applyRingOptical(col, u_ro, rd, sunDir, flareDir, 0.0, frontMaxT, true, onPlanet);

    float sunCos = dot(rd, flareDir);
    float sunAng = acos(clamp(sunCos, -1.0, 1.0));
    float sunVis = smoothstep(0.10, 0.46, u_term);
    float occFactor = onPlanet ? 0.14 : 1.0;

    float diamondCore = exp(-sunAng * 58.0) * 2.40 * occFactor * sunVis;
    float solarHalo   = exp(-sunAng * 8.8)  * mix(0.90, 0.74, u_dark) * (onPlanet ? 0.40 : 1.0) * sunVis;
    float irisRing    = exp(-pow((sunAng - 0.048) * 38.0, 2.0)) * 0.12 * occFactor * sunVis;
    vec3 sunRel = rd - flareDir * sunCos;
    float horiz = abs(dot(sunRel, u_up));
    float wide  = abs(dot(sunRel, u_right));
    float anamorphic = exp(-horiz * 88.0) * exp(-wide * 4.4) * 0.44 * occFactor * sunVis;

    col += vec3(1.0, 0.98, 0.92) * diamondCore;
    col += mix(vec3(1.0, 0.76, 0.50), vec3(0.55, 0.88, 0.99), 0.28) * solarHalo;
    col += vec3(0.76, 0.92, 1.00) * irisRing;
    col += mix(vec3(1.0, 0.80, 0.58), vec3(0.72, 0.93, 1.0), 0.36) * anamorphic;

    if (u_mist > 0.001) {
      vec3 lightMist = mix(vec3(0.56, 0.82, 0.90), vec3(0.98, 0.87, 0.77), smoothstep(-0.5, 0.65, sc.x));
      vec3 darkMist  = vec3(0.055, 0.082, 0.112);
      col = mix(col, mix(lightMist, darkMist, u_dark), u_mist * 0.62);
    }

    if (u_dissolve > 0.001) {
      vec3 lightHome = mix(vec3(0.925, 0.962, 0.984), vec3(0.984, 0.958, 0.932), smoothstep(-0.55, 0.55, sc.x));
      vec3 darkHome  = vec3(0.047, 0.067, 0.086);
      col = mix(col, mix(lightHome, darkHome, u_dark), u_dissolve);
    }

    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(0.94));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SKY_NODES: SkyNode[] = [
  { dir: vNorm([-0.24, 0.42, -0.88]), mag: 1.00, rgb: [212, 234, 255], spike: true },
  { dir: vNorm([-0.10, 0.47, -0.88]), mag: 0.58, rgb: [244, 248, 255], spike: false },
  { dir: vNorm([0.01, 0.39, -0.92]), mag: 0.96, rgb: [255, 224, 184], spike: true },
  { dir: vNorm([0.14, 0.44, -0.89]), mag: 0.56, rgb: [224, 240, 255], spike: false },
  { dir: vNorm([0.06, 0.31, -0.95]), mag: 0.72, rgb: [255, 245, 230], spike: false },
  { dir: vNorm([0.22, 0.36, -0.91]), mag: 0.86, rgb: [208, 234, 255], spike: true },
  { dir: vNorm([-0.13, 0.34, -0.93]), mag: 0.50, rgb: [236, 246, 255], spike: false },
  { dir: vNorm([0.25, 0.47, -0.84]), mag: 0.52, rgb: [255, 236, 210], spike: false },
  { dir: vNorm([0.33, 0.40, -0.86]), mag: 0.60, rgb: [218, 238, 255], spike: false },
  { dir: vNorm([-0.44, 0.43, -0.79]), mag: 0.62, rgb: [226, 242, 255], spike: false },
  { dir: vNorm([-0.34, 0.47, -0.82]), mag: 0.50, rgb: [255, 238, 214], spike: false },
  { dir: vNorm([-0.51, 0.36, -0.78]), mag: 0.44, rgb: [232, 244, 255], spike: false },
];

const CORE_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 4],
  [9, 10],
  [9, 11],
];

const MORPH_VARIANTS: [number, number][][] = [
  [
    [2, 3],
    [3, 5],
    [4, 6],
  ],
  [
    [2, 3],
    [3, 7],
    [5, 8],
  ],
  [
    [1, 6],
    [2, 5],
    [5, 8],
  ],
  [
    [0, 6],
    [2, 3],
    [4, 5],
  ],
];

const FIELD_PALETTE: [number, number, number][] = [
  [212, 232, 255],
  [255, 242, 222],
  [234, 244, 255],
  [255, 226, 194],
];

const FIELD_STARS: FieldStar[] = (() => {
  const rand = mulberry32(421221);
  return Array.from({ length: 68 }, () => ({
    dir: vNorm([(rand() - 0.52) * 1.15, 0.18 + rand() * 0.34, -0.84 - rand() * 0.16]),
    r: 0.42 + Math.pow(rand(), 2.1) * 0.72,
    alpha: 0.18 + Math.pow(rand(), 1.5) * 0.52,
    phase: rand() * Math.PI * 2,
    speed: 0.9 + rand() * 2.1,
    rgb: FIELD_PALETTE[Math.floor(rand() * FIELD_PALETTE.length)],
  }));
})();

function project3DToScreen(worldDir: Vec3, cam: CameraState, cw: number, ch: number) {
  const z = vDot(worldDir, cam.fwd);
  if (z <= 0.08) return null;
  const sx = (vDot(worldDir, cam.right) / z) * cam.focal;
  const sy = (vDot(worldDir, cam.up) / z) * cam.focal;
  const scale = Math.min(cw, ch);
  return { x: cw * 0.5 + sx * scale, y: ch * 0.5 - sy * scale };
}

function isOccludedByPlanet(worldDir: Vec3, ro: Vec3): boolean {
  const b = vDot(ro, worldDir);
  const c = vDot(ro, ro) - 1.038 * 1.038;
  const h = b * b - c;
  if (h < 0) return false;
  return -b - Math.sqrt(h) > 0;
}

function formatClockHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

/**
 * 生产级真 3D 开屏封面：「越过晨昏线 · 高空破晓 × 深空星夜」
 * - 浅色模式：平流层高空破晓 + 三段式薄荷杏桃晨雾降落，消除与浅色首页明度割裂
 * - 深色模式：深空星夜 + 海岸城市星火 + 暗对暗无缝滑入暗房主页
 * - 卸载时彻底释放 WebGL 上下文与 rAF，退场后零常驻 GPU/CPU 占用
 */
export function OrbitalCoverStage({
  config,
  dark,
  themeSource,
  animateIn = false,
  onReady,
  onStartEnter,
  onFinishEnter,
}: OrbitalCoverStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const starCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterDotRef = useRef<HTMLDivElement | null>(null);

  const [fallbackMode, setFallbackMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const [textVisible, setTextVisible] = useState(!animateIn);
  const [exitingText, setExitingText] = useState(false);
  const [mistVisible, setMistVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [clockText, setClockText] = useState<string>(() => formatClockHHMM());

  const configRef = useRef(config);
  configRef.current = config;
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onStartEnterRef = useRef(onStartEnter);
  onStartEnterRef.current = onStartEnter;
  const onFinishEnterRef = useRef(onFinishEnter);
  onFinishEnterRef.current = onFinishEnter;

  const returningRef = useRef(animateIn);
  const returnStartRef = useRef(0);
  const returnClockStartedRef = useRef(false);
  const enteringRef = useRef(false);
  const enterStartRef = useRef(0);
  const enterFromFlyRef = useRef(0);
  const currentFlyRef = useRef(animateIn ? 1.0 : 0.0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatClockHHMM()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // 降级/减少动态模式直接通知就绪并展示文字
  useEffect(() => {
    if (!fallbackMode) return;
    onReadyRef.current?.();
    setTextVisible(true);
  }, [fallbackMode]);

  // 挂载时将键盘焦点收拢至封面，卸载时清理定时器（滚动锁定由 CoverProvider 统一零位移托管）
  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const triggerEnter = () => {
    if (enteringRef.current) return;
    // 刚触发退出回退前 260ms 防误触连点，之后随时可丝滑中断返回主页
    if (returningRef.current && (!returnClockStartedRef.current || performance.now() - returnStartRef.current < 260)) {
      return;
    }

    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    returningRef.current = false;
    enteringRef.current = true;
    enterStartRef.current = performance.now();
    enterFromFlyRef.current = currentFlyRef.current;
    setExitingText(true);
    setTextVisible(false);

    if (fallbackMode) {
      onStartEnterRef.current();
      setFadingOut(true);
      timersRef.current.push(
        window.setTimeout(() => {
          onFinishEnterRef.current();
        }, 380),
      );
      return;
    }

    timersRef.current.push(
      window.setTimeout(() => {
        setMistVisible(true);
      }, 400),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        onStartEnterRef.current();
        setFadingOut(true);
      }, 720),
    );
    timersRef.current.push(
      window.setTimeout(() => {
        onFinishEnterRef.current();
      }, 1360),
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        triggerEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fallbackMode]);

  useEffect(() => {
    if (fallbackMode) return;
    const glCanvas = glCanvasRef.current;
    const starCanvas = starCanvasRef.current;
    if (!glCanvas || !starCanvas) return;
    const starCtx = starCanvas.getContext('2d');
    if (!starCtx) {
      setFallbackMode(true);
      return;
    }

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = glCanvas.getContext('webgl', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      gl = null;
    }
    if (!gl || gl.isContextLost()) {
      setFallbackMode(true);
      return;
    }

    let disposed = false;

    const compile = (type: number, src: string) => {
      if (!gl) return null;
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    const program = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !program) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      setFallbackMode(true);
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      setFallbackMode(true);
      return;
    }

    const quadBuf = gl.createBuffer();
    const noiseTex = createProceduralNoiseTexture(gl);
    if (!quadBuf || !noiseTex) {
      if (noiseTex) gl.deleteTexture(noiseTex);
      if (quadBuf) gl.deleteBuffer(quadBuf);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      setFallbackMode(true);
      return;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.useProgram(program);
    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, noiseTex);

    const u = {
      res: gl.getUniformLocation(program, 'u_res'),
      time: gl.getUniformLocation(program, 'u_time'),
      ro: gl.getUniformLocation(program, 'u_ro'),
      fwd: gl.getUniformLocation(program, 'u_fwd'),
      right: gl.getUniformLocation(program, 'u_right'),
      up: gl.getUniformLocation(program, 'u_up'),
      focal: gl.getUniformLocation(program, 'u_focal'),
      sunDir: gl.getUniformLocation(program, 'u_sunDir'),
      flareDir: gl.getUniformLocation(program, 'u_flareDir'),
      term: gl.getUniformLocation(program, 'u_term'),
      mist: gl.getUniformLocation(program, 'u_mist'),
      dissolve: gl.getUniformLocation(program, 'u_dissolve'),
      dark: gl.getUniformLocation(program, 'u_dark'),
      showRing: gl.getUniformLocation(program, 'u_showRing'),
      noiseTex: gl.getUniformLocation(program, 'u_noiseTex'),
    };
    gl.uniform1i(u.noiseTex, 0);

    const dustRand = mulberry32(990817);
    const dustMotes: DustMote[] = Array.from({ length: 20 }, () => ({
      x: dustRand(),
      y: dustRand() * 0.76,
      vx: (dustRand() - 0.5) * 0.007,
      vy: (dustRand() - 0.5) * 0.004,
      r: 0.65 + dustRand() * 1.2,
      depth: 0.5 + dustRand() * 1.1,
      alpha: 0.06 + dustRand() * 0.14,
    }));

    const anim = {
      cw: window.innerWidth,
      ch: window.innerHeight,
      mouseX: window.innerWidth * 0.58,
      mouseY: window.innerHeight * 0.44,
      normX: 0.58,
      normY: 0.44,
      smoothX: 0.58,
      smoothY: 0.44,
      smoothTerm: darkRef.current ? 0.34 : 0.68,
      smoothDark: darkRef.current ? 1.0 : 0.0,
      smoothRing: configRef.current.show_ring ? 1.0 : 0.0,
      flyProgress: returningRef.current ? 1.0 : 0,
      mistProgress: returningRef.current ? 1.0 : 0,
      dissolveProgress: returningRef.current ? 1.0 : 0,
    };

    const resize = () => {
      anim.cw = window.innerWidth;
      anim.ch = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const glScale = anim.cw < 768 ? Math.min(dpr, 1.25) : Math.min(dpr, 1.65);

      glCanvas.width = Math.max(1, Math.round(anim.cw * glScale));
      glCanvas.height = Math.max(1, Math.round(anim.ch * glScale));
      gl?.viewport(0, 0, glCanvas.width, glCanvas.height);

      starCanvas.width = Math.max(1, Math.round(anim.cw * dpr));
      starCanvas.height = Math.max(1, Math.round(anim.ch * dpr));
      starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      anim.mouseX = e.clientX;
      anim.mouseY = e.clientY;
      anim.normX = Math.max(0, Math.min(1, e.clientX / Math.max(1, anim.cw)));
      anim.normY = Math.max(0, Math.min(1, e.clientY / Math.max(1, anim.ch)));
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setFallbackMode(true);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    glCanvas.addEventListener('webglcontextlost', onContextLost);
    resize();

    const drawOpticalFilament = (
      pa: ProjectedNode,
      pb: ProjectedNode,
      progress: number,
      alphaA: number,
      alphaB: number,
      hover: number,
      isRetracting: boolean,
    ) => {
      if (progress <= 0.01) return;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) return;

      const ux = dx / dist;
      const uy = dy / dist;
      const pad = Math.min(8, dist * 0.16);
      const x0 = pa.x + ux * pad;
      const y0 = pa.y + uy * pad;
      const x1 = pb.x - ux * pad;
      const y1 = pb.y - uy * pad;

      const sx = isRetracting ? x0 + (x1 - x0) * (1 - progress) : x0;
      const sy = isRetracting ? y0 + (y1 - y0) * (1 - progress) : y0;
      const ex = isRetracting ? x1 : x0 + (x1 - x0) * progress;
      const ey = isRetracting ? y1 : y0 + (y1 - y0) * progress;

      const grad = starCtx.createLinearGradient(sx, sy, ex, ey);
      const rgb = darkRef.current ? '176, 230, 244' : '236, 248, 255';
      const midA = ((alphaA + alphaB) * 0.5) * 0.78;
      grad.addColorStop(0.0, `rgba(${rgb}, 0)`);
      grad.addColorStop(0.16, `rgba(${rgb}, ${alphaA.toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(${rgb}, ${midA.toFixed(3)})`);
      grad.addColorStop(0.84, `rgba(${rgb}, ${alphaB.toFixed(3)})`);
      grad.addColorStop(1.0, `rgba(${rgb}, 0)`);

      starCtx.strokeStyle = grad;
      starCtx.lineWidth = hover > 0.25 ? 0.95 : 0.72;
      starCtx.beginPath();
      starCtx.moveTo(sx, sy);
      starCtx.lineTo(ex, ey);
      starCtx.stroke();

      if (progress > 0.06 && progress < 0.94) {
        const tipX = isRetracting ? sx : ex;
        const tipY = isRetracting ? sy : ey;
        starCtx.fillStyle = `rgba(248, 252, 255, ${Math.min(0.95, Math.max(alphaA, alphaB) * 1.55).toFixed(3)})`;
        starCtx.beginPath();
        starCtx.arc(tipX, tipY, 1.15, 0, Math.PI * 2);
        starCtx.fill();
      }
    };

    const boot = performance.now();
    let lastNow = boot;
    let rafId = 0;
    // 局部变量保证 StrictMode 双挂载互不污染，确保首帧就绪回调与排印浮现 100% 触发
    let effectReadySignaled = false;
    let effectReturnStarted = false;
    let effectTextShown = !animateIn;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      const timeSec = Math.max(0, (now - boot) * 0.001);
      const smoothAlpha = 1 - Math.exp(-8.5 * dt);
      anim.smoothX += (anim.normX - anim.smoothX) * smoothAlpha;
      anim.smoothY += (anim.normY - anim.smoothY) * smoothAlpha;

      const targetDark = darkRef.current ? 1.0 : 0.0;
      anim.smoothDark += (targetDark - anim.smoothDark) * (1 - Math.exp(-5.0 * dt));

      const targetRing = configRef.current.show_ring ? 1.0 : 0.0;
      anim.smoothRing += (targetRing - anim.smoothRing) * (1 - Math.exp(-6.0 * dt));

      const baseTerm = darkRef.current ? 0.34 : 0.68;
      const targetTerm = Math.max(0.08, Math.min(0.95, baseTerm + (anim.smoothX - 0.5) * 0.72));
      anim.smoothTerm += (targetTerm - anim.smoothTerm) * (1 - Math.exp(-7.8 * dt));
      if (meterDotRef.current) {
        meterDotRef.current.style.left = `${(anim.smoothTerm * 100).toFixed(1)}%`;
      }

      if (enteringRef.current) {
        const elapsed = Math.max(0, now - enterStartRef.current);
        const p = easeInOutCubic(Math.min(1, elapsed / 1120));
        anim.flyProgress = enterFromFlyRef.current + (1 - enterFromFlyRef.current) * p;
        const rawMist = Math.max(0, Math.min(1, (elapsed - 320) / 520));
        anim.mistProgress = rawMist * rawMist * (3 - 2 * rawMist);
        const rawDis = Math.max(0, Math.min(1, (elapsed - 620) / 540));
        anim.dissolveProgress = rawDis * rawDis * (3 - 2 * rawDis);
      } else if (returningRef.current) {
        // 关键：在 WebGL 首帧真正开始渲染时才起表，按动画真实进度帧同步浮现排印，彻底避免 StrictMode 吞定时器
        if (!effectReturnStarted) {
          effectReturnStarted = true;
          returnClockStartedRef.current = true;
          returnStartRef.current = now;
        }
        const elapsed = Math.max(0, now - returnStartRef.current);
        const rawRet = Math.min(1, elapsed / 960);
        const pullOut = 1 - Math.pow(1 - rawRet, 3);
        anim.flyProgress = 1 - pullOut;
        const rawDis = Math.max(0, 1 - Math.min(1, elapsed / 320));
        anim.dissolveProgress = rawDis * rawDis * (3 - 2 * rawDis);
        const rawMist = Math.max(0, 1 - Math.min(1, Math.max(0, elapsed - 100) / 580));
        anim.mistProgress = rawMist * rawMist * (3 - 2 * rawMist);
        if (!effectTextShown && rawRet >= 0.42) {
          effectTextShown = true;
          setTextVisible(true);
        }
        if (rawRet >= 1) {
          returningRef.current = false;
          anim.flyProgress = 0;
          anim.mistProgress = 0;
          anim.dissolveProgress = 0;
          if (!effectTextShown) {
            effectTextShown = true;
            setTextVisible(true);
          }
        }
      }
      currentFlyRef.current = anim.flyProgress;

      const aspect = anim.cw / Math.max(1, anim.ch);
      const isPortrait = aspect < 0.85;
      const mx = anim.smoothX - 0.5;
      const my = anim.smoothY - 0.5;
      const fp = anim.flyProgress;
      const darkDir = darkRef.current ? -1 : 1;

      const ro: Vec3 = [
        -0.24 - mx * 0.14 + fp * 0.5 * darkDir,
        (isPortrait ? 0.62 : 0.56) - my * 0.08 - fp * (darkRef.current ? 0.06 : 0.25),
        (isPortrait ? 2.55 : 2.24) - fp * 0.76,
      ];
      const target: Vec3 = [
        -0.28 + fp * 0.36 * darkDir,
        (isPortrait ? 1.12 : 1.04) - my * 0.05 - fp * (darkRef.current ? 0.14 : 0.06),
        0.0,
      ];
      const fwd = vNorm(vSub(target, ro));
      const roll = (isPortrait ? -0.1 : -0.22) - mx * 0.03;
      const worldUp: Vec3 = [Math.sin(roll), Math.cos(roll), 0];
      const right = vNorm(vCross(fwd, worldUp));
      const up = vCross(right, fwd);
      const focal = isPortrait ? 1.05 : 1.18;

      const term = Math.max(0.05, Math.min(0.98, anim.smoothTerm + fp * 0.34 * darkDir));
      const az = -1.8 + term * 1.62;
      const elev = 0.08 + term * 0.44;
      const sunDir = vNorm([Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)]);

      const halfSpanX = (0.5 * anim.cw) / Math.min(anim.cw, anim.ch);
      const flareNormX = isPortrait ? 0.64 + term * 0.16 : 0.72 + term * 0.13;
      const flareScreenX = (flareNormX - 0.5) * 2.0 * halfSpanX;
      const flareScreenY = -0.14 + term * 0.24;
      const flareDir = vNorm(vAdd(vAdd(vScale(fwd, focal), vScale(right, flareScreenX)), vScale(up, flareScreenY)));

      const cam: CameraState = { ro, fwd, right, up, focal, sunDir, flareDir, term };

      if (gl) {
        gl.useProgram(program);
        gl.uniform2f(u.res, glCanvas.width, glCanvas.height);
        gl.uniform1f(u.time, timeSec);
        gl.uniform3f(u.ro, ro[0], ro[1], ro[2]);
        gl.uniform3f(u.fwd, fwd[0], fwd[1], fwd[2]);
        gl.uniform3f(u.right, right[0], right[1], right[2]);
        gl.uniform3f(u.up, up[0], up[1], up[2]);
        gl.uniform1f(u.focal, focal);
        gl.uniform3f(u.sunDir, sunDir[0], sunDir[1], sunDir[2]);
        gl.uniform3f(u.flareDir, flareDir[0], flareDir[1], flareDir[2]);
        gl.uniform1f(u.term, term);
        gl.uniform1f(u.mist, anim.mistProgress);
        gl.uniform1f(u.dissolve, anim.dissolveProgress);
        gl.uniform1f(u.dark, anim.smoothDark);
        gl.uniform1f(u.showRing, anim.smoothRing);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        if (!effectReadySignaled) {
          effectReadySignaled = true;
          onReadyRef.current?.();
        }
      }

      // 2D 写实天文星图与伴生五六等微星叠加层
      starCtx.clearRect(0, 0, anim.cw, anim.ch);
      const enterFade = Math.max(0, 1 - anim.flyProgress * 1.45);
      if (enterFade <= 0.01) return;

      for (const fsStar of FIELD_STARS) {
        if (isOccludedByPlanet(fsStar.dir, cam.ro)) continue;
        const pt = project3DToScreen(fsStar.dir, cam, anim.cw, anim.ch);
        if (!pt || pt.x < 8 || pt.x > anim.cw - 8 || pt.y < 12 || pt.y > anim.ch - 12) continue;
        const sunAlign = Math.max(0, vDot(fsStar.dir, cam.flareDir));
        const ext = 1.0 - Math.pow(sunAlign, 3.6) * (0.3 + 0.72 * cam.term);
        const stratFade =
          anim.smoothDark + (1 - anim.smoothDark) * Math.max(0.25, Math.min(1, (0.58 - pt.y / anim.ch) * 2.4));
        const tw = 0.76 + 0.24 * Math.sin(timeSec * fsStar.speed + fsStar.phase);
        const a = fsStar.alpha * Math.max(0, ext) * stratFade * tw * enterFade;
        if (a < 0.03) continue;
        starCtx.fillStyle = `rgba(${fsStar.rgb[0]}, ${fsStar.rgb[1]}, ${fsStar.rgb[2]}, ${a.toFixed(3)})`;
        starCtx.beginPath();
        starCtx.arc(pt.x, pt.y, fsStar.r, 0, Math.PI * 2);
        starCtx.fill();
      }

      for (const mote of dustMotes) {
        mote.x = (mote.x + mote.vx * dt + 1) % 1;
        mote.y = (mote.y + mote.vy * dt + 0.78) % 0.78;
        const px = mote.x * anim.cw - mx * 34 * mote.depth + anim.flyProgress * 44 * mote.depth;
        const py = mote.y * anim.ch - my * 22 * mote.depth;
        starCtx.fillStyle = `rgba(220, 240, 252, ${(mote.alpha * enterFade).toFixed(3)})`;
        starCtx.beginPath();
        starCtx.arc(px, py, mote.r, 0, Math.PI * 2);
        starCtx.fill();
      }

      if (!configRef.current.show_constellations) return;

      const projected: (ProjectedNode | null)[] = SKY_NODES.map((node, idx) => {
        const drift = Math.sin(timeSec * 0.08 + idx * 0.7) * 0.005;
        const d = vNorm([node.dir[0] + drift, node.dir[1] + Math.cos(timeSec * 0.06 + idx) * 0.003, node.dir[2]]);
        if (isOccludedByPlanet(d, cam.ro)) return null;
        const pt = project3DToScreen(d, cam, anim.cw, anim.ch);
        if (!pt || pt.x < 16 || pt.x > anim.cw - 16 || pt.y < 44 || pt.y > anim.ch - 32) return null;
        if (pt.x < anim.cw * 0.34 && pt.y > anim.ch * 0.3 && pt.y < anim.ch * 0.66) return null;

        const sunAlign = Math.max(0, vDot(d, cam.flareDir));
        const localDawn = Math.pow(sunAlign, 5.8) * (0.18 + 0.68 * cam.term);
        const vis = Math.max(0, Math.min(1, (1.0 - localDawn + anim.smoothDark * 0.12) * enterFade));

        const mouseDist = Math.hypot(anim.mouseX - pt.x, anim.mouseY - pt.y);
        const hoverBoost = Math.max(0, 1 - mouseDist / 92);

        return {
          x: pt.x,
          y: pt.y,
          vis,
          hoverBoost,
          mag: node.mag,
          rgb: node.rgb,
          spike: node.spike,
          isSecondary: idx >= 9,
        };
      });

      const cycleDur = 5.8;
      const morphDur = 2.0;
      const varLen = MORPH_VARIANTS.length;
      const varA = ((Math.floor(timeSec / cycleDur) % varLen) + varLen) % varLen;
      const varB = (varA + 1) % varLen;
      const inCycle = timeSec % cycleDur;

      let outProg = 1.0;
      let inProg = 0.0;
      if (inCycle > cycleDur - morphDur) {
        const m = (inCycle - (cycleDur - morphDur)) / morphDur;
        const rOut = Math.min(1, m / 0.55);
        outProg = 1 - rOut * rOut * (3 - 2 * rOut);
        const rIn = Math.max(0, (m - 0.32) / 0.68);
        inProg = rIn * rIn * (3 - 2 * rIn);
      }

      starCtx.lineCap = 'round';
      const drawEdgeList = (list: [number, number][], prog: number, isRetracting: boolean) => {
        for (const [a, b] of list) {
          const pa = projected[a];
          const pb = projected[b];
          if (!pa || !pb) continue;
          if ((pa.vis + pb.vis) * 0.5 < 0.04) continue;
          const secScale = pa.isSecondary || pb.isSecondary ? 0.7 : 1.0;
          const hover = Math.max(pa.hoverBoost, pb.hoverBoost);
          const base = (0.4 + hover * 0.26) * secScale;
          drawOpticalFilament(pa, pb, prog, base * pa.vis, base * pb.vis, hover, isRetracting);
        }
      };

      drawEdgeList(CORE_EDGES, 1.0, false);
      if (outProg > 0.01) drawEdgeList(MORPH_VARIANTS[varA], outProg, true);
      if (inProg > 0.01) drawEdgeList(MORPH_VARIANTS[varB], inProg, false);

      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        if (!p || p.vis < 0.05) continue;
        const tw = 0.85 + 0.15 * Math.sin(timeSec * 1.5 + i * 2.1);
        const alpha = Math.min(1, (0.48 + p.mag * 0.52 + p.hoverBoost * 0.22) * p.vis * tw);
        const r = (0.68 + Math.pow(p.mag, 1.5) * 1.05 + p.hoverBoost * 0.45) * (p.isSecondary ? 0.86 : 1);
        const [cr, cg, cb] = p.rgb;

        const haloR = r * (p.spike ? 6.2 : 3.6);
        const glow = starCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
        glow.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.68).toFixed(3)})`);
        glow.addColorStop(0.35, `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.2).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0)`);
        starCtx.fillStyle = glow;
        starCtx.beginPath();
        starCtx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
        starCtx.fill();

        if (p.spike && p.vis > 0.2) {
          const span = (12 + p.mag * 7.5 + p.hoverBoost * 6) * tw;
          const spA = Math.min(0.88, alpha * 0.72);
          const gH = starCtx.createLinearGradient(p.x - span, p.y, p.x + span, p.y);
          gH.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
          gH.addColorStop(0.5, `rgba(255,253,248,${spA.toFixed(3)})`);
          gH.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
          starCtx.strokeStyle = gH;
          starCtx.lineWidth = 0.75;
          starCtx.beginPath();
          starCtx.moveTo(p.x - span, p.y);
          starCtx.lineTo(p.x + span, p.y);
          starCtx.stroke();

          const gV = starCtx.createLinearGradient(p.x, p.y - span * 0.84, p.x, p.y + span * 0.84);
          gV.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
          gV.addColorStop(0.5, `rgba(255,253,248,${(spA * 0.9).toFixed(3)})`);
          gV.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
          starCtx.strokeStyle = gV;
          starCtx.beginPath();
          starCtx.moveTo(p.x, p.y - span * 0.84);
          starCtx.lineTo(p.x, p.y + span * 0.84);
          starCtx.stroke();
        }

        starCtx.fillStyle = `rgba(255, 253, 248, ${alpha.toFixed(3)})`;
        starCtx.beginPath();
        starCtx.arc(p.x, p.y, r, 0, Math.PI * 2);
        starCtx.fill();
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      glCanvas.removeEventListener('webglcontextlost', onContextLost);
      if (gl && !gl.isContextLost()) {
        if (noiseTex) gl.deleteTexture(noiseTex);
        if (quadBuf) gl.deleteBuffer(quadBuf);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(program);
      }
    };
  }, [fallbackMode]);

  const sourceTag =
    themeSource === 'auto-night' ? 'AUTO 18:00+' : themeSource === 'auto-system' ? 'AUTO SYS' : 'MANUAL';
  const modeLabel = dark
    ? `DEEP ORBIT NIGHT · ${clockText} · ${sourceTag}`
    : `STRATOSPHERIC DAWN · ${clockText} · ${sourceTag}`;

  const mistBackground = dark
    ? 'radial-gradient(ellipse 80% 70% at 50% 60%, rgba(14,22,32,0.55), rgba(12,17,22,0.92) 80%)'
    : 'radial-gradient(ellipse 78% 68% at 62% 58%, rgba(253,222,190,0.42), rgba(178,232,240,0.58) 46%, rgba(243,247,251,0.90) 85%)';

  const showTypography = textVisible && !exitingText;

  return (
    <div
      ref={stageRef}
      role="button"
      tabIndex={0}
      aria-label="轻触越过晨昏线，进入 Kardy Space 主页"
      onClick={triggerEnter}
      className={`group fixed inset-0 z-[120] overflow-hidden select-none cursor-pointer outline-none transition-opacity duration-[640ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: dark
          ? 'linear-gradient(180deg, #040912 0%, #091526 55%, #0c1d30 100%)'
          : 'linear-gradient(180deg, #08182e 0%, #174060 56%, #5691a6 100%)',
      }}
    >
      {/* 静态/降级兜底背景（用于 prefers-reduced-motion 或无 WebGL 环境） */}
      {fallbackMode ? (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: dark
              ? 'radial-gradient(circle at 75% 48%, rgba(125,211,252,0.22), transparent 36%), radial-gradient(ellipse 115% 62% at 50% 108%, rgba(56,189,248,0.32), rgba(7,16,30,0.96) 52%, #050a14 100%)'
              : 'radial-gradient(circle at 78% 46%, rgba(255,244,224,0.68), rgba(253,186,116,0.28) 24%, transparent 52%), radial-gradient(ellipse 115% 62% at 50% 108%, rgba(56,189,248,0.48), rgba(12,35,58,0.92) 52%, #08172c 100%)',
          }}
        />
      ) : (
        <>
          <canvas ref={glCanvasRef} className="absolute inset-0 w-full h-full block z-[1]" />
          <canvas ref={starCanvasRef} className="absolute inset-0 w-full h-full block z-[2] pointer-events-none" />
        </>
      )}

      {/* 三段式晨雾/暗影过渡纱 */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-[4] pointer-events-none transition-opacity duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mistVisible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ background: mistBackground }}
      />

      {/* 极简排印层 */}
      <div
        className={`absolute inset-0 z-[8] flex flex-col justify-between px-[clamp(24px,5.5vw,76px)] pt-[clamp(26px,4.5vh,46px)] pb-[clamp(26px,4.8vh,48px)] text-white/95 pointer-events-none transition-all duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          showTypography ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
        }`}
      >
        <div className="flex items-center justify-between gap-4 font-mono text-[11px] tracking-[0.18em] text-sky-50/70 drop-shadow-[0_2px_12px_rgba(8,18,34,0.45)]">
          <span>ORBITAL TERMINATOR · KARDY SPACE</span>
          <span className="hidden sm:inline">{modeLabel}</span>
        </div>

        <div className="max-w-[480px] my-auto -translate-y-6 sm:-translate-y-7">
          <h1 className="text-[clamp(44px,6.6vw,86px)] leading-[0.95] tracking-[-0.04em] font-bold text-white drop-shadow-[0_12px_42px_rgba(8,22,42,0.45)]">
            KARDY
            <span className="block font-extralight tracking-[0.08em] text-sky-50/90">SPACE</span>
          </h1>
          <p className="mt-5 text-[clamp(14px,1.45vw,17px)] font-light tracking-[0.14em] text-sky-50/90 drop-shadow-[0_4px_20px_rgba(8,22,42,0.45)]">
            在黑夜与白昼之间，越过一道光。
          </p>
        </div>

        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <span className="h-px w-9 group-hover:w-16 transition-all duration-300 bg-gradient-to-r from-amber-200/95 to-sky-200/95" />
            <span className="text-xs tracking-[0.24em] group-hover:tracking-[0.30em] text-sky-50/90 group-hover:text-white transition-all duration-300 drop-shadow-[0_2px_14px_rgba(8,20,36,0.45)]">
              轻触，越过晨昏线
            </span>
          </div>

          <div className="flex items-center gap-3.5 px-3.5 py-1.5 rounded-full bg-[#091626]/35 border border-white/15 backdrop-blur-md font-mono text-[10.5px] tracking-[0.16em] text-sky-50/90 shadow-sm">
            {config.show_constellations && <span className="hidden md:inline">STELLAR FIELD · LIVE</span>}
            <div className="flex items-center gap-2.5">
              <span>NIGHT</span>
              <div className="relative w-24 sm:w-28 h-[2px] rounded-full bg-gradient-to-r from-sky-200/40 via-sky-300/80 to-amber-300/95">
                <div
                  ref={meterDotRef}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.95)]"
                  style={{ left: dark ? '34%' : '68%' }}
                />
              </div>
              <span>DAWN</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default OrbitalCoverStage;
