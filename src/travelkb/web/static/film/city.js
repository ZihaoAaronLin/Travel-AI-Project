// 两岸的万家灯火。柱廊那一幕从高空飞进来，底下要是黑的，就看不出是一座城。
// 灯不是乱撒的：顺着街道排，沿江最密，往山上越来越稀。天黑下来一片一片地亮，天亮了一片一片地灭。
import {AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial} from '../vendor/three.js';
import {random} from './crowd.js';
import {COMMON} from './glsl.js';

const MANY = 16000; // 一共几盏
const SHORE = 3600; // 其中沿着岸边的几盏
const [BLOCK, STREET] = [[54, 66], 2.4]; // 一个街区横竖多长；离街心多远以内才立灯（米）

export function makeCity(shared) {
  const evening = {value: 0}; // 灯亮到几成
  const points = new Points(new BufferGeometry(), lampMaterial({...shared, uEvening: evening}));
  points.frustumCulled = false;
  // land：两岸的山，见 banks.js。灯就立在它的面上
  const sow = land => (points.geometry = scatter(land));
  return {points, evening, sow};
}

// 随便挑一块地，再在上面随便挑一点；不在街边的不要，离江越远越可能不要
function scatter(land) {
  const next = random(18730);
  const [at, index] = [land.getAttribute('position').array, land.getIndex().array];
  const corner = i => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  const pick = () => {
    const face = Math.floor((next() * index.length) / 3) * 3;
    const [a, b, c] = [0, 1, 2].map(k => corner(index[face + k]));
    let [u, v] = [next(), next()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    return a.map((w, k) => w + (b[k] - w) * u + (c[k] - w) * v);
  };
  const spots = [];
  const wanted = {shore: SHORE, town: MANY - SHORE};
  for (let tries = 0; tries < 1600000 && wanted.shore + wanted.town > 0; tries++) {
    const [x, y, z] = pick();
    if (y < 0.4 || z > 700 || z < -1900) continue;
    const kind = y < 4 ? 'shore' : 'town';
    if (!wanted[kind] || (kind === 'town' && !(onStreet(x, z) && next() < Math.exp((150 - Math.abs(x)) / 460)))) continue; // prettier-ignore
    wanted[kind]--;
    spots.push(x, y + 1.5 + next() * 4, z);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
  g.setAttribute('aSeed', new BufferAttribute(Float32Array.from({length: spots.length}, next), 3));
  return g;
}
// 街道横平竖直，又顺着地势弯一点
function onStreet(x, z) {
  const [u, v] = [x + 17 * Math.sin(z * 0.011) + 6 * Math.sin(z * 0.043), z + 15 * Math.sin(x * 0.013)];
  const off = (at, long) => Math.abs((((at % long) + long) % long) - long / 2);
  return off(u, BLOCK[0]) < STREET || off(v, BLOCK[1]) < STREET;
}

const lampMaterial = uniforms =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
    ${COMMON}
    attribute vec3 aSeed;
    uniform float uScale, uEvening;
    varying vec3 vColor;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.);
      float far = length(p.xyz);
      // 一片街区差不多同时亮，里头又有先有后
      float turn = .12 + .62 * noise(position.xz * .006 + 3.) + .22 * aSeed.x;
      float lit = smoothstep(turn, turn + .06, uEvening);
      float twinkle = .82 + .18 * sin(uTime * (1. + 3. * aSeed.y) + aSeed.z * 40.);
      vec3 warm = mix(vec3(1.25, .66, .25), vec3(1.15, .92, .62), step(.78, aSeed.y));
      vColor = mix(warm, vec3(.80, .95, 1.2), step(.95, aSeed.y)) * lit * twinkle
        * (.55 + 2.2 * pow(aSeed.z, 5.)) * exp(-far * .0008);
      gl_Position = projectionMatrix * p;
      gl_PointSize = clamp(uScale * (1.5 + 1.5 * aSeed.z) / -p.z, 1.3, 14.);
    }
  `,
    fragmentShader: `
    varying vec3 vColor;
    void main() {
      float r = length(gl_PointCoord * 2. - 1.);
      gl_FragColor = vec4(vColor * (exp(-r * r * 9.) * 1.5 + exp(-r * r * 2.5) * .12)
        * smoothstep(1., .7, r), 1.);
    }
  `,
  });
