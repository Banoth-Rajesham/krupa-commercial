import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import trunk from '../assets/logo-trunk.webp';
import { LEAVES } from '../components/logoLeaves';
import { BAG_SPOT, HANDSHAKE, PLACES, STEP, clamp, mix, sceneAt, smooth } from './technicians';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const matte = (color, roughness = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
const solid = (geometry, material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
const box = (w, h, d, r, material, x, y, z) => solid(new RoundedBoxGeometry(w, h, d, 4, r), material, x, y, z);
const ball = (rx, ry, rz, material, x, y, z) => { const m = solid(new THREE.SphereGeometry(1, 24, 18), material, x, y, z); m.scale.set(rx, ry, rz); return m; };
const rod = (r, h, material, x, y, z) => solid(new THREE.CylinderGeometry(r, r, h, 20), material, x, y, z);
const group = (...children) => { const g = new THREE.Group(); g.add(...children); return g; };

// ---- Soft shapes ----
// A closed skin through rings of points. ring(i, angle) gives the point.
function skin(rings, sides, ring) {
  const points = [], faces = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) points.push(...ring(i, j / sides * 2 * Math.PI));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + (j + 1) % sides;
    faces.push(a, b, a + sides, b, b + sides, a + sides);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

// An arm or a leg: one smooth skin that bends at the joint, made again for every picture.
class Limb {
  constructor(material, radii, from = 0, to = 1) {
    this.radii = radii; this.from = from; this.to = to; this.sides = 18;
    this.mesh = solid(skin(radii.length, this.sides, () => [0, 0, 0]), material);
    this.mesh.frustumCulled = false;
  }

  bend(a, joint, b, front) {
    const { radii, sides, from, to } = this;
    const first = a.distanceTo(joint), whole = first + joint.distanceTo(b);
    const on = u => { const d = clamp(u) * whole; return d < first ? a.clone().lerp(joint, d / first) : joint.clone().lerp(b, (d - first) / (whole - first)); };
    const soft = u => on(u - 0.07).add(on(u)).add(on(u + 0.07)).multiplyScalar(1 / 3);
    const position = this.mesh.geometry.attributes.position;
    radii.forEach((radius, i) => {
      const u = mix(from, to, i / (radii.length - 1));
      const middle = u <= 0 ? a : u >= 1 ? b : soft(u);
      const along = soft(u + 0.04).sub(soft(u - 0.04)).normalize();
      const n = front.clone().addScaledVector(along, -front.dot(along)).normalize();
      const s = along.clone().cross(n);
      for (let j = 0; j < sides; j++) {
        const angle = j / sides * 2 * Math.PI;
        const c = Math.cos(angle) * radius, d = Math.sin(angle) * radius;
        position.setXYZ(i * sides + j, middle.x + n.x * c + s.x * d, middle.y + n.y * c + s.y * d, middle.z + n.z * c + s.z * d);
      }
    });
    position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

// Where the elbow or knee is, when the hand or foot is at "b". Too far away means a straight arm that ends earlier.
function joint(a, b, l1, l2, toward) {
  const line = b.clone().sub(a);
  const far = Math.min(line.length(), (l1 + l2) * 0.995);
  line.normalize();
  const near = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
  const out = toward.clone().addScaledVector(line, -toward.dot(line)).normalize();
  return { middle: a.clone().addScaledVector(line, near).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - near * near))), end: a.clone().addScaledVector(line, far) };
}

// ---- The shirt ----
// [height above the hips, half width, half depth, how far forward]
// The lowest part is tucked into the trousers.
const SHIRT = [[-0.06, .13, .095, 0], [0, .144, .106, .002], [.03, .15, .111, .003], [.06, .162, .121, .005], [.1, .164, .122, .008], [.2, .17, .124, .01], [.3, .186, .13, .01], [.38, .196, .126, .004], [.44, .196, .112, -.006], [.485, .172, .092, -.012], [.515, .125, .076, -.012], [.535, .078, .066, -.01], [.55, .062, .06, -.006]];
const round = v => Math.sign(v) * Math.abs(v) ** 0.82; // a body is a little squarer than an ellipse
function shirtPoint(height, angle, out = 0) {
  let i = SHIRT.findIndex(r => r[0] >= height);
  if (i < 1) i = i < 0 ? SHIRT.length - 1 : 1;
  const a = SHIRT[i - 1], b = SHIRT[i], p = clamp((height - a[0]) / (b[0] - a[0]));
  const [w, d, z] = [1, 2, 3].map(k => mix(a[k], b[k], p));
  const s = Math.sin(angle), c = Math.cos(angle);
  // Small folds near the waist
  const fold = Math.sin(angle * 5 + height * 38) * 0.0028 * clamp(1 - Math.abs(height - 0.09) / 0.07);
  return [round(s) * (w + out + fold), height, round(c) * (d + out + fold) + z];
}
function patch(material, bottom, top, middle, width) {
  const across = 24, up = 24, points = [], uv = [], faces = [];
  for (let i = 0; i <= up; i++) for (let j = 0; j <= across; j++) {
    points.push(...shirtPoint(mix(bottom, top, i / up), middle + (j / across - 0.5) * width, 0.003));
    uv.push(j / across, i / up);
    if (i < up && j < across) { const a = i * (across + 1) + j; faces.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
const print = (texture, ...where) => patch(new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.75, depthWrite: false }), ...where);

// The logo and name with nothing behind them. The trunk is white, so it can be seen on a coloured shirt.
async function shirtLogo(withName) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = withName ? 768 : 512;
  const ink = canvas.getContext('2d');
  const image = new Image();
  image.src = trunk;
  await Promise.all([image.decode(), document.fonts?.load('700 100px Manrope').catch(() => {})]);
  const size = withName ? 2.15 : 2.45;
  ink.setTransform(size, 0, 0, size, 384 - 154 * size, 4);
  ink.drawImage(image, 0, 0, 308, 203, 0, 0, 308, 203);
  ink.globalCompositeOperation = 'source-in';
  ink.fillStyle = '#fff';
  ink.fillRect(0, 0, 308, 280);
  ink.globalCompositeOperation = 'source-over';
  LEAVES.forEach(([shape], i) => { ink.fillStyle = ['#7fe0f5', '#ffc93c', '#ff9a4d', '#ff6b61'][i % 4]; ink.fill(new Path2D(shape)); });
  if (withName) {
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.fillStyle = '#fff';
    ink.textAlign = 'center';
    ink.lineJoin = 'round';
    ink.strokeStyle = '#fff';
    ink.lineWidth = 11;
    ink.font = '700 184px Manrope, Inter, sans-serif';
    ink.fillText('KRUPA', 384, 600, 720);
    ink.strokeText('KRUPA', 384, 600, 720);
    ink.lineWidth = 7;
    ink.font = '700 116px Manrope, Inter, sans-serif';
    ink.fillText('ENTERPRISES', 384, 728, 740);
    ink.strokeText('ENTERPRISES', 384, 728, 740);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// ---- A technician ----
const keep = (geometry, inside) => {
  const { position } = geometry.attributes, { array } = geometry.index;
  const p = V(), faces = [];
  for (let i = 0; i < array.length; i += 3) {
    if ([0, 1, 2].every(k => inside(p.fromBufferAttribute(position, array[i + k])))) faces.push(array[i], array[i + 1], array[i + 2]);
  }
  geometry.setIndex(faces);
  return geometry;
};
// "thick" says how far a layer, such as hair, stands out at each place. Below zero it is hidden under the skin.
function headShape(thick = () => 0) {
  const geometry = new THREE.SphereGeometry(1, 48, 36);
  const { position } = geometry.attributes, p = V();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const grow = thick(p);
    const low = clamp(-p.y), jaw = 1 - 0.34 * low * low;
    const chin = p.z > 0 ? 0.012 * low * p.z : -0.03 * low * low;
    position.setXYZ(i, p.x * (0.077 + grow) * jaw, p.y * (0.116 + grow), p.z * (0.097 + grow) * (1 - 0.12 * low) + chin);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// How far forward the skin is at a place on the face
function faceDepth(x, y) {
  const up = y / .116, low = clamp(-up), side = x / (.077 * (1 - .34 * low * low));
  return Math.sqrt(Math.max(0, 1 - up * up - side * side)) * (.097 * (1 - .12 * low) + .012 * low);
}

function makeHead(look) {
  const flesh = matte(look.skin, 0.55), hair = matte('#15100e', 0.9), cloth = matte(look.dark, 0.85);
  const white = matte('#f7f4f0', 0.25), black = matte('#1d120d', 0.2);
  const head = group(solid(headShape(), flesh));
  head.add(ball(.0125, .026, .015, flesh, 0, -.012, .099), ball(.017, .0105, .012, flesh, 0, -.029, .099));
  [-1, 1].forEach(s => {
    head.add(ball(.0155, .0095, .006, white, s * .031, .012, .0838), ball(.0072, .0078, .0035, black, s * .03, .012, .0885));
    const brow = box(.036, .0075, .01, .0035, hair, s * .031, .032, .0865); brow.rotation.z = s * -.1;
    const ear = ball(.011, .027, .018, flesh, s * .079, -.004, -.004);
    head.add(brow, ear);
  });
  // A closed smile that follows the face
  const line = (y, rise, width, out) => new THREE.CatmullRomCurve3([-1, -.6, -.25, 0, .25, .6, 1].map(k => V(k * width, y + rise * k * k, faceDepth(k * width, y + rise * k * k) + out)));
  const lips = matte(look.lips, .5);
  const lower = solid(new THREE.TubeGeometry(line(-.0555, .005, .013, -.0022), 24, .0046, 10), lips);
  const upperLip = solid(new THREE.TubeGeometry(line(-.0485, .004, .016, -.0022), 24, .0036, 10), lips);
  head.add(lower, upperLip, solid(new THREE.TubeGeometry(line(-.052, .0065, .021, -.0002), 28, .0014, 8), matte('#3d1a14', .7)));
  const moustache = [-1, 1].map(s => { const m = ball(.017, .0045, .0055, hair, s * .0145, -.0425, faceDepth(.0145, -.0425)); m.rotation.set(0, s * .3, s * -.2); return m; });
  head.add(...moustache);
  const edge = (v, soft = .12) => smooth(v / soft + .5);
  if (look.beard) head.add(solid(headShape(p => {
    const mouth = edge(.42 - Math.abs(p.x)) * edge(p.z - .3) * edge(p.y + .6);
    return .0095 * edge(-.2 - p.y - p.z * .12) * edge(p.z + .3) * (1 - mouth) - .005;
  }), hair));
  head.add(solid(headShape(p => .013 * Math.max(edge(-p.z + .02) * edge(p.y + .42), edge(.32 - p.z) * edge(p.y - .1)) - .006), hair));
  const cap = group(solid(keep(headShape(() => .016), p => p.y > .032), cloth));
  const brim = ball(.074, .007, .07, cloth, 0, .043, .118); brim.rotation.x = .16;
  cap.add(brim, ball(.009, .006, .009, cloth, 0, .132, 0));
  const band = solid(new THREE.TorusGeometry(1, .06, 8, 40), cloth, 0, .037, 0); band.scale.set(.089, .11, .07); band.rotation.x = Math.PI / 2;
  cap.add(band);
  head.add(cap);
  return head;
}

// Fingers point to +y, the thumb to +z and the palm to the other hand.
function makeHand(flesh, side) {
  const hand = new THREE.Group();
  hand.add(box(.032, .09, .08, .0145, flesh, 0, .043, 0));
  const fingers = [-.028, -.0095, .0095, .028].map((z, i) => {
    const long = [.032, .038, .041, .037][i];
    const tip = group(solid(new THREE.CapsuleGeometry(.0088, long * .8, 6, 12), flesh, 0, long * .45, 0)); tip.position.y = long;
    const finger = group(solid(new THREE.CapsuleGeometry(.0098, long, 6, 12), flesh, 0, long * .45, 0), tip);
    finger.position.set(0, .083, z);
    hand.add(finger);
    return [finger, tip];
  });
  const thumb = group(solid(new THREE.CapsuleGeometry(.0112, .042, 6, 12), flesh, 0, .026, 0));
  thumb.position.set(0, .022, .034);
  hand.add(thumb);
  return { hand, curl: amount => { fingers.forEach(([a, b]) => { a.rotation.z = -side * amount; b.rotation.z = -side * amount * 1.1; }); thumb.rotation.set(.75 - amount * .15, 0, -side * amount * .45); } };
}

const toolBox = () => {
  const body = matte('#e8a417', .45), dark = matte('#20242c', .5);
  const handle = solid(new THREE.TorusGeometry(.055, .0095, 8, 24, Math.PI), dark, 0, -.055, 0); handle.rotation.y = Math.PI / 2;
  return group(handle, box(.15, .13, .34, .016, dark, 0, -.135, 0), box(.158, .035, .348, .012, body, 0, -.085, 0), box(.012, .035, .04, .004, matte('#d6dae0', .25, { metalness: .8 }), .08, -.105, 0), box(.012, .035, .04, .004, matte('#d6dae0', .25, { metalness: .8 }), -.08, -.105, 0));
};

// The bag's front is at +z. It opens at the top.
function makeBag(texture) {
  const canvas = matte('#30353f', .88), trim = matte('#f0a020', .6), black = matte('#16181d', .9), steel = matte('#cfd5dd', .25, { metalness: .85 });
  const lid = group(box(.29, .05, .17, .024, canvas, 0, .012, .085), box(.2, .008, .012, .003, trim, 0, .03, .165));
  lid.position.set(0, .195, -.085);
  const handle = solid(new THREE.TorusGeometry(.04, .009, 8, 20, Math.PI), black, 0, .215, -.06);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(.19, .127), new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: .8, depthWrite: false }));
  logo.position.set(0, .1, .0885);
  const tools = group(rod(.012, .1, matte('#c4161c', .4), -.07, .2, .02), rod(.012, .11, trim, -.03, .2, -.02), rod(.007, .14, steel, .03, .2, .03), box(.03, .12, .012, .004, steel, .08, .19, -.01));
  const bag = group(box(.3, .4, .17, .05, canvas, 0, -.01, 0), box(.25, .17, .07, .03, canvas, 0, -.1, .085), box(.21, .008, .012, .003, trim, 0, -.035, .117), box(.302, .016, .172, .006, trim, 0, -.19, 0),
    rod(.03, .15, new THREE.MeshPhysicalMaterial({ color: '#6fcbe6', roughness: .1, clearcoat: 1 }), .168, -.08, 0), rod(.018, .025, matte('#ffffff', .4), .168, .005, 0), handle, logo, lid, tools);
  return { bag, lid, tools };
}
// The straps go over the shoulders and back under the arms, just above the shirt.
const makeStraps = () => group(...[-1, 1].map(s => {
  const over = [[.47, 2.75], [.515, 2.1], [.515, 1.1], [.45, .62], [.36, .66], [.26, .85], [.18, 1.25], [.12, 1.9], [.09, 2.6]].map(([y, angle]) => V(...shirtPoint(y, s * angle, .009)));
  return solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(over), 60, .0125, 8), matte('#1c1f26', .9));
}));

function makeTechnician(look, prints) {
  const root = new THREE.Group(), upper = new THREE.Group();
  const cloth = matte(look.shirt, .82), trim = matte(look.dark, .85), flesh = matte(look.skin, .55), jeans = matte('#262f47', .9), leather = matte('#4b2f1c', .7);
  upper.add(solid(skin(64, 56, (i, angle) => shirtPoint(mix(-.06, .55, i / 63), angle)), cloth));
  upper.add(print(prints.back, .075, .475, Math.PI, 2.1), print(prints.front, .33, .4, .5, .52));
  const collar = solid(skin(4, 32, (i, a) => { const r = [.07, .076, .074, .062][i]; return [Math.sin(a) * r, .53 + i * .015 - Math.cos(a) * .012, Math.cos(a) * r * .95]; }), trim);
  upper.add(collar, patch(trim, .39, .535, 0, .26), rod(.05, .13, flesh, 0, .58, .002));
  [.42, .46, .5].forEach(y => upper.add(ball(.005, .005, .003, matte('#fff', .4), ...shirtPoint(y, 0, .004))));
  const head = group(makeHead(look)); head.position.set(0, .607, .008); head.children[0].position.y = .095;
  upper.add(head);
  // The trousers go over the shirt, with a belt round the waist.
  const waist = (height, out) => a => { const p = smooth((height + .15) / .13); return [round(Math.sin(a)) * (mix(.128, .157, p) + out), height, round(Math.cos(a)) * (mix(.1, .118, p) + out)]; };
  const pelvis = group(solid(skin(12, 48, (i, a) => waist(mix(-.15, .036, i / 11), 0)(a)), jeans));
  const belt = solid(skin(6, 48, (i, a) => waist([-.006, -.004, .002, .028, .034, .036][i], [-.004, .004, .007, .007, .004, -.008][i])(a)), leather);
  pelvis.add(belt, box(.044, .034, .01, .004, matte('#d9b45a', .25, { metalness: .8 }), 0, .015, .127), box(.028, .018, .012, .003, leather, 0, .015, .1275));
  [-2.5, -.75, .75, 2.5].forEach(a => { const [x, , z] = waist(.015, .008)(a), loop = box(.012, .05, .006, .002, jeans, x, .015, z); loop.rotation.y = a; pelvis.add(loop); });
  const pouch = box(.05, .14, .11, .015, leather, -.185, -.15, .0);
  pelvis.add(pouch, rod(.007, .1, matte('#c9cfd8', .3, { metalness: .8 }), -.185, -.05, .02), rod(.009, .08, matte('#c4161c', .4), -.185, -.05, -.02));
  root.add(upper, pelvis);

  const arms = [-1, 1].map(side => {
    const sleeve = new Limb(cloth, [.02, .054, .064, .066, .065, .063, .062, .0625, .063, .056], 0, .43);
    const arm = new Limb(flesh, [.04, .045, .045, .044, .042, .041, .042, .043, .041, .037, .033, .03, .029, .0], .2, 1);
    const cuff = new Limb(trim, [.056, .0645, .0645, .056], .405, .44);
    const { hand, curl } = makeHand(flesh, side);
    root.add(sleeve.mesh, arm.mesh, cuff.mesh, hand);
    return { side, sleeve, arm, cuff, hand, curl };
  });
  const legs = [-1, 1].map(side => {
    const leg = new Limb(jeans, [.05, .088, .092, .089, .084, .078, .073, .069, .068, .069, .069, .067, .065, .064, .065, .068, .06], 0, 1);
    const shoe = group(box(.088, .062, .2, .028, matte('#1b1d23', .5), 0, .05, .03), ball(.045, .042, .075, matte('#1b1d23', .5), 0, .042, .105), box(.09, .02, .262, .009, matte('#e9e6e1', .7), 0, .012, .042));
    root.add(leg.mesh, shoe);
    return { side, leg, shoe };
  });

  const carriedBox = toolBox(), floorBox = toolBox();
  const steel = matte('#cfd5dd', .25, { metalness: .85 });
  const bit = rod(.006, .1, steel, 0, .015, -.19); bit.rotation.x = Math.PI / 2;
  const barrel = rod(.032, .15, matte('#f0a81c', .45), 0, .015, -.03); barrel.rotation.x = Math.PI / 2;
  const chuck = rod(.02, .05, matte('#23262e', .5), 0, .015, -.125); chuck.rotation.x = Math.PI / 2;
  const drill = group(barrel, chuck, bit, box(.034, .12, .045, .012, matte('#23262e', .6), 0, -.05, .01), box(.055, .035, .08, .01, matte('#23262e', .6), 0, -.12, .0));
  const cloth2 = box(.13, .1, .022, .01, matte('#fff6e8', .95));
  const wrench = group(box(.016, .17, .008, .004, steel), solid(new THREE.TorusGeometry(.016, .007, 8, 16, 4.6), steel, 0, .1, 0));
  const pack = look.bag && { ...makeBag(prints.front), straps: makeStraps() };
  if (pack) upper.add(pack.straps);
  return { root, upper, head, pelvis, arms, legs, floorBox, pack, tools: { box: carriedBox, drill, cloth: cloth2, wrench } };
}

const UP = V(0, 1, 0), FRONT = V(0, 0, 1);
const GRIPS = { indoor: [.34, -.17, .02], outdoor: [.4, -.2, 0], purifier: [.235, -.16, 0] };
const CARRY = { indoor: [1.08, .36], outdoor: [1.0, .4], purifier: [1.12, .37] };

// Everything is worked out as seen by the technician: +z in front, +y up, the right hand at -x.
function pose(man, now, t, units) {
  man.root.visible = Boolean(now);
  Object.values(man.tools).forEach(tool => { tool.visible = false; });
  man.floorBox.visible = now?.act === 'service' && !man.pack;
  if (man.pack) man.pack.bag.visible = Boolean(now);
  if (!now) return;
  const { act, p, since, turn } = now;
  const { root, upper, head, pelvis, arms, legs, tools } = man;
  const working = act === 'lift' || act === 'drill' || act === 'service';
  root.position.set(now.x, 0, now.z);
  root.rotation.y = now.yaw;

  // Legs and body
  const beat = now.phase * 2 * Math.PI;
  // "off" is how far taking the bag off has come, in seconds. Putting it on is the same backwards.
  const off = act === 'unpack' ? since : act === 'pack' ? now.left : 0;
  const kneel = act === 'unpack' ? smooth((since - 1.1) / .75) : act === 'search' ? smooth(now.left / .5) : act === 'pack' ? smooth(since / .6) * smooth((now.left - .9) / .75) : 0;
  const crouch = kneel || (act === 'lower' ? smooth((since - .5) / .8) : act === 'connect' ? 1 : act === 'rise' ? 1 - smooth(p) : 0);
  const hips = .926 - .4 * crouch - Math.cos(beat) ** 2 * .024 * now.stride + Math.sin(t * 1.7) * .002;
  const swing = Math.sin(beat) * now.stride;
  const heavy = act === 'carry' && now.unit !== 'indoor';
  const lean = act === 'shake' ? .07 : act === 'carry' ? (heavy ? -.07 : -.03) : act === 'lower' || act === 'connect' || act === 'rise' || kneel ? .62 * crouch : working ? -.02 : .035 * now.stride;
  upper.position.y = pelvis.position.y = hips;
  upper.rotation.set(lean, swing * -.1, 0);
  pelvis.rotation.set(lean * .4, swing * .08, 0);
  const nod = act === 'shake' ? Math.sin(since * 6.5) * .035 * smooth(since) : 0;
  head.rotation.set((now.unit === 'indoor' && working ? -.42 : act === 'connect' ? .1 : kneel ? .5 * kneel : 0) * turn - lean * .7 + nod, act === 'service' ? Math.sin(t * 1.3) * .12 : 0, 0);
  root.updateMatrixWorld(true);

  legs.forEach(({ side, leg, shoe }, i) => {
    const q = (((now.phase + i * .5) % 1) + 1) % 1;
    const down = q < .5, air = (q - .5) * 2;
    const foot = V(side * .098, 0, (down ? mix(STEP, -STEP, q * 2) : mix(-STEP, STEP, smooth(air))) * now.stride + side * .14 * crouch);
    let tilt = down ? smooth((q - .38) / .12) * .32 : mix(.5, -.2, smooth(air * 1.15));
    tilt *= now.stride;
    if (!down) foot.y = Math.sin(air * Math.PI) * .085 * now.stride;
    foot.y += Math.max(0, now.shuffle * side) + Math.max(0, tilt) * .1;
    shoe.position.copy(foot);
    shoe.rotation.set(tilt, side * .12, 0);
    const ankle = foot.clone().add(V(0, .085, -.012));
    const hip = V(side * .082, hips - .06, 0);
    const { middle, end } = joint(hip, ankle, .4, .4, V(side * .12, 0, 1));
    leg.bend(hip, middle, end.add(V(0, -.018, 0)), FRONT);
  });

  // Hands: where the wrist is, where the fingers point, where the thumb points, how closed the hand is
  const world = (x, y, z) => root.worldToLocal(V(x, y, z));
  const turned = v => v.applyQuaternion(root.quaternion.clone().invert());
  const hang = side => ({ at: V(side * .235, hips - .06, -side * swing * .2 + .03), fingers: V(0, -1, .12 - side * swing * .25), thumb: V(-side * .25, .1, 1), curl: .45 });
  const hands = [hang(-1), hang(1)];
  const unit = units[now.unit];
  if (unit && (act === 'carry' || act === 'lift' || act === 'lower')) {
    // The unit moves from the arms of the technician to its place.
    const [height, front] = CARRY[now.unit], place = PLACES[now.unit];
    const held = root.localToWorld(V(0, height + Math.cos(beat) ** 2 * -.02 * now.stride, front));
    const there = act === 'carry' ? 0 : smooth((since - .45) / (act === 'lift' ? 1 : .85));
    unit.position.set(mix(held.x, place[0], there), mix(held.y, place[1], there), mix(held.z, place[2], there));
    unit.rotation.y = Math.atan2(Math.sin(now.yaw - Math.PI), Math.cos(now.yaw - Math.PI)) * (1 - there);
    unit.updateMatrixWorld(true);
    const [gx, gy, gz] = GRIPS[now.unit];
    hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      hand.at = root.worldToLocal(unit.localToWorld(V(-side * gx, gy - (now.unit === 'indoor' ? .055 : 0), gz))).add(V(0, 0, -.05));
      const high = now.unit === 'indoor' ? there : 0;
      hand.fingers = V(0, high, 1 - high * .8);
      hand.thumb = now.unit === 'indoor' ? V(side, .1, -high * .4) : V(0, 1, .1);
      hand.curl = .35;
    });
  }
  if (act === 'drill' || act === 'service') {
    const ac = now.unit === 'indoor';
    const shake = act === 'drill' && since > .5 ? Math.sin(t * 90) * .002 : 0;
    const reach = smooth(since / .6) * (act === 'service' ? smooth((1 - p) * 8) : 1);
    const wipe = act === 'service' ? [Math.sin(t * 3.4) * (ac ? .17 : .09), Math.cos(t * 1.7) * (ac ? .02 : .1)] : [0, 0];
    const target = ac ? world(now.x + .27 + wipe[0], (act === 'drill' ? 1.74 : 1.77) + wipe[1] + shake, .34) : world(4.28 + wipe[0], (act === 'drill' ? 1.12 : 1.36) + wipe[1] + shake, act === 'drill' ? .5 : .42);
    const rest = ac ? world(now.x - .3, 1.75, .26) : world(4.17, 1.2, .36);
    hands[0] = { at: hands[0].at.lerp(target, reach), fingers: turned(V(0, act === 'drill' ? .1 : .75, -1)), thumb: V(.25, 1, 0), curl: act === 'drill' ? 1.25 : .3 };
    hands[1] = { at: hands[1].at.lerp(rest, reach), fingers: ac ? V(0, 1, .25) : turned(V(.6, .2, -1)), thumb: ac ? V(-1, 0, 0) : V(0, 1, 0), curl: .35 };
    if (act === 'service') { hands[0].fingers = V(0, 1, .35); hands[0].thumb = V(1, 0, 0); }
  }
  if (act === 'connect' || act === 'rise') {
    const on = act === 'connect' ? smooth(since / .4) : 1 - smooth(p * 1.4);
    const spin = Math.sin(t * 7) * .035;
    hands[1] = { at: hands[1].at.lerp(world(2.2, .44 + spin, .46), on), fingers: V(.15, -.2, 1), thumb: V(0, 1, 0), curl: 1.1 };
    hands[0] = { at: hands[0].at.lerp(world(2.82, .66, .42), on), fingers: V(0, -.3, 1), thumb: V(1, .2, 0), curl: .3 };
  }
  if (man.pack) {
    const { bag, lid, tools: inside, straps } = man.pack;
    const around = smooth((off - .45) / .85), down = act === 'unpack' || act === 'pack' ? smooth((off - 1.15) / .75) : 1;
    const worn = !['unpack', 'pack', 'search', 'drill', 'service'].includes(act);
    straps.visible = worn || (act !== 'search' && act !== 'drill' && act !== 'service' && around < .12);
    if (worn || (down < 1 && around === 0)) {
      upper.updateWorldMatrix(true, false);
      bag.position.copy(upper.localToWorld(V(0, .27, -.222)));
      bag.quaternion.copy(upper.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
    } else {
      // From the back, round his left side, to the floor in front of him
      const angle = mix(Math.PI, .5, around), away = .222 + .17 * Math.sin(around * Math.PI) + .16 * around;
      const near = root.localToWorld(V(Math.sin(angle) * away, hips + .27 - .1 * around, Math.cos(angle) * away));
      bag.position.copy(near.lerp(V(...BAG_SPOT), down));
      bag.rotation.set(0, mix(now.yaw + angle, -.94, down), 0);
    }
    const open = act === 'search' ? smooth(since / .35) : act === 'drill' || act === 'service' ? 1 : act === 'pack' ? smooth(1 - since / .5) : 0;
    lid.rotation.x = -1.9 * open;
    inside.visible = open > .05;
    bag.updateMatrixWorld(true);
    const inBag = (x, y, z) => root.worldToLocal(bag.localToWorld(V(x, y, z)));
    if (act === 'unpack' || act === 'pack') {
      const grab = smooth((off - .15) / .35) * (act === 'pack' ? smooth(since / .55) : 1);
      const strap = side => V(...shirtPoint(.4, side * .64, .03)).applyMatrix4(upper.matrix);
      const handle = inBag(0, .2, -.06), below = inBag(-.13, -.02, .02);
      hands[1] = { at: hands[1].at.lerp(strap(1).lerp(handle, smooth(around * 2.2)), grab), fingers: V(-.2, -.7 * around - .1, .8), thumb: V(-1, .2, 0), curl: 1.1 };
      hands[0] = { at: hands[0].at.lerp(strap(-1).lerp(below, smooth(around * 2.5 - 1.5)), grab), fingers: V(.35, -.3, 1), thumb: V(0, 1, 0), curl: .8 };
    }
    if (act === 'search') {
      // Both hands look through the bag, then the right one comes out with the tool.
      const found = smooth((1 - now.left) / .5), dig = i => Math.sin(t * 7 + i * 2.4);
      const reach = smooth(since / .4) * smooth(now.left / .25);
      hands[1] = { at: hands[1].at.lerp(inBag(.09 + dig(1) * .02 * (1 - found), .27 + dig(1) * .035 * (1 - found), .02), reach), fingers: V(-.1, -1, .35), thumb: V(-1, 0, .2), curl: .5 };
      hands[0] = { at: hands[0].at.lerp(inBag(-.07 + dig(0) * .03, .26 + dig(0) * .045, .03).lerp(V(-.16, hips + .27, .46), found), reach), fingers: V(.1, -1, .35).lerp(V(0, .25, 1), found), thumb: V(1, 0, .2).lerp(V(.2, 1, 0), found), curl: mix(.5, 1.2, found) };
    }
  }
  if (!man.pack && (act === 'tools' || act === 'shake')) { hands[1] = { at: V(.25, hips - .075, .02 + swing * -.07), fingers: V(0, -1, 0), thumb: V(-.1, 0, 1), curl: 1.45 }; }
  if (act === 'shake') {
    // Reach out, hold, three calm shakes, let go
    const reach = smooth((since - .25) / .6) * smooth((3 - since) / .5);
    const pump = Math.sin(clamp((since - .9) / 1.4) * Math.PI * 6) * .032;
    const meet = world(HANDSHAKE[0], HANDSHAKE[1] + pump, HANDSHAKE[2]);
    const ahead = meet.clone().sub(V(-.2, 1.38, 0)).setY(0).normalize();
    // The palms touch side by side: each wrist stays a palm's length back and half a palm to its own right.
    const wrist = meet.clone().addScaledVector(ahead, -.056).add(V(-ahead.z, 0, ahead.x).multiplyScalar(.018));
    hands[0] = { at: hands[0].at.lerp(wrist, reach), fingers: V(0, -1, .12).lerp(ahead, reach), thumb: V(.2, .1, 1).lerp(V(0, 1, .15), reach), curl: mix(.4, .95, smooth((since - .75) / .25) * smooth((2.75 - since) / .25)) };
  }

  arms.forEach(({ side, sleeve, arm, cuff, hand, curl }, i) => {
    const { at, fingers, thumb, curl: closed } = hands[i];
    const shoulder = V(side * .166, .434, -.004).applyMatrix4(upper.matrix);
    const raised = clamp((at.y - shoulder.y + .1) / .4);
    const { middle, end } = joint(shoulder, at, .285, .265, V(side * ((act === 'shake' && !i ? 1.5 : .45) + raised), -.5, -1 + raised * .8));
    const front = V(0, .3, 1);
    sleeve.bend(shoulder, middle, end, front);
    arm.bend(shoulder, middle, end.clone().add(end.clone().sub(middle).setLength(.035)), front);
    cuff.bend(shoulder, middle, end, front);
    const y = fingers.clone().normalize();
    const z = thumb.clone().addScaledVector(y, -thumb.dot(y)).normalize();
    hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    hand.position.copy(end);
    curl(closed);
    hand.updateMatrix();
  });

  const hold = (tool, i, offset, facing) => {
    tool.visible = true;
    tool.position.copy(V(...offset).applyMatrix4(arms[i].hand.matrix));
    tool.quaternion.copy(facing === 'hand' ? arms[i].hand.quaternion : facing === 'wall' ? root.quaternion.clone().invert() : new THREE.Quaternion());
  };
  if (act === 'search' && now.left < .85) { const tool = now.next === 'drill' ? tools.drill : tools.cloth; hold(tool, 0, [.02, .07, .02], 'body'); if (now.next === 'drill') tool.rotation.y = Math.PI; }
  if (!man.pack && (act === 'tools' || act === 'shake')) { hold(tools.box, 1, [0, .1, 0], 'body'); tools.box.rotation.x = swing * .12; }
  if (act === 'drill') hold(tools.drill, 0, [.02, .07, .02], 'wall');
  if (act === 'service') hold(tools.cloth, 0, [.03, .09, 0], 'wall');
  if (act === 'connect') { hold(tools.wrench, 1, [.02, .07, .06], 'hand'); tools.wrench.rotation.z += Math.sin(t * 7) * .3; }
  man.floorBox.position.set(now.x + (now.unit === 'indoor' ? -.52 : .62), .2, .8);
  man.floorBox.rotation.y = .9;
}

// ---- The units ----
function makeUnits() {
  const shell = matte('#fbfaf8', .28), grey = matte('#d9d6d2', .5), dark = matte('#17181c', .5), silver = matte('#c6ccd4', .3, { metalness: .7 });
  const glow = matte('#9aa39d', .4);

  const flap = box(.98, .012, .07, .005, shell, 0, -.155, .1);
  const indoor = group(box(1.14, .32, .23, .06, shell), box(1.02, .05, .05, .012, dark, 0, -.13, .095), flap, box(1.04, .006, .01, .002, grey, 0, .02, .113), box(.085, .028, .008, .003, dark, .44, -.06, .114), ball(.008, .008, .005, glow, .44, -.06, .119));

  const fan = group(...[0, 1, 2, 3, 4].map(i => {
    const blade = box(.075, .15, .008, .004, matte('#4a505c', .5), 0, .095, 0); blade.rotation.y = .5;
    const arm = group(blade); arm.rotation.z = i * 2 * Math.PI / 5; return arm;
  }), ball(.035, .035, .025, silver, 0, 0, .008));
  fan.position.set(-.15, .02, .115);
  const well = rod(.225, .02, dark, -.15, .02, .155); well.rotation.x = Math.PI / 2;
  fan.position.z = .172;
  const rings = [.06, .1, .14, .18, .222].map((r, i) => solid(new THREE.TorusGeometry(r, i === 4 ? .011 : .0035, 8, 48), i === 4 ? shell : silver, -.15, .02, .195));
  const spokes = [0, 1, 2, 3].map(i => { const s = rod(.0035, .44, silver, -.15, .02, .194); s.rotation.z = i * Math.PI / 4; return s; });
  const slots = [0, 1, 2, 3, 4, 5].map(i => box(.17, .014, .012, .005, grey, .28, .17 - i * .055, .162));
  const outdoor = group(box(.88, .58, .32, .035, shell), well, fan, ...rings, ...spokes, ...slots, box(.12, .05, .3, .01, dark, -.28, -.305, 0), box(.12, .05, .3, .01, dark, .28, -.305, 0));

  const water = new THREE.MeshPhysicalMaterial({ color: '#3fb4dc', roughness: .08, transparent: true, opacity: .86, clearcoat: 1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dff4fb', roughness: .05, transparent: true, opacity: .32, clearcoat: 1, depthWrite: false });
  const stream = solid(new THREE.CylinderGeometry(.006, .005, .16, 12), water, 0, -.2, .16);
  const filled = solid(new THREE.CylinderGeometry(.034, .029, .1, 24).translate(0, .05, 0), water, 0, -.345, .16);
  const cup = solid(new THREE.CylinderGeometry(.04, .032, .13, 24, 1, true), glass, 0, -.285, .16); cup.castShadow = false;
  const drop = ball(.03, .034, .012, matte('#ffffff', .3), 0, .2, .146), point = solid(new THREE.ConeGeometry(.026, .05, 20), matte('#ffffff', .3), 0, .238, .146); point.scale.z = .42;
  const purifier = group(box(.46, .86, .26, .045, shell), box(.38, .3, .03, .025, water, 0, .22, .125), drop, point, box(.36, .37, .02, .02, dark, 0, -.18, .123), box(.075, .05, .07, .012, matte('#c4161c', .4), 0, -.045, .155), box(.3, .02, .11, .008, grey, 0, -.355, .165), stream, cup, filled,
    ...[0, 1, 2].map(i => ball(.007, .007, .004, i ? matte('#7bc4dd', .3) : glow, -.03 + i * .03, .045, .13)));

  return { all: { indoor, outdoor, purifier }, flap, fan, stream, filled, glow };
}

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ink = canvas.getContext('2d');
  const shade = ink.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, 'rgba(255,255,255,.75)'); shade.addColorStop(1, 'rgba(255,255,255,0)');
  ink.fillStyle = shade;
  ink.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// Draws on the canvas. Nothing is painted behind the people, so the banner's own background shows through.
export async function createScene(canvas) {
  const prints = { back: await shirtLogo(true), front: await shirtLogo(false) };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(2); // drawn at double size on every screen, so the name on the shirts stays sharp
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const maker = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const surroundings = maker.fromScene(room, .04);
  scene.environment = surroundings.texture;
  scene.environmentIntensity = .3;
  room.dispose();
  maker.dispose();
  const sun = new THREE.DirectionalLight('#fff1e0', 2.9);
  sun.position.set(-.4, 4.4, 4.6);
  sun.target.position.set(2.6, .9, .3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -3.3, right: 3.3, top: 2, bottom: -2, near: 1, far: 11 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .015; sun.shadow.radius = 4;
  const edge = new THREE.DirectionalLight('#ffd0b0', 1.3);
  edge.position.set(6.5, 3.4, -1.5);
  edge.target.position.set(2.6, 1, .5);
  scene.add(sun, sun.target, edge, edge.target);

  // Only the shadows on the floor and the wall are visible.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.ShadowMaterial({ opacity: .34, color: '#2b0a08' }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(2.6, 0, 1.1);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 4), new THREE.ShadowMaterial({ opacity: .2, color: '#2b0a08' }));
  wall.position.set(2.6, 2, 0);
  floor.receiveShadow = wall.receiveShadow = true;
  scene.add(floor, wall);

  const { all: units, flap, fan, stream, filled, glow } = makeUnits();
  scene.add(...Object.values(units));
  const corners = [V(1.84, 1.9, .07), V(2.03, 1.9, .07), V(2.03, .42, .07), V(2.03, .42, .24), V(2.2, .42, .24)];
  const pipeCurve = new THREE.CurvePath();
  let last = corners[0];
  corners.slice(1, -1).forEach((corner, i) => {
    const enter = corner.clone().add(corners[i].clone().sub(corner).setLength(.075)), leave = corner.clone().add(corners[i + 2].clone().sub(corner).setLength(.075));
    pipeCurve.add(new THREE.LineCurve3(last, enter));
    pipeCurve.add(new THREE.QuadraticBezierCurve3(enter, corner, leave));
    last = leave;
  });
  pipeCurve.add(new THREE.LineCurve3(last, corners.at(-1)));
  const pipe = solid(new THREE.TubeGeometry(pipeCurve, 160, .02, 12), matte('#e9e4de', .6));
  scene.add(pipe);
  const dot = softDot();
  const air = Array.from({ length: 44 }, (_, i) => { const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false })); puff.userData.at = (i * .618) % 1; scene.add(puff); return puff; });

  const people = {
    ac: makeTechnician({ shirt: '#1747c4', dark: '#12307f', skin: '#a66a43', lips: '#8f4f3c', beard: true }, prints),
    water: makeTechnician({ shirt: '#0a7487', dark: '#0a4f5e', skin: '#8e5735', lips: '#7a4030', beard: false, bag: true }, prints),
  };
  Object.values(people).forEach(man => { man.root.add(...Object.values(man.tools)); scene.add(man.root, man.floorBox); if (man.pack) scene.add(man.pack.bag); });

  const camera = new THREE.PerspectiveCamera(17.4, 2, 1, 20);
  camera.position.set(1.9, 1.7, 8.6);
  camera.lookAt(2.66, 1.07, .4);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  return {
    resize,
    draw(t) {
      const now = sceneAt(t);
      const carrying = [now.ac, now.water].filter(p => p?.act === 'carry').map(p => p.unit);
      Object.entries(units).forEach(([name, unit]) => {
        unit.visible = now.mounted[name] || carrying.includes(name);
        unit.position.set(...PLACES[name]);
        unit.rotation.set(0, 0, 0);
      });
      pose(people.ac, now.ac, t, units);
      pose(people.water, now.water, t, units);
      pipe.visible = now.pipe > 0;
      pipe.geometry.setDrawRange(0, Math.floor(now.pipe * 160) * 12 * 6);
      const { indoor, outdoor, purifier } = now.running;
      glow.color.set(indoor ? '#27e07d' : '#9aa39d');
      flap.rotation.x = indoor ? .5 + Math.sin(t * 1.1) * .25 : 0;
      fan.rotation.z = outdoor ? -t * 9 : 0;
      const cycle = (t % 7) / 7;
      stream.visible = purifier && cycle < .62;
      filled.visible = purifier;
      filled.scale.y = Math.max(.02, cycle < .62 ? cycle / .62 : cycle < .88 ? 1 : 1 - (cycle - .88) / .12);
      air.forEach((puff, i) => {
        const age = (t * .42 + puff.userData.at) % 1;
        puff.visible = indoor;
        puff.position.set(PLACES.indoor[0] - .48 + ((i * .7549) % 1) * .96, 1.8 - age * .6, .26 + age * .32);
        puff.scale.set(.16 + age * .3, .3 + age * .35, 1);
        puff.material.opacity = Math.sin(age * Math.PI) * .1;
      });
      canvas.style.opacity = now.opacity.toFixed(2);
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse(part => {
        part.geometry?.dispose();
        part.material?.map?.dispose();
        part.material?.dispose();
      });
      surroundings.dispose();
      sun.dispose();
      renderer.dispose();
    },
  };
}
