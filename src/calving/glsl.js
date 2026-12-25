import * as THREE from "three";
import { dice } from "./shape.js";

// What every material in the scene shares: the hour, the mist, the light of
// the sky and the lamp. One set of uniform objects, so setting a value once
// reaches the main picture, the reflection and the view into the ice.
export function createWeather() {
  return {
    clock: { value: 0 },
    night: { value: 0 },
    mirror: { value: 0 },
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    dusk: { value: new THREE.Color() },
    mist: { value: new THREE.Color() },
    aurora: { value: new THREE.Color() },
    haze: { value: 1 },
    lampPos: { value: new THREE.Vector3() },
    lampDir: { value: new THREE.Vector3(0, 0, 1) },
    lampPower: { value: 0 },
    lampFree: { value: 0 },
    grain: { value: noiseTexture() },
  };
}

// A tile of independent noise channels, filtered at several scales.
function noiseTexture() {
  const rng = dice(4127);
  const data = Uint8Array.from({ length: 64 ** 3 * 4 }, () => rng() * 256);
  const texture = new THREE.Data3DTexture(data, 64, 64, 64);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

export const weather = /* glsl */`
  uniform float clock, night, mirror, haze, lampPower, lampFree;
  uniform vec3 zenith, horizon, dusk, mist, aurora, lampPos, lampDir;
  uniform highp sampler3D grain;
  const vec3 LAMP = vec3(1., .56, .2);

  vec3 skyLight(vec3 n) {
    float up = n.y * .5 + .5;
    return mix(horizon * .55, zenith * 1.5 + horizon * .35, up) + aurora * (.1 + .7 * up * up);
  }

  // The two beams of the lamp at a point, with nothing in the way.
  float beamAt(vec3 p) {
    vec3 to = p - lampPos;
    float along = dot(to, lampDir);
    float off = length(to - lampDir * along);
    float width = 1.1 + .055 * abs(along);
    float core = exp(-off * off / (width * width));
    return core / (1. + .012 * abs(along)) * smoothstep(1.5, 4., abs(along));
  }

  // Sea mist: thickest on the water, thinning with height.
  vec3 fogged(vec3 col, vec3 p) {
    vec3 eye = vec3(cameraPosition.x, abs(cameraPosition.y), cameraPosition.z);
    vec3 d = p - eye;
    float dist = length(d);
    float b = .12;
    float t = b * d.y;
    float column = exp(-b * eye.y) * (abs(t) < .001 ? 1. : (1. - exp(-t)) / t);
    float amount = 1. - exp(-dist * haze * (.00028 + .0042 * column));
    return mix(col, mist, clamp(amount, 0., 1.));
  }
`;

// A full-screen triangle that knows which way each pixel looks.
export const skyVertex = /* glsl */`
  varying vec3 ray;
  void main() {
    gl_Position = vec4(position.xy, 1., 1.);
    vec4 view = inverse(projectionMatrix) * vec4(position.xy, 1., 1.);
    ray = (inverse(viewMatrix) * vec4(view.xyz / view.w, 0.)).xyz;
  }
`;

export function screenTriangle() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return geo;
}
