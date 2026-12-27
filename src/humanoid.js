import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  TAU, clamp, damp, lerp, rand, choose, chance, makeCanvas, canvasTexture, shadeHex,
} from './utils.js';
import {
  SKIN_TONES, HAIR_COLORS, SHIRT_COLORS, PANTS_COLORS, SHOE_COLORS,
  FIRST_NAMES_F, FIRST_NAMES_M, JOBS_F, JOBS_M,
} from './config.js';

const matCache = new Map();
export function mat(color, roughness = .82, metalness = 0, emissive = 0, emissiveIntensity = 0) {
  const key = `${color}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness, metalness, emissive, emissiveIntensity,
    }));
  }
  return matCache.get(key);
}

const geoCache = new Map();
function cachedGeo(key, make) {
  if (!geoCache.has(key)) {
    const g = make();
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
const GEO = {
  soft: cachedGeo('soft', () => new RoundedBoxGeometry(1, 1, 1, 3, 0.17)),
  softTorso: cachedGeo('softTorso', () => new RoundedBoxGeometry(1, 1, 1, 4, 0.28)),
  softThin: cachedGeo('softThin', () => new RoundedBoxGeometry(1, 1, 1, 2, 0.1)),
  hard: cachedGeo('hard', () => new RoundedBoxGeometry(1, 1, 1, 2, 0.05)),
  capsule: cachedGeo('capsule', () => new THREE.CapsuleGeometry(0.5, 1, 4, 10)),
  sphere: cachedGeo('sphere', () => new THREE.SphereGeometry(1, 16, 11)),
  sphereLow: cachedGeo('sphereLow', () => new THREE.SphereGeometry(1, 10, 7)),
  hairCap: cachedGeo('hairCap', () => new THREE.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI * 0.48)),
  hatDome: cachedGeo('hatDome', () => new THREE.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI * 0.55)),
  cyl: cachedGeo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10)),
  cyl8: cachedGeo('cyl8', () => new THREE.CylinderGeometry(1, 1, 1, 8)),
  cone: cachedGeo('cone', () => new THREE.ConeGeometry(1, 1, 10)),
  torus: cachedGeo('torus', () => new THREE.TorusGeometry(1, 0.14, 4, 14)),
  plane: cachedGeo('plane', () => new THREE.PlaneGeometry(1, 1)),
};

function part(parent, geo, material, position, scale, rotation) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function groupAt(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function makeFace(style) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const female = style.gender === 'female';
  const hairHex = '#' + new THREE.Color(style.hairColor).getHexString();
  const eye = style.eyeColor || '#57402d';
  const ink = '#27211d';
  ctx.clearRect(0, 0, 256, 256);

  const ex = female ? 76 : 80;
  const ey = 119;
  const ry = female ? 18 : 16;
  const rx = female ? 15 : 13;
  // eye whites
  for (const sx of [-1, 1]) {
    const cx = 128 + sx * ex;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, ey, rx + 2, ry + 2, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255,250,241,.96)';
    ctx.fill();
    // iris
    ctx.beginPath();
    ctx.ellipse(cx, ey + 1, rx * .82, ry * .9, 0, 0, TAU);
    ctx.fillStyle = eye;
    ctx.fill();
    // pupil
    ctx.beginPath();
    ctx.ellipse(cx, ey + 2, rx * .46, ry * .6, 0, 0, TAU);
    ctx.fillStyle = ink;
    ctx.fill();
    // highlight
    ctx.beginPath();
    ctx.arc(cx - rx * .3, ey - ry * .32, rx * .24, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fill();
    // upper lash
    ctx.strokeStyle = ink;
    ctx.lineWidth = female ? 3.4 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, ey, rx + 2, ry + 2, 0, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();
    if (female) {
      ctx.lineWidth = 2.2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * rx * .55, ey - ry * .92);
        ctx.lineTo(cx + i * rx * .7 + (i === 0 ? 0 : sx * 4), ey - ry - 7);
        ctx.stroke();
      }
      // smoky eyeshadow
      const eg = ctx.createLinearGradient(0, ey - ry - 8, 0, ey + 2);
      eg.addColorStop(0, 'rgba(88,51,47,.18)');
      eg.addColorStop(1, 'rgba(88,51,47,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.ellipse(cx, ey - ry * .55, rx + 6, ry * .75, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // brows
  ctx.strokeStyle = '#' + new THREE.Color(style.hairColor).multiplyScalar(.62).getHexString();
  ctx.lineWidth = female ? 4.2 : 5.2;
  ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    const cx = 128 + sx * ex;
    ctx.beginPath();
    ctx.moveTo(cx - (female ? 17 : 20), ey - 32);
    ctx.quadraticCurveTo(cx, ey - (female ? 40 : 38), cx + (female ? 17 : 20), ey - 29);
    ctx.stroke();
  }

  // lashes/brow highlight
  // nose
  ctx.strokeStyle = 'rgba(88,51,35,.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(128, 139);
  ctx.quadraticCurveTo(130, 147, 124, 148);
  ctx.stroke();

  // mouth
  ctx.strokeStyle = female ? '#9f3f49' : '#713b36';
  ctx.fillStyle = female ? 'rgba(194,89,96,.42)' : 'rgba(142,73,62,.18)';
  ctx.lineWidth = female ? 3.4 : 2.8;
  ctx.lineCap = 'round';
  const smile = style.mood === 'smirk' ? 1 : 0;
  ctx.beginPath();
  if (female) {
    ctx.moveTo(108, 168);
    ctx.quadraticCurveTo(128, 183 + smile * 2, 148, 168);
    ctx.quadraticCurveTo(128, 174, 108, 168);
  } else {
    ctx.moveTo(113, 171);
    ctx.quadraticCurveTo(128, 179 + smile * 2, 143, 170);
  }
  ctx.fill();
  ctx.stroke();

  // blush
  for (const sx of [-1, 1]) {
    const grd = ctx.createRadialGradient(128 + sx * 83, 155, 1, 128 + sx * 83, 155, 22);
    grd.addColorStop(0, 'rgba(217,126,113,.28)');
    grd.addColorStop(1, 'rgba(217,126,113,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(128 + sx * 83, 155, 22, 0, TAU);
    ctx.fill();
  }
  if (style.freckles) {
    ctx.fillStyle = 'rgba(139,83,55,.38)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(128 + (i % 2 ? 1 : -1) * rand(72, 95), 148 + rand(-5, 7), rand(1.1, 2), 0, TAU);
      ctx.fill();
    }
  }
  const tex = canvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.userData.unique = true;
  return m;
}

function addHair(headGroup, style, headScale) {
  const hairMat = mat(style.hairColor, .78);
  const styleName = style.hairStyle;
  const cap = new THREE.Mesh(GEO.hairCap, hairMat);
  cap.scale.set(headScale[0] * 1.055, headScale[1] * 1.075, headScale[2] * 1.06);
  cap.position.y = 0.005;
  cap.castShadow = true;
  headGroup.add(cap);

  // hair volume sits above the brow line so the face stays readable
  if (styleName === 'quiff') {
    part(headGroup, GEO.sphereLow, hairMat, [0.02, 0.205, 0.055], [0.22, 0.095, 0.16], [-0.18, 0, 0.22]);
    part(headGroup, GEO.sphereLow, hairMat, [-0.08, 0.165, 0.11], [0.15, 0.07, 0.1], [0, 0, -0.16]);
  }
  if (styleName === 'side') {
    part(headGroup, GEO.sphereLow, hairMat, [-0.06, 0.16, 0.105], [0.2, 0.085, 0.14], [0.08, 0, -0.2]);
    part(headGroup, GEO.sphereLow, hairMat, [-0.17, 0.07, 0.03], [0.075, 0.16, 0.14], [0, 0, 0.2]);
  }
  if (styleName === 'bob') {
    part(headGroup, GEO.soft, hairMat, [0, -0.08, -0.09], [0.37, 0.3, 0.21], [0, 0, 0]);
    for (const sx of [-1, 1]) part(headGroup, GEO.soft, hairMat, [sx * 0.185, -0.11, -0.015], [0.065, 0.31, 0.16], [0, 0, sx * 0.05]);
    part(headGroup, GEO.sphereLow, hairMat, [-0.025, 0.16, 0.11], [0.21, 0.075, 0.13], [0.08, 0, -0.1]);
  }
  if (styleName === 'short') {
    // a clean hairline; no shelf-like fringe
    part(headGroup, GEO.sphereLow, hairMat, [0, 0.18, 0.04], [0.21, 0.07, 0.18], [-0.08, 0, 0]);
  }
  if (styleName === 'long' || styleName === 'ponytail' || styleName === 'bun') {
    part(headGroup, GEO.soft, hairMat, [0, -0.16, -0.1], [0.35, 0.44, 0.19], [0.04, 0, 0]);
    for (const sx of [-1, 1]) {
      part(headGroup, GEO.soft, hairMat, [sx * 0.19, -0.12, -0.025], [0.06, 0.33, 0.14], [0, 0, sx * 0.04]);
    }
    part(headGroup, GEO.sphereLow, hairMat, [-0.06, 0.13, 0.142], [0.2, 0.07, 0.11], [0.05, 0, -0.22]);
    part(headGroup, GEO.sphereLow, hairMat, [0.09, 0.125, 0.135], [0.155, 0.055, 0.1], [0.03, 0, 0.18]);
  }
  if (styleName === 'ponytail') {
    const tail = new THREE.Mesh(GEO.soft, hairMat);
    tail.position.set(0, -0.04, -0.25);
    tail.scale.set(0.11, 0.38, 0.12);
    tail.rotation.x = -0.3;
    tail.castShadow = true;
    headGroup.add(tail);
    const tieMat = mat(style.hairTie || 0xf3cf62);
    part(headGroup, GEO.torus, tieMat, [0, 0.037, -0.19], [0.075, 0.075, 0.075], [Math.PI / 2, 0, 0]);
  }
  if (styleName === 'bun') {
    part(headGroup, GEO.sphere, hairMat, [0, 0.24, -0.06], [0.13, 0.12, 0.13]);
  }
  if (styleName === 'curly') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const r = i % 3 === 0 ? 0.14 : 0.17;
      const z = Math.sin(a) * r * .62 - .045;
      part(headGroup, GEO.sphereLow, hairMat, [Math.cos(a) * r, 0.12 + Math.sin(i * 2) * 0.035, z], [0.1, 0.08, 0.1]);
    }
    part(headGroup, GEO.sphereLow, hairMat, [-0.06, 0.165, 0.095], [0.17, 0.07, 0.1], [0.06, 0, -0.2]);
  }

  // cute ribbon for some of the girls
  if (style.gender === 'female' && style.hat === 'none' && !style.headphones && chance(.52)) {
    const ribbonMat = mat(choose([0xff8fab, 0xffd166, 0x9ad8f5, 0xc7a7f0, 0xf59bb6]), .7);
    const ribbon = new THREE.Group();
    ribbon.position.set(0.17, 0.14, -0.015);
    ribbon.rotation.set(.1, .2, .3);
    headGroup.add(ribbon);
    const wingGeo = GEO.cone;
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, ribbonMat);
      wing.scale.set(.075, .18, .035);
      wing.rotation.z = sx * 1.2;
      wing.position.x = sx * .065;
      wing.castShadow = true;
      ribbon.add(wing);
    }
    part(ribbon, GEO.sphereLow, mat(0xffe6a8), [0, 0, 0], [.035, .042, .035]);
    part(ribbon, GEO.hard, ribbonMat, [0, -.1, 0], [.035, .13, .01], [0, 0, .18]);
  }

  // hats / accessories
  if (style.hat === 'hardhat') {
    const hMat = mat(style.hatColor || 0xf3c63c, .6);
    const dome = new THREE.Mesh(GEO.hatDome, hMat);
    dome.scale.set(0.225, 0.16, 0.22);
    dome.position.y = 0.135;
    dome.castShadow = true;
    headGroup.add(dome);
    const brim = new THREE.Mesh(GEO.cyl, hMat);
    brim.scale.set(0.26, 0.022, 0.255);
    brim.position.y = 0.14;
    brim.castShadow = true;
    headGroup.add(brim);
    part(headGroup, GEO.soft, hMat, [0, 0.19, 0.02], [0.065, 0.04, 0.27]);
  } else if (style.hat === 'cap') {
    const hMat = mat(style.hatColor || 0x334455, .8);
    const dome = new THREE.Mesh(GEO.hatDome, hMat);
    dome.scale.set(0.226, 0.12, 0.22);
    dome.position.y = 0.155;
    dome.castShadow = true;
    headGroup.add(dome);
    const brim = new THREE.Mesh(GEO.soft, hMat);
    brim.scale.set(0.22, 0.028, 0.14);
    brim.position.set(0, 0.145, 0.17);
    brim.castShadow = true;
    headGroup.add(brim);
  } else if (style.hat === 'beanie') {
    const hMat = mat(style.hatColor || 0xe1a56d, .9);
    const dome = new THREE.Mesh(GEO.hatDome, hMat);
    dome.scale.set(0.225, 0.16, 0.222);
    dome.position.y = 0.15;
    headGroup.add(dome);
    const rim = new THREE.Mesh(GEO.cyl, hMat);
    rim.scale.set(0.218, 0.05, 0.214);
    rim.position.y = 0.155;
    rim.castShadow = true;
    headGroup.add(rim);
  } else if (style.hat === 'bucket') {
    const hMat = mat(style.hatColor || 0xe6d7a8, .88);
    const dome = new THREE.Mesh(GEO.hatDome, hMat);
    dome.scale.set(0.23, 0.13, 0.22);
    dome.position.y = 0.145;
    headGroup.add(dome);
    const brim = new THREE.Mesh(GEO.cyl, hMat);
    brim.scale.set(0.31, 0.022, 0.29);
    brim.position.y = 0.135;
    headGroup.add(brim);
  }
  if (style.glasses) {
    const gm = mat(0x292b2c, .5);
    for (const sx of [-1, 1]) part(headGroup, GEO.torus, gm, [sx * 0.085, -0.005, 0.208], [0.065, 0.055, 0.08]);
    part(headGroup, GEO.hard, gm, [0, -0.005, 0.21], [0.04, 0.008, 0.008]);
  }
  if (style.headphones) {
    const hm = mat(style.accent || 0x5e7d88, .6);
    part(headGroup, GEO.torus, hm, [0, 0.04, 0], [0.225, 0.225, 0.225], [0, Math.PI / 2, 0]);
    for (const sx of [-1, 1]) part(headGroup, GEO.cyl, hm, [sx * 0.205, -0.02, 0], [0.055, 0.07, 0.055], [0, 0, Math.PI / 2]);
  }
  if (style.earrings) {
    const em = mat(0xf2c345, .3, .65);
    for (const sx of [-1, 1]) part(headGroup, GEO.torus, em, [sx * 0.2, -0.08, 0], [0.035, 0.035, 0.035], [0, Math.PI / 2, 0]);
  }
}

function addOutfit(avatar, style) {
  const female = style.gender === 'female';
  const skin = mat(style.skin);
  const shirt = mat(style.shirt);
  const pants = mat(style.pants);
  const shoe = mat(style.shoes);
  const accent = mat(style.accent || shadeHex(style.shirt, -.25));
  const torsoW = female ? 0.385 : 0.43;
  const torsoD = female ? 0.23 : 0.25;
  const t = avatar.torso;
  // body upper
  avatar.bodyMesh = part(t, GEO.softTorso, shirt, [0, 0.25, 0], [torsoW, 0.48, torsoD]);
  // shoulder details / jacket
  if (style.jacket) {
    // shoulder yokes and a thin zip instead of a full dark vest
    part(t, GEO.soft, accent, [-torsoW * .3, .415, 0], [torsoW * .42, .105, torsoD + .03]);
    part(t, GEO.soft, accent, [torsoW * .3, .415, 0], [torsoW * .42, .105, torsoD + .03]);
    part(t, GEO.hard, accent, [0, .25, torsoD * .5 + .012], [0.018, .36, .01]);
    part(t, GEO.hard, mat(0xf0d365), [-.075, .39, torsoD / 2 + .018], [.045, .052, .012]);
    for (const sx of [-1, 1]) part(t, GEO.soft, accent, [sx * (torsoW / 2 + .015), .31, 0], [.06, .18, torsoD + .02]);
  }
  // collar / neckline
  part(t, GEO.soft, mat(style.collar || 0xf7f3e8), [0, 0.485, 0.02], [torsoW * .46, 0.035, torsoD * .84]);
  // belt
  part(t, GEO.soft, mat(style.belt || 0x3c3129), [0, 0.015, 0], [torsoW * .99, 0.045, torsoD * .99]);
  part(t, GEO.hard, mat(0xe8c351, .4, .5), [0, 0.015, torsoD * .5 + 0.01], [0.05, 0.035, 0.012]);
  // pockets / shirt details
  if (!style.jacket && chance(.7)) {
    part(t, GEO.hard, mat(style.collar || 0xf2ead8), [0, 0.35, torsoD * .5 + 0.005], [torsoW * .28, 0.035, 0.01]);
  }
  if (style.vest) {
    const vm = mat(style.vestColor || 0xf2b632, .7);
    part(t, GEO.soft, vm, [0, 0.27, torsoD / 2 + 0.018], [torsoW * .82, 0.4, 0.055]);
    part(t, GEO.soft, vm, [0, 0.27, -torsoD / 2 - 0.018], [torsoW * .82, 0.4, 0.055]);
    for (const sx of [-1, 1]) part(t, GEO.soft, mat(0xece6d4), [sx * torsoW * .31, 0.29, torsoD / 2 + 0.05], [0.045, 0.36, 0.012]);
  }
  // neck
  part(t, GEO.cyl, skin, [0, 0.515, 0], [0.072, 0.11, 0.072]);
  // hips / lower garment
  avatar.pelvis = part(avatar.motion, GEO.soft, pants, [0, 0.82, 0], [female ? 0.31 : 0.35, 0.19, 0.22]);
  if (style.skirt) {
    const sk = new THREE.Mesh(GEO.cyl, mat(style.skirtColor || style.pants));
    sk.scale.set(0.27, 0.22, 0.2);
    sk.position.set(0, 0.73, 0);
    sk.castShadow = true;
    avatar.motion.add(sk);
    avatar.skirtMesh = sk;
  }
  // arms
  for (const side of [-1, 1]) {
    const arm = side < 0 ? avatar.armL : avatar.armR;
    part(arm.shoulder, GEO.sphere, shirt, [0, 0, 0], [0.09, 0.085, 0.09]);
    const longSleeve = style.sleeve === 'long' || style.jacket;
    part(arm.upper, GEO.capsule, longSleeve ? shirt : (style.sleeveless ? skin : shirt), [0, -0.145, 0], [0.12, 0.15, 0.128]);
    part(arm.fore, GEO.capsule, longSleeve ? (style.jacket ? accent : shirt) : skin, [0, -0.135, 0], [0.098, 0.14, 0.1]);
    part(arm.hand, GEO.sphere, skin, [0, -0.03, 0.005], [0.063, 0.078, 0.06]);
    // wrist accessory
    if (style.bracelet) part(arm.fore, GEO.torus, mat(style.bracelet, .5, .2), [0, -0.245, 0], [0.08, 0.08, 0.08], [Math.PI / 2, 0, 0]);
  }
  // legs
  for (const side of [-1, 1]) {
    const leg = side < 0 ? avatar.legL : avatar.legR;
    let thighMat = pants;
    let shinMat = pants;
    if (style.legs === 'shorts' || style.legs === 'swim') { thighMat = pants; shinMat = skin; }
    if (style.legs === 'bare') { thighMat = skin; shinMat = skin; }
    if (style.skirt) { thighMat = skin; shinMat = skin; }
    part(leg.thigh, GEO.capsule, thighMat, [0, -0.17, 0], [female ? 0.135 : 0.15, 0.18, female ? 0.15 : 0.165]);
    if (style.legs === 'shorts' || style.legs === 'swim') part(leg.thigh, GEO.soft, pants, [0, -0.08, 0], [0.145, 0.16, 0.16]);
    part(leg.knee, GEO.capsule, shinMat, [0, -0.155, 0], [0.118, 0.155, 0.132]);
    part(leg.knee, GEO.soft, shoe, [0, -0.31, 0.045], [female ? 0.14 : 0.155, 0.1, 0.25]);
    if (style.socks) part(leg.knee, GEO.cyl, mat(style.socks), [0, -0.25, 0], [0.068, 0.08, 0.07]);
  }
  // backpack
  if (style.backpack) {
    const bm = mat(style.backpackColor || 0x4d5e53);
    part(t, GEO.soft, bm, [0, 0.23, -torsoD / 2 - 0.095], [torsoW * .74, 0.36, 0.18]);
    for (const sx of [-1, 1]) part(t, GEO.hard, bm, [sx * torsoW * .28, 0.28, torsoD / 2 + 0.008], [0.035, 0.42, 0.015]);
  }
  // lanyard
  if (style.lanyard) {
    const lm = mat(0x4f7ca0);
    part(t, GEO.hard, lm, [0, 0.33, torsoD / 2 + 0.022], [0.02, 0.24, 0.008]);
    part(t, GEO.hard, mat(0xf3ead2), [0, 0.22, torsoD / 2 + 0.03], [0.13, 0.16, 0.01], [0, 0, .04]);
  }
}

function addHead(avatar, style) {
  const headGroup = groupAt(avatar.torso, 0, 0.675, 0);
  avatar.head = headGroup;
  const skin = mat(style.skin);
  const headScale = [style.headScale?.[0] || 0.2, style.headScale?.[1] || 0.225, style.headScale?.[2] || 0.195];
  avatar.headScale = headScale;
  const headMesh = new THREE.Mesh(GEO.sphere, skin);
  headMesh.scale.set(...headScale);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);
  // ears
  for (const sx of [-1, 1]) part(headGroup, GEO.sphere, skin, [sx * (headScale[0] - 0.005), -0.015, -0.005], [0.038, 0.055, 0.032]);
  // face
  const faceMat = makeFace(style);
  const face = new THREE.Mesh(GEO.plane, faceMat);
  face.scale.set(headScale[0] * 1.48, headScale[1] * 1.46, 1);
  face.position.set(0, -0.008, headScale[2] + 0.002);
  face.renderOrder = 3;
  headGroup.add(face);
  avatar.faceMaterial = faceMat;
  addHair(headGroup, style, headScale);
  // small nose in 3D
  part(headGroup, GEO.sphereLow, skin, [0, -0.037, headScale[2] + 0.002], [0.016, 0.022, 0.019]);
  return headGroup;
}

function addPhoneProp(avatar, style) {
  if (!style.hasPhone) return;
  const g = new THREE.Group();
  g.position.set(0.18, 0.3, 0.36);
  g.rotation.set(-0.08, -0.25, 0.12);
  const caseMat = mat(style.phoneColor || 0x21252b, .4, .2);
  const body = new THREE.Mesh(GEO.hard, caseMat);
  body.scale.set(0.095, 0.18, 0.018);
  body.castShadow = true;
  g.add(body);
  const screen = new THREE.Mesh(GEO.hard, new THREE.MeshBasicMaterial({ color: style.phoneScreen || 0x9bd3ff }));
  screen.scale.set(0.081, 0.16, 0.02);
  screen.position.z = 0.004;
  g.add(screen);
  g.visible = false;
  avatar.torso.add(g);
  avatar.phoneProp = g;
}

function makeWeaponAnchor(avatar) {
  const anchor = new THREE.Group();
  // roughly at the forward-held right hand
  anchor.position.set(0.245, 0.28, 0.5);
  avatar.torso.add(anchor);
  avatar.weaponAnchor = anchor;
  return anchor;
}

export function makeHumanStyle(opts = {}) {
  const gender = opts.gender || (chance(.5) ? 'female' : 'male');
  const female = gender === 'female';
  const theme = opts.theme || 'meadow';
  const job = opts.job || (female ? choose(JOBS_F) : choose(JOBS_M));
  const name = opts.name || (female ? choose(FIRST_NAMES_F) : choose(FIRST_NAMES_M));
  const skin = choose(SKIN_TONES);
  let hairColor = choose(HAIR_COLORS);
  let hairStyles;
  if (female) hairStyles = ['long', 'long', 'bob', 'ponytail', 'bun', 'curly', 'short'];
  else hairStyles = ['short', 'short', 'quiff', 'side', 'curly'];
  const hairStyle = opts.hairStyle || choose(hairStyles);
  const hasPhone = opts.hasPhone ?? chance(.42);
  const style = {
    gender, name, job, theme, skin, hairColor, hairStyle, hasPhone,
    headScale: female ? [rand(.195, .205), rand(.218, .232), rand(.188, .2)] : [rand(.2, .216), rand(.222, .238), rand(.194, .207)],
    eyeColor: choose(['#513a2a', '#3b322b', '#4d5f3a', '#4a3427', '#364c5e', '#5b4334']),
    mood: chance(.2) ? 'smirk' : 'smile',
    freckles: chance(.16),
    shirt: choose(SHIRT_COLORS),
    pants: choose(PANTS_COLORS),
    shoes: choose(SHOE_COLORS),
    accent: choose([0xf2c74d, 0xd56d61, 0x4e827d, 0x7485b9, 0xd6d0c0, 0x2e3436]),
    hatColor: choose([0xf1c33d, 0x333c49, 0xc55d4a, 0x648369, 0xe9e0ca]),
    sleeve: female ? choose(['short', 'long', 'short']) : choose(['short', 'long', 'short']),
    legs: female ? choose(['long', 'shorts', 'long', 'skirt']) : choose(['long', 'shorts', 'long']),
    skirt: false,
    shoesStyle: 'sneaker',
    hat: 'none',
    glasses: chance(.2),
    headphones: chance(.16),
    earrings: female && chance(.24),
    bracelet: chance(.14) ? choose([0xeac44c, 0x9c5148, 0x6e9383]) : null,
    backpack: chance(.18),
    backpackColor: choose([0x4d5e53, 0x9a6b54, 0x6c7590, 0x3d4547]),
    phoneColor: choose([0x22262b, 0xc6b59b, 0x6e7e91, 0xd9d3c4]),
    phoneScreen: choose([0x9bd3ff, 0xffd5dc, 0xcff0d0]),
    lanyard: false,
    collar: choose([0xf4eddb, 0xffffff, 0xefe3ce, 0x333b36]),
  };
  if (style.legs === 'skirt') { style.skirt = true; style.legs = 'bare'; style.pants = choose([0x3d4f5f, 0x6b5a68, 0x8b7355, 0x343e4a]); }
  // avoid shirt/skin muddiness (a real concern with warm palettes)
  const skinC = new THREE.Color(style.skin);
  let shirtC = new THREE.Color(style.shirt);
  if (Math.abs(skinC.getHSL({ h: 0, s: 0, l: 0 }).l - shirtC.getHSL({ h: 0, s: 0, l: 0 }).l) < .15) {
    style.shirt = choose([0x293d4a, 0x7c4e52, 0x43634f, 0x5b5c75, 0xd3d5ca, 0x1f2933, 0x9a5c3f]);
  }
  if (theme === 'beach') {
    style.hat = chance(.38) ? (chance(.5) ? 'bucket' : 'cap') : 'none';
    style.legs = female ? choose(['shorts', 'swim', 'shorts']) : 'shorts';
    style.sleeve = choose(['short', 'none', 'short']);
    style.skirt = chance(.25);
    if (style.skirt) style.legs = 'bare';
    style.glasses = chance(.38);
  } else if (theme === 'construction') {
    style.hat = 'hardhat';
    style.vest = true;
    style.vestColor = choose([0xf2b632, 0xe86a43, 0xb9d35c]);
    style.legs = 'long';
    style.sleeve = 'short';
    style.pants = choose([0x3d4a55, 0x4b4a3d, 0x2e3946]);
    style.shirt = choose([0xb6c9d3, 0xd7d6c8, 0x8fa5b2]);
    style.shoes = 0x3a3127;
    style.lanyard = false;
  } else if (theme === 'backrooms') {
    style.hat = chance(.15) ? 'none' : 'none';
    style.legs = chance(.6) ? 'long' : 'shorts';
    style.sleeve = choose(['short', 'long']);
    style.shirt = choose([0xece7db, 0xd7d6cd, 0xb9c3c8, 0xd8c8b6]);
    style.pants = choose([0x52534a, 0x42464c, 0x6a6154]);
    style.lanyard = chance(.36);
    style.shoes = 0x2b2b28;
    style.glasses = chance(.3);
  } else if (theme === 'meadow') {
    style.hat = chance(.22) ? (chance(.5) ? 'bucket' : 'cap') : 'none';
    style.legs = female ? choose(['shorts', 'long', 'skirt', 'long']) : choose(['long', 'shorts', 'long']);
    if (style.legs === 'skirt') style.skirt = true;
    style.sleeve = choose(['short', 'long']);
    style.backpack = chance(.22);
  }
  if (style.skirt) style.legs = 'bare';
  if (style.hat === 'none' && theme === 'construction') style.hat = 'hardhat';
  style.name = name;
  style.job = job;
  style.hasPhone = hasPhone;
  return style;
}

export function makePlayerStyle() {
  return {
    gender: 'male', name: '你', job: '乐园园长', theme: 'player',
    skin: 0xf0c39f, hairColor: 0x231c18, hairStyle: 'quiff',
    headScale: [0.206, 0.234, 0.198],
    eyeColor: '#3f3127', mood: 'smirk', freckles: false,
    shirt: 0xe3b545, pants: 0x263640, shoes: 0xf6eedc,
    accent: 0x283a34, sleeve: 'long', legs: 'long', skirt: false,
    shoesStyle: 'sneaker', hat: 'none', glasses: false, headphones: false,
    earrings: false, bracelet: 0xf4cc50, backpack: true, backpackColor: 0xb94d3e,
    phoneColor: 0x25282b, phoneScreen: 0xb8e6ff, lanyard: false,
    collar: 0xf3e8d4, belt: 0x413126, jacket: true, hasPhone: false,
    vest: false, hairTie: 0xf4d64e, phone: false,
  };
}

export function buildAvatar(style, { player = false } = {}) {
  const group = new THREE.Group();
  const motion = new THREE.Group();
  group.add(motion);

  const torso = groupAt(motion, 0, 0.84, 0);
  const avatar = {
    group, motion, torso, style, isPlayer: player,
    armL: {}, armR: {}, legL: {}, legR: {},
    baseY: 0,
    pose: {},
  };

  // Legs first (behind pelvis)
  for (const [side, bag] of [[-1, avatar.legL], [1, avatar.legR]]) {
    const hip = groupAt(motion, side * (style.gender === 'female' ? 0.087 : 0.1), 0.82, 0);
    const knee = groupAt(hip, 0, -0.34, 0);
    bag.hip = hip;
    bag.knee = knee;
    bag.thigh = groupAt(hip, 0, 0, 0);
    bag.fore = groupAt(knee, 0, 0, 0);
  }
  // Arms
  for (const [side, bag] of [[-1, avatar.armL], [1, avatar.armR]]) {
    const shoulder = groupAt(torso, side * (style.gender === 'female' ? 0.215 : 0.245), 0.425, 0);
    const elbow = groupAt(shoulder, 0, -0.29, 0);
    bag.shoulder = shoulder;
    bag.elbow = elbow;
    bag.upper = shoulder;
    bag.fore = elbow;
    bag.hand = groupAt(elbow, 0, -0.26, 0);
  }
  addOutfit(avatar, style);
  addHead(avatar, style);
  addPhoneProp(avatar, style);
  makeWeaponAnchor(avatar);
  // little shadow blob under feet helps grounding
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .14, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.015;
  blob.scale.set(0.32, 0.22, 1);
  blob.renderOrder = 1;
  group.add(blob);
  avatar.shadowBlob = blob;
  group.userData.avatar = avatar;
  return avatar;
}

const joinSet = (o, k, v) => { o[k] = v; };

export function animateAvatar(avatar, state, dt, time, params = {}) {
  if (!avatar) return;
  const { armL, armR, legL, legR } = avatar;
  const speed = clamp(params.speed || 0, 0, 8);
  const run = speed > 3.4;
  const cycle = time * (run ? 8.5 : 5.2) + (params.phase || 0);
  const moving = speed > .15 && !params.stationary;
  const swing = Math.sin(cycle);
  const swing2 = Math.sin(cycle + Math.PI);
  const breathe = Math.sin(time * 1.65 + (params.phase || 0));
  let torsoX = 0, torsoZ = 0, headX = 0, headY = 0;
  let armLx = -.04, armLz = -.08, armLEx = -.12;
  let armRx = -.04, armRz = .08, armREx = -.12;
  let hipL = 0, hipR = 0, kneeL = 0, kneeR = 0;
  let bob = 0;
  let phoneVisible = false;

  if (params.freeze) {
    // pose is managed by external code (ragdoll)
    return;
  }

  switch (state) {
    case 'walk':
    case 'flee':
    case 'run': {
      const amp = run ? 1.0 : .6;
      const step = state === 'flee' ? (run ? 1.2 : .9) : (run ? 1.0 : .55);
      hipL = swing * step; hipR = swing2 * step;
      kneeL = Math.max(0, -swing) * (run ? 1.25 : .8) + .05;
      kneeR = Math.max(0, -swing2) * (run ? 1.25 : .8) + .05;
      armLx = -swing2 * (run ? .95 : .55) - .08; armRx = -swing * (run ? .95 : .55) - .08;
      armLz = -.12; armRz = .12;
      armLEx = -.25 - Math.max(0, -swing2) * .2; armREx = -.25 - Math.max(0, -swing) * .2;
      bob = Math.abs(Math.sin(cycle)) * (run ? .055 : .023);
      torsoX = run ? -.1 : -.015;
      headX = run ? .06 : 0;
      headY = Math.sin(cycle * .5) * .025;
      break;
    }
    case 'phone': {
      armLx = -.1; armLz = -.1; armLEx = -.3;
      armRx = -.78; armRz = .28; armREx = -1.72;
      headX = .16; headY = -.04;
      torsoX = .02;
      bob = breathe * .008;
      phoneVisible = true;
      break;
    }
    case 'scared': {
      armLz = -2.45; armRz = 2.45;
      armLx = -.3 + Math.sin(time * 17) * .045;
      armRx = -.3 + Math.cos(time * 15) * .04;
      armLEx = -.42; armREx = -.42;
      headY = Math.sin(time * 9) * .06;
      torsoX = .04;
      bob = Math.abs(Math.sin(time * 11)) * .008;
      hipL = -.08; hipR = .08; kneeL = .08; kneeR = .08;
      break;
    }
    case 'hurt': {
      const wob = Math.sin((params.hurtTime || 0) * 24);
      torsoX = .25 + wob * .05;
      torsoZ = .08;
      headX = .25;
      armRx = -.72; armRz = .42; armREx = -1.75;
      armLx = -.62; armLz = -.35; armLEx = -1.6;
      hipL = -.18; hipR = .12; kneeL = .25; kneeR = .05;
      bob = -.05;
      break;
    }
    case 'tied': {
      torsoX = .12; headX = .13; bob = -.22;
      hipL = -1.15; hipR = -1.15; kneeL = 1.55; kneeR = 1.55;
      armLx = .35; armLz = -.24; armLEx = -.75;
      armRx = .35; armRz = .24; armREx = -.75;
      torsoZ = Math.sin(time * 2.1) * .02;
      break;
    }
    case 'hooked': {
      const kick = Math.sin(time * 8.5 + (params.phase || 0));
      armLz = -2.72; armRz = 2.72;
      armLx = -.8 + kick * .35; armRx = .8 - kick * .35;
      armLEx = -.4; armREx = -.4;
      hipL = .5 + kick * .5; hipR = .5 - kick * .5;
      kneeL = .35 + Math.max(0, kick) * .5; kneeR = .45 - Math.min(0, kick) * .5;
      torsoZ = kick * .08; headY = Math.sin(time * 5) * .12;
      break;
    }
    case 'burn': {
      const flail = Math.sin(time * 21);
      armLz = -2.6 + flail * .25; armRz = 2.6 - flail * .25;
      armLx = -.3 + Math.cos(time * 17) * .4; armRx = -.3 - Math.cos(time * 17) * .4;
      armLEx = -.6; armREx = -.6;
      hipL = flail * .9; hipR = -flail * .9; kneeL = .2; kneeR = .2;
      torsoZ = flail * .12; headX = -.18;
      bob = Math.abs(flail) * .035;
      break;
    }
    case 'sink': {
      armLz = -2.35; armRz = 2.35; armLx = .1; armRx = .1;
      headX = -.15; torsoX = .06;
      hipL = .16; hipR = -.16; kneeL = .2; kneeR = .2;
      break;
    }
    case 'dead': {
      // Limbs stay loose; external motion handles fall.
      armLz = -.45; armRz = .45; armLx = -.7; armRx = -.55;
      armLEx = -.65; armREx = -.5;
      hipL = .2; hipR = -.15; kneeL = .35; kneeR = .2;
      headX = -.25;
      break;
    }
    case 'aim': {
      torsoX = -.02; headX = .01;
      armRx = -1.47; armRz = .12; armREx = -.2;
      armLx = -1.32; armLz = -.28; armLEx = -1.12;
      hipL = 0; hipR = 0;
      break;
    }
    case 'hold': {
      armRx = -.72; armRz = .15; armREx = -.52;
      armLx = -.55; armLz = -.15; armLEx = -.58;
      torsoX = .05;
      break;
    }
    case 'idle':
    default: {
      armLx = -.05 + breathe * .03; armRx = -.05 - breathe * .03;
      armLz = -.09; armRz = .09;
      armLEx = -.13; armREx = -.13;
      bob = breathe * .014;
      torsoX = breathe * .012;
      headY = Math.sin(time * .37 + (params.phase || 0)) * .07;
      headX = breathe * .012;
      hipL = .035; hipR = -.035; kneeL = .04; kneeR = .02;
      break;
    }
  }

  if (params.armed && !['tied', 'hooked', 'carried', 'dead', 'sinking', 'burning'].includes(state)) {
    // the player keeps both hands near the held item while moving
    armRx = -1.4; armRz = .12; armREx = -.22;
    armLx = -1.22; armLz = -.3; armLEx = -1.02;
    torsoX -= .03;
  }
  if (state === 'flee') {
    headY = Math.sin(time * 2.4) * .1;
  }
  if (params.lookYaw != null) headY += params.lookYaw;
  if (params.lookPitch != null) headX += params.lookPitch;
  if (params.aimPitch != null) headX += params.aimPitch;

  const smoothing = state === 'hurt' ? 20 : (state === 'burn' || state === 'hooked' ? 16 : 12);
  const d = (obj, axis, target, rate = smoothing) => {
    obj.rotation[axis] = damp(obj.rotation[axis], target, rate, dt);
  };
  d(armL.shoulder, 'x', armLx); d(armL.shoulder, 'z', armLz); d(armL.elbow, 'x', armLEx);
  d(armR.shoulder, 'x', armRx); d(armR.shoulder, 'z', armRz); d(armR.elbow, 'x', armREx);
  d(legL.hip, 'x', hipL, 13); d(legR.hip, 'x', hipR, 13);
  d(legL.knee, 'x', kneeL, 15); d(legR.knee, 'x', kneeR, 15);
  d(avatar.torso, 'x', torsoX, 9); d(avatar.torso, 'z', torsoZ, 9);
  d(avatar.head, 'x', headX, 10); d(avatar.head, 'y', headY, 8);
  avatar.motion.position.y = damp(avatar.motion.position.y, bob, 14, dt);
  if (avatar.phoneProp) avatar.phoneProp.visible = phoneVisible;
  if (avatar.skirtMesh) {
    avatar.skirtMesh.rotation.z = Math.sin(cycle * .5) * .012;
  }
}

export function setAvatarDeadPose(avatar) {
  if (!avatar) return;
  // abrupt but readable cartoon collapse
  avatar.motion.rotation.z = chance(.5) ? Math.PI / 2 : -Math.PI / 2;
  avatar.motion.rotation.x = 0;
  avatar.motion.position.y = 0.23;
  avatar.motion.position.x = 0;
  avatar.motion.position.z = 0;
  avatar.armL.shoulder.rotation.z = -0.55;
  avatar.armR.shoulder.rotation.z = 0.35;
  avatar.armL.shoulder.rotation.x = -0.4;
  avatar.armR.shoulder.rotation.x = 0.2;
  avatar.legL.hip.rotation.x = .2;
  avatar.legR.hip.rotation.x = -.15;
  avatar.legL.knee.rotation.x = .15;
  avatar.legR.knee.rotation.x = .28;
  avatar.head.rotation.x = -.1;
  if (avatar.phoneProp) avatar.phoneProp.visible = false;
}

export function makeBubbleSprite(text, { color = '#f7f1df', bg = '#20251b', maxWidth = 230, fontSize = 30 } = {}) {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);
  ctx.font = `700 ${fontSize}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  const words = [...text];
  const lines = [];
  let current = '';
  const limit = maxWidth;
  for (const ch of words) {
    const test = current + ch;
    if (ctx.measureText(test).width > limit && current) {
      lines.push(current);
      current = ch;
    } else current = test;
  }
  if (current) lines.push(current);
  const lineH = fontSize * 1.35;
  const boxH = 30 + lines.length * lineH;
  const boxW = Math.min(440, Math.max(100, ...lines.map(l => ctx.measureText(l).width + 50)));
  const x = (512 - boxW) / 2;
  const y = 28;
  ctx.fillStyle = bg;
  ctx.globalAlpha = .92;
  ctx.beginPath();
  const r = 22;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + boxW, y, x + boxW, y + boxH, r);
  ctx.arcTo(x + boxW, y + boxH, x, y + boxH, r);
  ctx.arcTo(x, y + boxH, x, y, r);
  ctx.arcTo(x, y, x + boxW, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(256 - 13, y + boxH - 2);
  ctx.lineTo(256 + 8, y + boxH + 22);
  ctx.lineTo(256 + 17, y + boxH - 2);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, 256, y + 24 + lineH * i + lineH * .38));
  const tex = canvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.unique = true;
  const matSprite = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  matSprite.userData.unique = true;
  const sprite = new THREE.Sprite(matSprite);
  sprite.scale.set(1.5, .75, 1);
  sprite.position.set(0, 1.95, 0);
  sprite.renderOrder = 12;
  return sprite;
}

export function disposeAvatar(avatar) {
  if (!avatar) return;
  const seen = new Set();
  avatar.group.traverse((o) => {
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (m.userData?.unique && !seen.has(m)) {
          seen.add(m);
          for (const k of ['map', 'emissiveMap', 'alphaMap']) {
            if (m[k] && !m[k].userData?.shared) m[k].dispose?.();
          }
          m.dispose?.();
        }
      }
    }
  });
  if (avatar.group.parent) avatar.group.parent.remove(avatar.group);
}

export function makePersonLabel(name, sub) {
  const c = makeCanvas(384, 96);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 384, 96);
  ctx.fillStyle = 'rgba(15,20,14,.74)';
  ctx.beginPath();
  ctx.roundRect(42, 11, 300, 65, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.15)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#f7f1df';
  ctx.font = '700 27px "PingFang SC", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, 192, 37);
  ctx.fillStyle = 'rgba(247,241,223,.5)';
  ctx.font = '400 17px "PingFang SC", sans-serif';
  ctx.fillText(sub, 192, 61);
  const tex = canvasTexture(c);
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true, depthWrite: false });
  const sprite = new THREE.Sprite(m);
  sprite.scale.set(1.28, .32, 1);
  sprite.position.y = 2.05;
  sprite.renderOrder = 9;
  return sprite;
}
