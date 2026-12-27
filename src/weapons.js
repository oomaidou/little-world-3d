import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from './config.js';
import { mat } from './humanoid.js';

const boxGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.12);
boxGeo.userData.shared = true;
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
cylGeo.userData.shared = true;
const torusGeo = new THREE.TorusGeometry(1, 0.14, 5, 16);
torusGeo.userData.shared = true;

function add(parent, geo, material, pos, scale, rot) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export function buildWeaponModel(id) {
  const def = WEAPONS[id];
  const g = new THREE.Group();
  g.name = `weapon-${id}`;
  const dark = mat(0x262b2b, .55, .25);
  const mid = mat(0x4b4f4d, .58, .22);
  const wood = mat(0xa77445, .8);
  const accent = mat(def.accent || 0x9b7b45, .5, .1);
  const steel = mat(0xb5c0bc, .35, .65);
  let muzzleZ = .3;

  if (id === 'pistol') {
    add(g, boxGeo, dark, [0, 0, .06], [.075, .09, .32]);
    add(g, boxGeo, mid, [0, -.105, .01], [.07, .17, .095], [.22, 0, 0]);
    add(g, boxGeo, accent, [0, -.195, .04], [.055, .06, .1]);
    add(g, cylGeo, steel, [0, .005, .23], [.026, .13, .026], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, accent, [0, .055, -.06], [.035, .018, .06]);
    muzzleZ = .3;
  } else if (id === 'shotgun') {
    add(g, cylGeo, mid, [0, .02, .26], [.032, .64, .032], [Math.PI / 2, 0, 0]);
    add(g, cylGeo, steel, [0, -.015, .28], [.027, .6, .027], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, dark, [0, -.01, -.08], [.105, .15, .34]);
    add(g, boxGeo, wood, [0, -.07, -.29], [.09, .18, .26], [.18, 0, 0]);
    add(g, boxGeo, wood, [0, -.085, .1], [.11, .08, .24]);
    add(g, boxGeo, accent, [0, .015, .53], [.026, .02, .09]);
    muzzleZ = .6;
  } else if (id === 'ak47') {
    add(g, boxGeo, dark, [0, 0, .05], [.085, .12, .48]);
    add(g, cylGeo, mid, [0, .028, .36], [.025, .46, .025], [Math.PI / 2, 0, 0]);
    add(g, cylGeo, dark, [0, .028, .6], [.037, .09, .037], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, wood, [0, -.15, .05], [.073, .25, .105], [.2, 0, 0]);
    add(g, boxGeo, wood, [0, -.055, -.29], [.08, .13, .28], [.12, 0, 0]);
    add(g, boxGeo, accent, [0, .09, .05], [.045, .03, .16]);
    add(g, boxGeo, dark, [0, -.055, .22], [.06, .06, .18]);
    add(g, boxGeo, mid, [0, -.02, -.13], [.065, .15, .07], [-.25, 0, 0]);
    muzzleZ = .64;
  } else if (id === 'sniper') {
    add(g, boxGeo, mat(0x2b3d36, .55, .2), [0, 0, .08], [.09, .13, .6]);
    add(g, cylGeo, steel, [0, .03, .48], [.022, .72, .022], [Math.PI / 2, 0, 0]);
    add(g, cylGeo, dark, [0, .03, .8], [.04, .14, .04], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, dark, [0, -.07, -.26], [.085, .16, .32], [.08, 0, 0]);
    add(g, boxGeo, accent, [0, -.035, .02], [.085, .08, .3]);
    add(g, cylGeo, mat(0x151b1b, .4, .5), [0, .16, .08], [.055, .28, .055], [Math.PI / 2, 0, 0]);
    add(g, cylGeo, mat(0x93c6cf, .2, .1, 0x223344, .5), [0, .16, .225], [.045, .02, .045], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, dark, [-.002, .12, -.02], [.025, .06, .07]);
    add(g, boxGeo, dark, [0, -.12, .16], [.03, .11, .035]);
    muzzleZ = .86;
  } else if (id === 'molotov') {
    const glass = new THREE.MeshStandardMaterial({ color: 0x8fbf88, roughness: .25, metalness: .05, transparent: true, opacity: .65 });
    add(g, cylGeo, glass, [0, 0, .05], [.072, .22, .072]);
    add(g, cylGeo, glass, [0, .13, .05], [.038, .08, .038]);
    add(g, boxGeo, mat(0xe9d5b0, .9), [0, .21, .05], [.055, .12, .02], [.1, 0, 0]);
    add(g, torusGeo, mat(0xc6b7a0, .8), [0, .1, .05], [.075, .075, .075], [Math.PI / 2, 0, 0]);
    add(g, boxGeo, mat(0xe8b74c), [0, .035, .052], [.055, .08, .01]);
    muzzleZ = .2;
  } else if (id === 'smoke') {
    add(g, cylGeo, mat(0xa9b9b2, .55, .25), [0, 0, .04], [.07, .25, .07]);
    add(g, cylGeo, dark, [0, .14, .04], [.05, .04, .05]);
    add(g, boxGeo, accent, [0, .02, .04], [.075, .08, .078]);
    add(g, torusGeo, dark, [0, .12, .04], [.055, .055, .055], [Math.PI / 2, 0, 0]);
    muzzleZ = .12;
  } else if (id === 'cuffs') {
    const silver = steel;
    add(g, torusGeo, silver, [-.07, 0, .05], [.075, .075, .075], [Math.PI / 2, 0, .4]);
    add(g, torusGeo, silver, [.09, -.03, .05], [.075, .075, .075], [Math.PI / 2, 0, -.4]);
    add(g, cylGeo, silver, [.01, -.015, .05], [.012, .09, .012], [0, 0, 1.2]);
    add(g, boxGeo, accent, [0, -.095, .05], [.14, .04, .08]);
    muzzleZ = .1;
  } else if (id === 'rope') {
    const rope = mat(0xc8a66f, .95);
    for (let i = 0; i < 3; i++) {
      add(g, torusGeo, rope, [0, -.02 + i * .025, .05], [.09, .07, .07], [Math.PI / 2 + .12 * i, 0, .2 * i]);
    }
    add(g, boxGeo, rope, [.02, -.01, .07], [.12, .06, .05]);
    muzzleZ = .1;
  } else if (id === 'rod') {
    const rodMat = mat(0x9bc5b8, .45, .2);
    add(g, cylGeo, rodMat, [0, .1, .28], [.014, .75, .014], [Math.PI / 2 - .2, 0, 0]);
    add(g, cylGeo, dark, [0, -.02, -.02], [.038, .28, .038], [Math.PI / 2, 0, 0]);
    add(g, cylGeo, accent, [0, -.02, -.08], [.06, .04, .06], [Math.PI / 2, 0, 0]);
    add(g, torusGeo, steel, [0, .03, -.06], [.06, .06, .06], [0, Math.PI / 2, 0]);
    add(g, boxGeo, dark, [0, -.05, -.23], [.04, .07, .05]);
    muzzleZ = .66;
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, .02, muzzleZ);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  g.userData.kind = def.kind;
  return g;
}

export function buildPhoneDrop(color = 0x25282b) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(boxGeo, mat(color, .4, .3));
  body.scale.set(.08, .16, .018);
  body.castShadow = true;
  g.add(body);
  const screen = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color: 0xbde4ff }));
  screen.scale.set(.067, .135, .02);
  screen.position.z = .006;
  g.add(screen);
  g.userData.screen = screen;
  return g;
}

export function buildCoinMesh() {
  const g = new THREE.Group();
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, .2, 18),
    new THREE.MeshStandardMaterial({ color: 0xf3c62e, roughness: .3, metalness: .55, emissive: 0x3a2a00, emissiveIntensity: .2 }),
  );
  coin.scale.set(.1, .1, .1);
  coin.rotation.x = Math.PI / 2;
  coin.castShadow = true;
  g.add(coin);
  return g;
}
