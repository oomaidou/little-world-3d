import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MAPS } from './config.js';
import {
  TAU, clamp, rand, choose, chance, smoothstep, makeCanvas, canvasTexture,
  roundRectPath, disposeObject3D, shadeHex,
} from './utils.js';

// ---------------------------------------------------------------- helpers
function createTexture(w, h, paint, repeat = 1) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  paint(ctx, w, h);
  const tex = canvasTexture(c, { repeat });
  return tex;
}

function noiseTexture(base, flecks, count = 1300, repeat = 18, size = 256) {
  return createTexture(size, size, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = flecks[(Math.random() * flecks.length) | 0];
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random() * 2 + .4;
      ctx.globalAlpha = .18 + Math.random() * .4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, repeat);
}

function drawingTexture(w, h, paint, repeat = 1) {
  return createTexture(w, h, paint, repeat);
}

function woodTexture(base = '#986a43', line = '#7e5433', repeat = 3) {
  return drawingTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = line;
      ctx.globalAlpha = .1 + Math.random() * .22;
      ctx.lineWidth = .6 + Math.random() * 2;
      ctx.beginPath();
      const y = Math.random() * h;
      ctx.moveTo(0, y);
      for (let x = 0; x < w; x += 18) ctx.lineTo(x, y + Math.sin(x * .04 + i) * 5 + Math.random() * 3);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = '#5c3e28';
      ctx.globalAlpha = .14;
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 5 + Math.random() * 10, 2 + Math.random() * 3, Math.random(), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, repeat);
}

function grassTexture() {
  return noiseTexture('#c7d6b3', ['#a7be8e', '#dae8c7', '#90aa79', '#e2e9cc'], 1600, 26);
}
function sandTexture() {
  return noiseTexture('#ead39e', ['#f4e2b9', '#d4b97e', '#f8edcb', '#c8ab72'], 1400, 24);
}
function dirtTexture() {
  return noiseTexture('#a99471', ['#8e7a58', '#bba982', '#7e6b4e', '#d1bc91'], 1300, 20);
}
function concreteTexture() {
  return noiseTexture('#a6a49a', ['#8d8b82', '#bbb9ae', '#77776f', '#c7c4b8'], 1500, 16);
}

function wallCanvas() {
  return drawingTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c7b466';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(102,87,39,.07)' : 'rgba(255,250,215,.08)';
      ctx.fillRect((i / 9) * w, 0, w / 20, h);
    }
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = `rgba(${80 + Math.random() * 30},${68 + Math.random() * 20},${30 + Math.random() * 18},${.025 + Math.random() * .07})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, Math.random() * h, 5 + Math.random() * 35, 3 + Math.random() * 22, Math.random() * 3, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(96,79,34,.13)';
    ctx.fillRect(0, h - 13, w, 13);
    ctx.fillRect(0, 0, w, 5);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(255,245,187,.08)';
      ctx.fillRect(Math.random() * w, 0, 1 + Math.random() * 3, h);
    }
  }, 1);
}

function carpetTexture() {
  return noiseTexture('#918150', ['#837343', '#a3935e', '#71633b', '#b3a36e'], 2200, 12);
}

function ceilingTexture() {
  return drawingTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b9ad7f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(77,68,37,.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo((i / 2) * w, 0); ctx.lineTo((i / 2) * w, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, (i / 2) * h); ctx.lineTo(w, (i / 2) * h); ctx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(80,69,35,.1)';
      ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 5, Math.random() * 5);
    }
  }, 5);
}

function signTexture(title, sub = '', bg = '#e5c66a', ink = '#342e1c', danger = false) {
  return createTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = danger ? '#d6593e' : bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = danger ? 'rgba(255,242,201,.65)' : 'rgba(66,51,23,.35)';
    ctx.lineWidth = 10;
    roundRectPath(ctx, 18, 18, w - 36, h - 36, 18);
    ctx.stroke();
    ctx.fillStyle = danger ? '#fff4d9' : ink;
    ctx.font = '900 76px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, sub ? 104 : 128);
    if (sub) {
      ctx.font = '500 30px "PingFang SC", sans-serif';
      ctx.globalAlpha = .72;
      ctx.fillText(sub, w / 2, 177);
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = 'rgba(60,45,20,.09)';
      ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 16, Math.random() * 4);
    }
  });
}

function rayAABB(origin, dir, minX, maxX, minY, maxY, minZ, maxZ) {
  let tmin = 0, tmax = Infinity;
  for (const [o, d, mn, mx] of [
    [origin.x, dir.x, minX, maxX], [origin.y, dir.y, minY, maxY], [origin.z, dir.z, minZ, maxZ],
  ]) {
    if (Math.abs(d) < 1e-8) {
      if (o < mn || o > mx) return Infinity;
    } else {
      let t1 = (mn - o) / d;
      let t2 = (mx - o) / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

function rayCylinder(origin, dir, cx, cz, radius, y0, y1) {
  const ox = origin.x - cx;
  const oz = origin.z - cz;
  const a = dir.x * dir.x + dir.z * dir.z;
  const b = 2 * (ox * dir.x + oz * dir.z);
  const c = ox * ox + oz * oz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0 || a < 1e-8) return Infinity;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  const yAt = (t) => origin.y + dir.y * t;
  if (t1 >= 0 && yAt(t1) >= y0 && yAt(t1) <= y1) return t1;
  if (t2 >= 0 && yAt(t2) >= y0 && yAt(t2) <= y1) return t2;
  return Infinity;
}

// ---------------------------------------------------------------- world
export class World {
  constructor(game, mapId) {
    this.game = game;
    this.scene = game.scene;
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.root = new THREE.Group();
    this.root.name = `world-${mapId}`;
    this.scene.add(this.root);
    this.colliders = [];
    this.hazards = [];
    this.interactables = [];
    this.npcSpawns = [];
    this.timers = [];
    this.liquidMats = [];
    this.flags = [];
    this.clouds = [];
    this.snakes = [];
    this.time = 0;
    this.spawn = { ...this.map.spawn };
    this.bounds = { minX: -62, maxX: 62, minZ: -62, maxZ: 62 };
    this.terrainHeight = () => 0;
    this.disposed = false;
    this.unit = {
      box: new RoundedBoxGeometry(1, 1, 1, 3, .1),
      boxHard: new RoundedBoxGeometry(1, 1, 1, 2, .035),
      sphere: new THREE.SphereGeometry(1, 16, 12),
      sphereLow: new THREE.SphereGeometry(1, 10, 8),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
      cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
      cone: new THREE.ConeGeometry(1, 1, 12),
      cone6: new THREE.ConeGeometry(1, 1, 6),
      torus: new THREE.TorusGeometry(1, .14, 6, 16),
      plane: new THREE.PlaneGeometry(1, 1),
    };
    this.materialCache = new Map();
    this._initScene();
    if (mapId === 'meadow') this.buildMeadow();
    else if (mapId === 'beach') this.buildBeach();
    else if (mapId === 'construction') this.buildConstruction();
    else this.buildBackrooms();
    this.applyMapAtmosphere();
    game.audio.setMap?.(mapId);
    game.audio.startAmbient(mapId);
  }

  mat(color, roughness = .86, opts = {}) {
    const key = opts.map
      ? `${color}|${roughness}|map:${opts.map.uuid}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side || 0}`
      : `${color}|${roughness}|${opts.metalness || 0}|${opts.emissive || 0}|${opts.emissiveIntensity || 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side || 0}|${opts.flatShading ? 1 : 0}`;
    if (!this.materialCache.has(key)) {
      const m = new THREE.MeshStandardMaterial({
        color, roughness, metalness: opts.metalness || 0,
        emissive: opts.emissive || 0, emissiveIntensity: opts.emissiveIntensity || 0,
        transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
        map: opts.map || null, side: opts.side || THREE.FrontSide,
        flatShading: !!opts.flatShading,
      });
      m.userData.unique = true;
      this.materialCache.set(key, m);
    }
    return this.materialCache.get(key);
  }

  addMesh(geo, material, pos, scale, rot, parent = this.root) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  box(w, h, d, color, x, y, z, opts = {}) {
    const m = this.addMesh(this.unit.box, opts.material || this.mat(color, opts.roughness ?? .87, opts),
      [x, y, z], [w, h, d], opts.rotation, opts.parent);
    if (!opts.noShadow) { m.castShadow = true; m.receiveShadow = true; }
    return m;
  }

  hardBox(w, h, d, color, x, y, z, opts = {}) {
    return this.addMesh(this.unit.boxHard, opts.material || this.mat(color, opts.roughness ?? .8, opts),
      [x, y, z], [w, h, d], opts.rotation, opts.parent);
  }

  sphere(r, color, x, y, z, opts = {}) {
    const m = this.addMesh(this.unit.sphere, opts.material || this.mat(color, opts.roughness ?? .88, opts),
      [x, y, z], [r * (opts.sx || 1), r * (opts.sy || 1), r * (opts.sz || 1)], opts.rotation, opts.parent);
    return m;
  }

  cyl(r, h, color, x, y, z, opts = {}) {
    return this.addMesh(this.unit.cyl, opts.material || this.mat(color, opts.roughness ?? .82, opts),
      [x, y, z], [r * (opts.sx || 1), h, r * (opts.sz || 1)], opts.rotation, opts.parent);
  }

  cone(r, h, color, x, y, z, opts = {}) {
    return this.addMesh(this.unit.cone, opts.material || this.mat(color, opts.roughness ?? .85, opts),
      [x, y, z], [r * (opts.sx || 1), h, r * (opts.sz || 1)], opts.rotation, opts.parent);
  }

  addBoxCollider(minX, maxX, minZ, maxZ, y0 = 0, y1 = 5) {
    this.colliders.push({ type: 'box', minX, maxX, minZ, maxZ, y0, y1 });
  }
  addCircleCollider(x, z, r, y0 = 0, y1 = 6) {
    this.colliders.push({ type: 'circle', x, z, r, y0, y1 });
  }

  heightAt(x, z) {
    return this.terrainHeight(x, z);
  }

  isBlocked(x, z, radius = .35) {
    const b = this.bounds;
    if (x < b.minX + radius || x > b.maxX - radius || z < b.minZ + radius || z > b.maxZ - radius) return true;
    for (const c of this.colliders) {
      if (c.type === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
      } else {
        if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
      }
    }
    return false;
  }

  moveActor(pos, dx, dz, radius = .3) {
    let moved = false;
    if (!this.isBlocked(pos.x + dx, pos.z, radius)) { pos.x += dx; moved = true; }
    if (!this.isBlocked(pos.x, pos.z + dz, radius)) { pos.z += dz; moved = true; }
    return moved;
  }

  groundAlongRay(origin, dir, maxDist = 150) {
    let lastT = 0;
    for (let t = .2; t < maxDist; t += .35) {
      const x = origin.x + dir.x * t;
      const y = origin.y + dir.y * t;
      const z = origin.z + dir.z * t;
      if (y < this.heightAt(x, z)) return t;
      lastT = t;
    }
    return Infinity;
  }

  raycastWorld(origin, dir, maxDist = 160) {
    let best = maxDist;
    let hit = null;
    for (const c of this.colliders) {
      let t = Infinity;
      if (c.type === 'box') {
        t = rayAABB(origin, dir, c.minX, c.maxX, c.y0, c.y1, c.minZ, c.maxZ);
      } else if (c.type === 'circle') {
        t = rayCylinder(origin, dir, c.x, c.z, c.r, c.y0, c.y1);
      }
      if (t > .05 && t < best) { best = t; hit = c; }
    }
    const gt = this.groundAlongRay(origin, dir, Math.min(best, maxDist));
    if (gt < best) {
      best = gt;
      hit = { type: 'ground' };
    }
    return { distance: best, point: origin.clone().addScaledVector(dir, best), collider: hit };
  }

  addHazard(hazard) {
    this.hazards.push(hazard);
    return hazard;
  }

  addInteractable(data) {
    this.interactables.push(data);
    return data;
  }

  addNpcSpawn(x, z, yaw = Math.PI) {
    this.npcSpawns.push({ x, z, yaw });
  }

  addSign(title, sub, x, z, yaw = 0, danger = false) {
    const y = this.heightAt(x, z);
    const postMat = this.mat(0x6b4b32, .9);
    this.cyl(.055, 1.8, 0x6b4b32, x - .65, y + .9, z, { parent: this.root });
    this.cyl(.055, 1.8, 0x6b4b32, x + .65, y + .9, z, { parent: this.root });
    const tex = signTexture(title, sub, danger ? '#d6593e' : '#e5c66a', '#342e1c', danger);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .8, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.65, .83), mat);
    sign.position.set(x, y + 1.65, z);
    sign.rotation.y = yaw;
    sign.castShadow = true;
    this.root.add(sign);
    return sign;
  }

  makeSky(top, middle, bottom) {
    const geo = new THREE.SphereGeometry(260, 32, 18);
    const sunDirs = {
      meadow: new THREE.Vector3(-.55, .62, -.55),
      beach: new THREE.Vector3(-.32, .12, -.94),
      construction: new THREE.Vector3(-.66, .7, -.28),
    };
    const sunColors = { meadow: 0xfff4d2, beach: 0xffd18d, construction: 0xfff7df };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(top) },
        uMid: { value: new THREE.Color(middle) },
        uBottom: { value: new THREE.Color(bottom) },
        uSunDir: { value: (sunDirs[this.mapId] || sunDirs.meadow).clone().normalize() },
        uSunColor: { value: new THREE.Color(sunColors[this.mapId] || 0xfff4d2) },
        uSunStrength: { value: this.mapId === 'beach' ? 1.4 : .9 },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunStrength;
        varying vec3 vP;
        void main(){
          float h = normalize(vP).y;
          vec3 c = h > 0.08 ? mix(uMid, uTop, smoothstep(0.08, 0.75, h)) : mix(uBottom, uMid, smoothstep(-0.22, 0.08, h));
          float sd = max(dot(normalize(vP), uSunDir), 0.0);
          c += uSunColor * pow(sd, 360.0) * uSunStrength * 2.4;
          c += uSunColor * pow(sd, 18.0) * uSunStrength * .1;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    mat.userData.unique = true;
    const sky = new THREE.Mesh(geo, mat);
    sky.name = 'sky';
    this.root.add(sky);
    return sky;
  }

  makeSun(pos, color = 0xfff0b0, size = 13, glow = true) {
    // A small, solid sun disk. Deliberately not a giant additive sprite:
    // large billboard glows can bloom into screen-space artifacts on some GPUs.
    const mat = new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);
    sun.scale.setScalar(size * .34);
    sun.position.copy(pos);
    this.root.add(sun);
    if (glow) {
      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(size * .7, 28),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .12, depthWrite: false, fog: false, toneMapped: false, blending: THREE.NormalBlending }),
      );
      halo.position.copy(pos);
      halo.lookAt(0, 0, 0);
      this.root.add(halo);
    }
    return sun;
  }

  makeClouds(count = 8, color = 0xffffff, minX = -60, maxX = 60, zRange = [-80, -35], y = 26) {
    const cloudMat = this.mat(color, 1, { transparent: true, opacity: .78, emissive: 0xffffff, emissiveIntensity: .05 });
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const n = 3 + ((Math.random() * 3) | 0);
      for (let j = 0; j < n; j++) {
        const m = this.addMesh(this.unit.sphere, cloudMat, [j * 2.8 - n * 1.3, Math.random() * .8, Math.random() * 1.5], [2.3 + Math.random() * 1.7, .7 + Math.random() * .6, 1.2 + Math.random() * 1.1], null, g);
        m.castShadow = false;
      }
      g.position.set(rand(minX, maxX), y + rand(-3, 6), rand(zRange[0], zRange[1]));
      g.userData.drift = rand(.15, .45);
      this.root.add(g);
      this.clouds.push(g);
    }
  }

  _initScene() {
    this.scene.fog = new THREE.FogExp2(this.map.fog, this.map.fogDensity);
    this.scene.background = new THREE.Color(this.map.sky[2]);
    this.makeSky(this.map.sky[0], this.map.sky[1], this.map.sky[2]);
    const isBack = this.mapId === 'backrooms';
    const hemi = new THREE.HemisphereLight(
      isBack ? 0xd7c36e : this.map.sky[1],
      isBack ? 0x4b3d1e : this.map.ground,
      isBack ? .7 : .72,
    );
    this.root.add(hemi);
    this.hemi = hemi;
    const sunColor = this.mapId === 'beach' ? 0xffd3a0 : this.mapId === 'construction' ? 0xfff2d2 : isBack ? 0xf8e7a0 : 0xfff4d7;
    const sun = new THREE.DirectionalLight(sunColor, isBack ? .3 : 1.35);
    sun.castShadow = !isBack;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 180;
    sun.shadow.bias = -.0007;
    sun.shadow.normalBias = .035;
    if (this.mapId === 'beach') sun.position.set(-55, 24, -80);
    else if (this.mapId === 'construction') sun.position.set(-35, 62, 28);
    else sun.position.set(-38, 58, -18);
    this.root.add(sun);
    this.root.add(sun.target);
    sun.target.position.set(0, 0, 0);
    this.sun = sun;
    if (isBack) this.root.add(new THREE.AmbientLight(0xd6c882, .55));
    if (this.mapId === 'meadow') {
      this.makeClouds(9, 0xfff8e6, -60, 60, [-80, -30], 27);
    } else if (this.mapId === 'beach') {
      this.makeClouds(7, 0xffe4cc, -60, 60, [-100, -42], 22);
    } else if (this.mapId === 'construction') {
      this.makeClouds(5, 0xe8e3d4, -50, 50, [-75, -35], 30);
    }
  }

  buildTerrain(opts) {
    const size = opts.size;
    const seg = opts.segments || 120;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color(opts.baseColor);
    const accent = new THREE.Color(opts.accentColor);
    const dark = new THREE.Color(opts.darkColor || opts.baseColor).lerp(new THREE.Color(0x000000), .18);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = opts.heightAt(x, z);
      pos.setY(i, y);
      const c = base.clone();
      const n = .5 + .5 * Math.sin(x * .37 + z * .21) * Math.cos(z * .29 - x * .13);
      c.lerp(accent, n * .25);
      c.lerp(dark, clamp((Math.abs(x) + Math.abs(z)) / size, 0, 1) * .25);
      if (opts.colorAt) {
        const custom = opts.colorAt(x, z, y);
        if (custom) c.copy(custom);
      }
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: opts.map, vertexColors: true, roughness: .97, metalness: 0,
    });
    material.userData.unique = true;
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.root.add(mesh);
    this.terrain = mesh;
    return mesh;
  }

  addGrass(count = 180, radius = 46, baseY = 0, color = 0x5e8c43) {
    const geo = new THREE.ConeGeometry(1, 1, 3);
    const mat = this.mat(color, .9);
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * radius;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = this.heightAt(x, z);
      dummy.position.set(x, y + .08, z);
      dummy.rotation.y = Math.random() * TAU;
      dummy.rotation.z = rand(-.25, .25);
      dummy.scale.set(rand(.035, .08), rand(.18, .46), rand(.035, .08));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.castShadow = false;
    inst.receiveShadow = true;
    this.root.add(inst);
    return inst;
  }

  makeTree(x, z, { scale = 1, kind = 'round', hue = null } = {}) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    const trunkColor = 0x725139;
    if (kind === 'pine') {
      this.cyl(.16 * scale, 3.1 * scale, trunkColor, 0, 1.55 * scale, 0, { parent: g });
      const leaf = hue == null ? choose([0x396047, 0x456b4d, 0x2f5140, 0x527a55]) : hue;
      for (let i = 0; i < 3; i++) {
        const c = this.addMesh(this.unit.cone, this.mat(leaf, .9), [0, (2.4 + i * 1.1) * scale, 0], [(1.4 - i * .3) * scale, 1.8 * scale, (1.4 - i * .3) * scale], [0, rand(0, TAU), 0], g);
        c.castShadow = true;
      }
    } else {
      this.cyl(.18 * scale, 2.7 * scale, trunkColor, 0, 1.35 * scale, 0, { parent: g });
      const leaf = hue == null ? choose([0x527d46, 0x5a884f, 0x476f41, 0x699456]) : hue;
      const lm = this.mat(leaf, .88);
      const clusters = [
        [0, 3.1, 0, 1.25], [-.7, 2.8, .15, .85], [.75, 2.9, .1, .8], [0, 3.8, 0, .9], [.2, 3.2, -.5, .7],
      ];
      for (const [ox, oy, oz, s] of clusters) {
        const m = this.addMesh(this.unit.sphereLow, lm, [ox * scale, oy * scale, oz * scale], [s * scale * 1.15, s * scale * .88, s * scale], [0, rand(0, TAU), 0], g);
        m.castShadow = true;
      }
    }
    g.rotation.y = Math.random() * TAU;
    g.scale.setScalar(scale);
    this.addCircleCollider(x, z, .35 * scale);
    return g;
  }

  makePalm(x, z, scale = 1) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    const trunkMat = this.mat(0x92714d, .95);
    for (let i = 0; i < 5; i++) {
      const seg = this.addMesh(this.unit.cyl, trunkMat, [Math.sin(i * .4) * .45, .45 + i * .72, -Math.cos(i * .4) * .12], [.16 - i * .013, .8, .16 - i * .013], [.06, 0, -.08], g);
      seg.castShadow = true;
    }
    const leafMat = this.mat(0x4d835e, .85);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + .2;
      const leaf = this.addMesh(this.unit.sphereLow, leafMat, [Math.cos(a) * 1.25, 4.15, Math.sin(a) * 1.25], [1.9, .1, .48], [0, 0, 0], g);
      leaf.rotation.y = -a;
      leaf.rotation.z = -.28;
      leaf.castShadow = true;
    }
    this.sphere(.16, 0x5c4227, .12, 3.9, .1, { parent: g });
    this.addCircleCollider(x, z, .42 * scale);
    g.scale.setScalar(scale);
  }

  makeCabin(x, z, rot = 0) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rot;
    this.root.add(g);
    const wood = woodTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xe0bd8f, roughness: .86 });
    const wallDark = new THREE.MeshStandardMaterial({ map: wood, color: 0xc89665, roughness: .9 });
    this.mat(0x986e49, .9, { map: wood });
    const W = 9, D = 7, H = 2.8;
    // floor
    this.box(W, .2, D, 0xa7835a, 0, .1, 0, { parent: g });
    // back & sides
    this.addMesh(this.unit.box, wallMat, [0, H / 2 + .2, -D / 2], [W, H, .22], null, g);
    this.addMesh(this.unit.box, wallMat, [-W / 2, H / 2 + .2, 0], [.22, H, D], null, g);
    this.addMesh(this.unit.box, wallMat, [W / 2, H / 2 + .2, 0], [.22, H, D], null, g);
    // front walls with door gap
    this.addMesh(this.unit.box, wallMat, [-W * .32, H / 2 + .2, D / 2], [W * .36, H, .22], null, g);
    this.addMesh(this.unit.box, wallMat, [W * .32, H / 2 + .2, D / 2], [W * .36, H, .22], null, g);
    this.addMesh(this.unit.box, wallMat, [0, 2.35, D / 2], [W * .28, .75, .22], null, g);
    // roof
    const roofMat = this.mat(0x704b3d, .9);
    const r1 = this.addMesh(this.unit.box, roofMat, [-W * .28, 3.3, 0], [W * .62, .18, D + 1.1], [0, 0, .36], g);
    const r2 = this.addMesh(this.unit.box, roofMat, [W * .28, 3.3, 0], [W * .62, .18, D + 1.1], [0, 0, -.36], g);
    r1.castShadow = true; r2.castShadow = true;
    // chimney / porch
    this.box(1.1, 2.1, 1.1, 0x8c6651, -2.2, 3.7, -1.2, { parent: g });
    this.box(W + 1.4, .18, 1.8, 0x775338, 0, 2.5, D / 2 + .9, { parent: g, rotation: [.08, 0, 0] });
    for (const sx of [-1, 1]) this.cyl(.07, 2.4, 0x6c4b34, sx * 3.1, 1.2, D / 2 + 1.5, { parent: g });
    // windows
    for (const sx of [-1, 1]) {
      this.box(1.45, 1.0, .06, 0xa6d3d7, sx * 2.15, 1.75, D / 2 + .15, { parent: g, material: this.mat(0x8fbac0, .32, { metalness: .15 }) });
      this.box(1.6, .09, .1, 0xf1ddbe, sx * 2.15, 2.28, D / 2 + .16, { parent: g });
      this.box(1.6, .09, .1, 0xf1ddbe, sx * 2.15, 1.22, D / 2 + .16, { parent: g });
    }
    // door
    this.box(.24, 1.95, 1.18, 0x6f4e36, -W * .14 + .2, 1.0, D / 2 + .02, { parent: g });
    this.addMesh(this.unit.sphere, this.mat(0xeac45e, .3, { metalness: .5 }), [-W * .14 - .15, 1.05, D / 2 + .13], [.055, .055, .055], null, g);
    // lantern
    this.box(.2, .32, .2, 0xffd673, W * .14, 2.1, D / 2 + .14, { parent: g, material: this.mat(0x5b5244, .6) });
    // colliders (entry gap center x -0.5?)
    const bx = x, bz = z;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const toWorld = (lx, lz) => [bx + lx * cos - lz * sin, bz + lx * sin + lz * cos];
    let [wx, wz] = toWorld(0, -D / 2);
    this.addBoxCollider(wx - W / 2, wx + W / 2, wz - .3, wz + .3);
    [wx, wz] = toWorld(-W / 2, 0);
    this.addBoxCollider(wx - .3, wx + .3, wz - D / 2, wz + D / 2);
    [wx, wz] = toWorld(W / 2, 0);
    this.addBoxCollider(wx - .3, wx + .3, wz - D / 2, wz + D / 2);
    [wx, wz] = toWorld(-W * .32, D / 2);
    this.addBoxCollider(wx - W * .18, wx + W * .18, wz - .3, wz + .3);
    [wx, wz] = toWorld(W * .32, D / 2);
    this.addBoxCollider(wx - W * .18, wx + W * .18, wz - .3, wz + .3);
    return g;
  }

  makeTent(x, z, color = 0xa55240, scale = 1) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    const cloth = this.mat(color, .94);
    const shade = this.mat(shadeHex(color, -.16), .94);
    const trim = this.mat(0xe7d6b8, .9);
    // cloth panels meet at the ridge, with a visible gap at the front
    const a = this.addMesh(this.unit.box, cloth, [0, .92, -.55], [2.05, .12, 1.45], [-.92, 0, 0], g);
    const b = this.addMesh(this.unit.box, shade, [0, .92, .55], [2.05, .12, 1.45], [.92, 0, 0], g);
    a.castShadow = b.castShadow = true;
    this.addMesh(this.unit.box, trim, [0, 1.62, .65], [2.15, .055, .05], [0, 0, 0], g);
    this.addMesh(this.unit.box, trim, [0, 1.62, -.65], [2.15, .055, .05], [0, 0, 0], g);
    this.box(.055, 1.62, .055, 0x604735, 1.0, .81, .67, { parent: g });
    this.box(.055, 1.62, .055, 0x604735, -1.0, .81, .67, { parent: g });
    this.box(2.12, .06, .06, 0x604735, 0, .05, 0, { parent: g });
    // front flaps, leaving a dark triangular opening
    const flapGeo = new THREE.BufferGeometry();
    flapGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      -1.02, 0.05, 0.68, -0.12, 0.05, 0.72, -0.12, 1.58, 0.68,
      0.12, 0.05, 0.72, 1.02, 0.05, 0.68, 0.12, 1.58, 0.68,
    ], 3));
    flapGeo.computeVertexNormals();
    const flaps = new THREE.Mesh(flapGeo, cloth);
    flaps.castShadow = true;
    g.add(flaps);
    const opening = this.addMesh(this.unit.softThin || this.unit.box, this.mat(0x2e261e, .98), [0, .7, .69], [.24, 1.28, .02], [0, 0, 0], g);
    // guy ropes and pegs
    for (const sx of [-1, 1]) {
      this.cyl(.012, 1.4, 0xcdbb96, sx * 1.15, .55, 1.65, { parent: g, rotation: [.7, 0, sx * -.5] });
    }
    g.scale.setScalar(scale);
    this.addCircleCollider(x, z, .9 * scale);
    this.npcSpawns.push({ x: x + 2.2, z, yaw: -Math.PI / 2 });
  }

  makeCampfire(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      this.addMesh(this.unit.sphereLow, this.mat(0x716d61, .95), [Math.cos(a) * .8, .1, Math.sin(a) * .8], [.22, .14, .2], null, g);
    }
    this.cyl(.09, 1.1, 0x614331, 0, .18, 0, { parent: g, rotation: [0, 0, Math.PI / 2], sx: 1.2 });
    this.cyl(.09, 1.1, 0x5b3f2e, 0, .18, 0, { parent: g, rotation: [0, Math.PI / 3, Math.PI / 2] });
    this.firePos = new THREE.Vector3(x, y + .26, z);
    const light = new THREE.PointLight(0xff8e3c, 1.0, 8, 2);
    light.position.set(x, y + 1.2, z);
    this.root.add(light);
    this.campfireLight = light;
    this.campfire = { x, z, y, timer: 0 };
    this.addCircleCollider(x, z, .9, 0, 1);
  }

  makePicnicTable(x, z, yaw = 0) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g);
    this.box(2.4, .14, 1.0, 0x9b7049, 0, .72, 0, { parent: g });
    this.box(.2, .7, .8, 0x705137, -1.0, .36, 0, { parent: g });
    this.box(.2, .7, .8, 0x705137, 1.0, .36, 0, { parent: g });
    this.box(1.7, .1, .32, 0xa4794f, 0, .43, .8, { parent: g });
    this.box(1.7, .1, .32, 0xa4794f, 0, .43, -.8, { parent: g });
    this.addBoxCollider(x - 1.2, x + 1.2, z - 1.1, z + 1.1, 0, 1);
  }

  makePool(x, z, w = 12, d = 8) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    // deck
    this.box(w + 4, .22, d + 4, 0xd8d2bf, 0, .08, 0, { parent: g });
    // coping
    this.box(w + .6, .18, d + .6, 0xe9dfca, 0, .2, 0, { parent: g });
    // water
    const waterMat = this.makeLiquidMaterial(['#4fb7c6', '#a8e6e4'], 1.4, .85);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = .19;
    water.receiveShadow = true;
    g.add(water);
    // tiles
    for (let i = -1; i <= 1; i++) this.box(w + .5, .01, .05, 0x80c7c9, 0, .21, i * d * .25, { parent: g });
    // ladder
    for (const sx of [-1, 1]) this.cyl(.035, .65, 0xc8d7d7, sx * .18, .45, d / 2 + .15, { parent: g });
    for (let i = 0; i < 3; i++) this.cyl(.025, .36, 0xc8d7d7, 0, .3 + i * .18, d / 2 + .15, { parent: g, rotation: [0, 0, Math.PI / 2] });
    // inflatable ring
    const ringMat = this.mat(0xffb1ac, .6);
    const ring = this.addMesh(this.unit.torus, ringMat, [w * .2, .25, -d * .12], [.58, .58, .58], [Math.PI / 2, 0, 0], g);
    ring.castShadow = true;
    // deck chairs
    this.makeLounger(x - w * .82, z - d * .8, .3);
    this.makeLounger(x - w * .82, z - d * .8 + 1.4, .3);
    const sign = this.addSign('泳池', '水深 1.8m · 请勿跳水', x + w / 2 + 3.2, z + d / 2 + 1.1, -.5);
    this.addHazard({
      type: 'pool', x, z, radius: Math.min(w, d) * .44, y: y + .2, label: '泳池',
      lethal: false, cooldown: 0, poolW: w, poolD: d,
    });
    this.poolCenter = new THREE.Vector3(x, y, z);
  }

  makeLounger(x, z, yaw = 0) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g);
    this.box(.75, .12, 1.9, 0xf4ead6, 0, .32, 0, { parent: g });
    this.box(.75, .12, .7, 0xf4ead6, 0, .52, -.58, { parent: g, rotation: [.45, 0, 0] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(.035, .35, 0x8a9a95, sx * .3, .17, sz * .75, { parent: g });
    // towel
    this.box(.65, .035, .6, choose([0xf28d80, 0x7fc5c1, 0xf1cf6c]), 0, .39, .35, { parent: g });
  }

  makeUmbrella(x, z, color = 0xe96d58, r = 2.2) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    this.cyl(.045, 2.7, 0x94744f, 0, 1.35, 0, { parent: g });
    const canopy = this.addMesh(this.unit.cone, this.mat(color, .75), [0, 2.8, 0], [r, .6, r], [0, .2, 0], g);
    canopy.castShadow = true;
    this.addMesh(this.unit.cone, this.mat(0xf8eedb, .8), [0, 2.8, 0], [r * .93, .52, r * .93], [0, .54, 0], g);
    this.addMesh(this.unit.cone, this.mat(color, .75), [0, 2.8, 0], [r * .7, .42, r * .7], [0, .2, 0], g);
    this.addCircleCollider(x, z, .17, 0, 1.8);
    this.makeLounger(x + 1.1, z + .8, -.4);
    this.makeLounger(x + 2.1, z + .7, -.4);
  }

  makeBeachHut(x, z, yaw = 0, signText = '椰风小馆') {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g);
    const wood = woodTexture('#a47b50', '#7e5c3b');
    const m = new THREE.MeshStandardMaterial({ map: wood, color: 0xf0cf9c, roughness: .9 });
    // stilts
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(.13, 1.1, 0x87633f, sx * 2.6, .55, sz * 1.8, { parent: g });
    // floor + walls
    this.box(6.4, .22, 4.6, 0xa4774b, 0, 1.12, 0, { parent: g });
    this.addMesh(this.unit.box, m, [0, 2.45, -2.15], [6.2, 2.5, .18], null, g);
    this.addMesh(this.unit.box, m, [-3.05, 2.45, 0], [.18, 2.5, 4.3], null, g);
    this.addMesh(this.unit.box, m, [3.05, 2.45, 0], [.18, 2.5, 4.3], null, g);
    // roof
    this.box(7.4, .22, 5.8, 0xb28b5b, 0, 3.8, 0, { parent: g, rotation: [0, 0, .04] });
    this.box(7.9, .35, 5.6, 0x6b8b68, 0, 4.12, 0, { parent: g, rotation: [0, 0, .04] });
    for (let i = 0; i < 12; i++) {
      this.addMesh(this.unit.cone, this.mat(choose([0x6c8a5c, 0x7d9968, 0x5c7851]), .95), [rand(-3.6, 3.6), 4.26, rand(-2.8, 2.8)], [.5, rand(.25, .7), .5], [0, rand(0, TAU), 0], g);
    }
    // bar counter
    this.box(5.2, .12, .8, 0xd3a05e, 0, 2.0, 1.35, { parent: g });
    this.box(.6, .95, 1.2, 0x8d6a42, 0, .8, 1.4, { parent: g });
    for (let i = 0; i < 3; i++) {
      this.addMesh(this.unit.cyl, this.mat(0x8e6b48, .9), [rand(-2, 2), 1.48, 1.55], [.28, .7, .28], null, g);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.addMesh(this.unit.cyl, this.mat(0x6d5238, .9), [sx * 2.4, 2.6, 1.8], [.07, 2.9, .07], null, g);
    // sign
    this.addSign(signText, 'COCONUT · ICE · SUNSET', x + 4.6, z + 2.8, -.25);
    this.addBoxCollider(x - 3.2, x + 3.2, z - 2.3, z + 2.3, 0, 4.2);
    this.addInteractable({
      type: 'beachBar', x: x + 1.6, z: z + 2.2, y, radius: 2.3, label: '摇一杯椰子水', sub: '免费的，喝不喝？',
      use: (game) => {
        game.fx.dust(new THREE.Vector3(x + 1.6, y + 1.2, z + 2.2), 8, 0xf6e5c9, 8);
        game.toast('椰子水：清甜，带一点海风的味道。', 'good', '🥥');
        game.audio.click();
      },
    });
  }

  makeLifeGuardTower(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); this.root.add(g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(.1, 3.1, 0x8d6944, sx * 1.05, 1.55, sz * 1.05, { parent: g });
    this.box(3.2, .2, 3.2, 0xb88d5d, 0, 3.15, 0, { parent: g });
    this.box(2.4, .65, 2.1, 0xeee1c7, 0, 3.48, 0, { parent: g });
    this.box(3.6, .16, 3.6, 0xc7554e, 0, 3.86, 0, { parent: g });
    this.sphere(.16, 0xf0d369, 0, 4.25, 0, { parent: g });
    this.box(.06, 2.5, .06, 0x8e714e, -.7, 1.4, 1.2, { parent: g, rotation: [0, 0, -.25] });
    this.addBoxCollider(x - 1.65, x + 1.65, z - 1.65, z + 1.65, 0, 3.9);
    this.addInteractable({
      type: 'lifeguard', x: x + .3, z: z + 1.9, y, radius: 2, label: '眺望海面', sub: '看看鲨鱼吃了吗',
      use: (game) => {
        game.toast('海里有一条很忙的鲨鱼。它刚刚又吃了一个小人。', 'good', '🦈');
        game.audio.splash();
      },
    });
  }


  makePathRibbon(points, width = 3.2, color = 0xb79a68) {
    const pts = points.map(([x, z]) => new THREE.Vector3(x, this.heightAt(x, z) + .025, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const steps = 54;
    const verts = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const nx = -tangent.z;
      const nz = tangent.x;
      const len = Math.hypot(nx, nz) || 1;
      const half = width / 2;
      for (const side of [-1, 1]) {
        const x = p.x + (nx / len) * half * side;
        const z = p.z + (nz / len) * half * side;
        verts.push(x, this.heightAt(x, z) + .028, z);
        uvs.push(side > 0 ? 1 : 0, t * 3.5);
      }
      if (i < steps) {
        const idx = i * 2;
        indices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const tex = dirtTexture();
    tex.repeat.set(2, 2);
    const mat = new THREE.MeshStandardMaterial({ map: tex, color, roughness: .98 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  addFlowers(count = 120, radius = 44) {
    const headGeo = new THREE.SphereGeometry(.033, 5, 4);
    const stemGeo = new THREE.CylinderGeometry(.012, .012, 1, 4);
    const headMat = new THREE.MeshStandardMaterial({ roughness: .8 });
    const stemMat = this.mat(0x5c7f43, .9);
    const heads = new THREE.InstancedMesh(headGeo, headMat, count);
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, count);
    heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    stems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const dummy = new THREE.Object3D();
    const colors = [new THREE.Color(0xf6d85a), new THREE.Color(0xfff3cf), new THREE.Color(0xf3a1b8), new THREE.Color(0xc8b1ea), new THREE.Color(0xf3b56b)];
    const sx = this.spawn?.x || 0, sz = this.spawn?.z || 0;
    let placed = 0, attempts = 0;
    while (placed < count && attempts < count * 3) {
      attempts++;
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * radius;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x - sx, z - sz) < 8.5) continue;
      if (this.getHazardAt(x, z)) continue;
      const y = this.heightAt(x, z);
      const h = rand(.16, .34);
      dummy.position.set(x, y + h * .5, z);
      dummy.rotation.set(0, rand(0, TAU), 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      stems.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(x, y + h + .01, z);
      dummy.scale.setScalar(rand(.7, 1.35));
      dummy.updateMatrix();
      heads.setMatrixAt(placed, dummy.matrix);
      heads.setColorAt(placed, choose(colors));
      placed++;
    }
    for (let i = placed; i < count; i++) { dummy.position.set(0, -100, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix); stems.setMatrixAt(i, dummy.matrix); }
    heads.instanceMatrix.needsUpdate = true; stems.instanceMatrix.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    stems.castShadow = false; heads.castShadow = false;
    this.root.add(stems, heads);
    return heads;
  }

  makeBush(x, z, s = 1, color = null) {
    const y = this.heightAt(x, z);
    const m = this.mat(color ?? choose([0x416a3f, 0x527c4c, 0x375d36, 0x638d56]), .92);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    for (let i = 0; i < 4; i++) {
      const b = this.addMesh(this.unit.sphereLow, m, [rand(-.5, .5) * s, rand(.2, .55) * s, rand(-.45, .45) * s], [rand(.35, .65) * s, rand(.3, .55) * s, rand(.3, .6) * s], [0, rand(0, TAU), 0], g);
      b.castShadow = true;
    }
    this.addCircleCollider(x, z, .45 * s);
  }

  addDistantMountains(colorA = 0x6b8060, colorB = 0x50634f) {
    const group = new THREE.Group();
    group.position.set(0, -2, -92);
    this.root.add(group);
    const data = [
      [-65, 0, 28, 12, colorB], [-34, 6, 24, 9, colorA], [2, -1, 34, 14, colorB],
      [36, 4, 26, 10, colorA], [72, -3, 32, 13, colorB],
    ];
    for (const [x, z, r, h, color] of data) {
      const mat = this.mat(color, 1);
      const m = this.addMesh(this.unit.cone, mat, [x, h * .5 - 2, z], [r, h, r * .8], [0, rand(0, TAU), 0], group);
      m.castShadow = false;
      m.receiveShadow = false;
      const m2 = this.addMesh(this.unit.cone, this.mat(shadeHex(color, -.12), 1), [x + r * .5, h * .36 - 2, z + 5], [r * .64, h * .72, r * .5], [0, rand(0, TAU), 0], group);
      m2.castShadow = false;
    }
    return group;
  }

  buildMeadow() {
    this.bounds = { minX: -61, maxX: 61, minZ: -61, maxZ: 54 };
    this.terrainHeight = (x, z) => {
      const r = Math.hypot(x, z);
      const edge = smoothstep(34, 62, r);
      const micro = .18 * Math.sin(x * .19 + 1.2) * Math.cos(z * .16 - .4) + .1 * Math.sin((x + z) * .27);
      const hill1 = 7.8 * Math.exp(-(((x + 43) ** 2) + ((z + 34) ** 2)) / 300);
      const hill2 = 3.2 * Math.exp(-(((x - 43) ** 2) + ((z - 30) ** 2)) / 430);
      const hill3 = 4.6 * Math.exp(-(((x - 38) ** 2) + ((z + 44) ** 2)) / 380);
      const far = smoothstep(-38, -57, z);
      const ridge = (3.8 + 2.4 * Math.sin(x * .07 + 1.2) + 1.7 * Math.cos(x * .11 - .3)) * far;
      return micro * smoothstep(18, 38, r) + (hill1 * edge + hill2 * edge + hill3 * edge) * .92 + ridge;
    };
    const tex = grassTexture();
    this.buildTerrain({
      size: 128, segments: 128, heightAt: this.terrainHeight, map: tex,
      baseColor: 0x78a956, accentColor: 0x91bc67, darkColor: 0x4d7d44,
    });
    // smooth dirt trail from spawn into camp
    this.makePathRibbon([[0, 43], [1.2, 36], [-1.3, 29], [1.8, 22], [.3, 14], [.5, 7], [.5, 0]], 3.3, 0xe3c99c);
    this.makePathRibbon([[1.2, 19], [-5.2, 16], [-10.5, 15.2]], 2.1, 0xe3c99c);
    // perimeter forest
    const treeSpots = [
      [-30, 34, 1.2, 'round'], [-24, 39, .95, 'pine'], [-45, 22, 1.4, 'pine'], [-50, 5, 1.2, 'round'],
      [-53, -12, 1.35, 'pine'], [-41, -47, 1.2, 'round'], [-12, -46, 1.3, 'pine'], [12, -47, 1.1, 'round'],
      [31, -41, 1.3, 'pine'], [48, -29, 1.4, 'round'], [52, -5, 1.2, 'pine'], [50, 25, 1.35, 'round'],
      [36, 42, 1.1, 'pine'], [-17, 50, 1.2, 'round'], [-4, -35, .8, 'round'], [9, 28, .8, 'pine'],
      [-11, 23, .75, 'round'], [14, -18, .7, 'pine'], [-22, -4, .85, 'round'], [41, 4, .8, 'pine'],
    ];
    for (const [x, z, s, kind] of treeSpots) this.makeTree(x, z, { scale: s, kind });
    // ridge woodland: keeps the horizon from feeling empty
    for (let i = 0; i < 18; i++) {
      const x = -50 + i * 5.8 + rand(-1.8, 1.8);
      const z = -46 - rand(0, 9);
      this.makeTree(x, z, { scale: rand(.65, 1.15), kind: chance(.65) ? 'pine' : 'round' });
    }
    // closeup framing foliage
    this.makeBush(-7.8, 35.5, .9);
    this.makeBush(-9.1, 34.2, .7, 0x4f7847);
    this.makeBush(10.8, 30.2, .85);
    this.makeBush(18, 12, .8);
    this.addGrass(420, 52, 0, 0x5f8c43);
    this.addFlowers(160, 46);
    this.addDistantMountains();
    // pond
    this.makePond(-19, -1, 7.2);
    // cabin + camp
    this.makeCabin(-13, 14, .35);
    this.makeTent(14, 18, 0xb45643, .9);
    this.makeTent(20, 23, 0x5d7d61, .78);
    this.makeCampfire(-1, 22);
    this.makePicnicTable(7, 17, -.4);
    this.makePicnicTable(-6, 22, .2);
    // a few decorative rocks
    for (let i = 0; i < 9; i++) {
      const x = rand(-45, 45), z = rand(-38, 38);
      if (Math.hypot(x - 2, z - 23) < 4) continue;
      const y = this.heightAt(x, z);
      const s = rand(.35, 1.25);
      this.addMesh(this.unit.sphereLow, this.mat(choose([0x8b8c7b, 0x747969, 0xa2a090]), .96), [x, y + s * .28, z], [s, s * .6, s * .83], [rand(0, 2), rand(0, TAU), 0]);
    }
    // pool
    this.makePool(25, 14, 12, 7.5);
    // hazards
    this.makeLava(-34, -20, 5.2);
    this.makeAcid(-33, 13, 4.4);
    this.makeQuicksand(31, -24, 4.6);
    this.makeSnakePit(39, 11, 3.3);
    this.makeGuillotine(19, -28);
    // signs
    this.addSign('绿野营地', 'EMERALD CAMP · 随便玩', 0, 34, 0, false);
    this.addSign('危险 · 岩浆', '禁止游泳 · 但也没人拦你', -27, -14, -.35, true);
    this.addSign('危险 · 硫酸', 'PH 值：别问', -26, 7, .3, true);
    this.addSign('小心流沙', '越挣扎陷得越快哦', 25, -17, -.45, true);
    this.addSign('蛇窝', '里面那位脾气不太好', 34, 5, .3, true);
    // NPCs
    [
      [0, 30], [-4, 26], [5, 28], [-8, 18], [2, 12], [13, 8], [19, 2], [-16, 2],
      [-20, -12], [27, -10], [30, 4], [25, 20], [12, -16], [37, 4], [18, -24], [43, 19],
    ].forEach(([x, z], i) => this.addNpcSpawn(x, z, i % 2 ? 2.5 : Math.PI));
    // interaction: guillotine created in makeGuillotine
  }

  makePond(x, z, r) {
    const y = this.heightAt(x, z);
    const waterMat = this.makeLiquidMaterial(['#477d72', '#83bfa6'], .55, .92);
    const ring = new THREE.Mesh(new THREE.CircleGeometry(r, 48), this.mat(0xc5b38b, .97));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + .045, z);
    this.root.add(ring);
    const water = new THREE.Mesh(new THREE.CircleGeometry(r - .45, 48), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, y + .07, z);
    water.receiveShadow = true;
    this.root.add(water);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const rr = r + rand(-.1, .3);
      this.addMesh(this.unit.sphereLow, this.mat(choose([0x9c9c88, 0xb0afa0, 0x838a7c]), .95), [x + Math.cos(a) * rr, y + .08, z + Math.sin(a) * rr], [rand(.2, .5), rand(.12, .28), rand(.2, .4)], [0, rand(0, TAU), 0]);
    }
    // lily pads
    for (let i = 0; i < 6; i++) {
      const a = rand(0, TAU), rr = rand(1.3, r - 1.2);
      const pad = this.addMesh(this.unit.cyl, this.mat(0x4d7d4d, .7), [x + Math.cos(a) * rr, y + .1, z + Math.sin(a) * rr], [.35, .03, .35], [0, rand(0, TAU), 0]);
      if (Math.random() < .5) this.sphere(.07, 0xf0c7d4, x + Math.cos(a) * rr + .1, y + .16, z + Math.sin(a) * rr, { sx: 1, sy: .6, sz: 1 });
    }
    // small jetty
    for (let i = 0; i < 5; i++) this.box(1.2, .1, 1.6, 0x96714c, x + r - .2 + i * 1.05, y + .18, z + 2.2, { parent: this.root });
  }

  makeLiquidMaterial(colors, speed = 1, opacity = 1) {
    const mat = new THREE.ShaderMaterial({
      transparent: opacity < 1,
      uniforms: {
        uTime: { value: 0 }, uSpeed: { value: speed },
        uA: { value: new THREE.Color(colors[0]) }, uB: { value: new THREE.Color(colors[1]) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vPos;
        void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
      `,
      fragmentShader: `
        uniform float uTime; uniform float uSpeed; uniform vec3 uA; uniform vec3 uB; uniform float uOpacity;
        varying vec2 vUv; varying vec3 vPos;
        void main(){
          vec2 p = vUv * 7.0;
          float t = uTime * uSpeed;
          float wave = sin(p.x * 1.4 + t + sin(p.y * 1.3 - t * .7)) * .5 + .5;
          float wave2 = sin(p.y * 2.2 - t * .8 + cos(p.x * 1.1 + t * .4)) * .5 + .5;
          float n = smoothstep(.15, .9, wave * .65 + wave2 * .35);
          vec3 c = mix(uA, uB, n);
          c += vec3(.06, .04, .02) * sin(vUv.x * 25.0 + t * 2.0) * sin(vUv.y * 24.0 - t);
          edge highlight;
          gl_FragColor = vec4(c, uOpacity);
        }
      `.replace('edge highlight;', ''),
      depthWrite: opacity > .95,
      side: THREE.DoubleSide,
    });
    mat.userData.unique = true;
    this.liquidMats.push(mat);
    return mat;
  }

  makeHazardPool({ x, z, r, type, colors, label, warning, glowColor }) {
    const y = this.heightAt(x, z);
    const mat = this.makeLiquidMaterial(colors, type === 'lava' ? .8 : type === 'acid' ? 1.1 : .35, type === 'quicksand' ? 1 : .94);
    const geo = type === 'guillotine' ? new THREE.CircleGeometry(r, 42) : new THREE.CircleGeometry(r, 42);
    const surface = new THREE.Mesh(geo, mat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(x, y + .055, z);
    surface.receiveShadow = true;
    this.root.add(surface);
    // rim
    const rimMat = this.mat(type === 'acid' ? 0x6d7b5d : type === 'quicksand' ? 0x8e7652 : 0x74685b, .95);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const rr = r + rand(-.1, .25);
      this.addMesh(this.unit.sphereLow, rimMat, [x + Math.cos(a) * rr, y + rand(.03, .16), z + Math.sin(a) * rr], [rand(.25, .6), rand(.1, .3), rand(.3, .55)], [0, rand(0, TAU), 0]);
    }
    // No coloured point light here. The animated liquid shader carries the glow;
    // a world-space light smears a haze across the nearby hills.

    const hazard = this.addHazard({ type, x, z, radius: r, y: y + .1, label, lethal: true, tick: 0 });
    if (warning) this.addSign(warning[0], warning[1], x + r + 2.1, z + r * .7, -.6, true);
    return hazard;
  }

  makeLava(x, z, r) {
    const h = this.makeHazardPool({
      x, z, r, type: 'lava', colors: ['#761f11', '#ff7b1e'], label: '岩浆池', glowColor: 0xff6b24,
      warning: ['危险 · 岩浆', '禁止游泳 · 但也没人拦你'],
    });
    h.bubbleTimer = 0;
    // basalt rocks
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU), rr = rand(r + .5, r + 2.2);
      const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      this.addMesh(this.unit.sphereLow, this.mat(0x4b4641, .95), [px, this.heightAt(px, pz) + .25, pz], [rand(.3, .9), rand(.25, .7), rand(.3, .8)], [0, rand(0, TAU), 0]);
    }
    return h;
  }

  makeAcid(x, z, r) {
    const h = this.makeHazardPool({
      x, z, r, type: 'acid', colors: ['#46641d', '#bde84e'], label: '硫酸池', glowColor: 0x9ad54b,
      warning: ['危险 · 硫酸', 'PH 值：别问'],
    });
    h.bubbleTimer = 0;
    for (let i = 0; i < 7; i++) {
      const a = rand(0, TAU), rr = rand(r + .6, r + 2);
      this.addMesh(this.unit.cyl6, this.mat(0x6f6b52, .9), [x + Math.cos(a) * rr, this.heightAt(x + Math.cos(a) * rr, z + Math.sin(a) * rr) + .25, z + Math.sin(a) * rr], [.15, rand(.3, .6), .15], [0, rand(0, TAU), 0]);
    }
    return h;
  }

  makeQuicksand(x, z, r) {
    const h = this.makeHazardPool({
      x, z, r, type: 'quicksand', colors: ['#7b633c', '#c9a96b'], label: '流沙',
      warning: ['小心流沙', '越挣扎陷得越快哦'],
    });
    h.bubbleTimer = 0;
    // half sunken sign and pole
    this.box(.1, 1.0, .1, 0x6f5033, x + r * .4, this.heightAt(x, z) + .4, z + r * .45, { rotation: [0, 0, .35] });
    return h;
  }

  makeSnakePit(x, z, r) {
    const y = this.heightAt(x, z);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      this.addMesh(this.unit.sphereLow, this.mat(choose([0x756d59, 0x8d856e, 0x5e5d4f]), .95), [x + Math.cos(a) * r, y + .15, z + Math.sin(a) * r], [rand(.28, .52), rand(.2, .42), rand(.3, .5)], [0, rand(0, TAU), 0]);
    }
    const dirt = new THREE.Mesh(new THREE.CircleGeometry(r - .2, 32), this.mat(0x7f724e, 1));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.set(x, y + .02, z);
    this.root.add(dirt);
    // snake
    const snake = new THREE.Group();
    snake.position.set(x, y + .2, z);
    this.root.add(snake);
    const segMat = this.mat(0x537441, .65);
    const belly = this.mat(0xb9ad70, .8);
    const segs = [];
    for (let i = 0; i < 7; i++) {
      const s = this.addMesh(this.unit.sphereLow, i % 2 ? segMat : belly, [i * .32, .12, Math.sin(i * .7) * .25], [.19 - i * .008, .14, .22], [0, 0, 0], snake);
      segs.push(s);
    }
    // head
    const head = new THREE.Group();
    head.position.set(2.2, .2, 0);
    snake.add(head);
    this.addMesh(this.unit.sphereLow, segMat, [0, 0, 0], [.28, .2, .3], null, head);
    for (const sx of [-1, 1]) this.sphere(.045, 0xf0d252, sx * .12, .09, .19, { parent: head, sx: 1, sy: .75, sz: .6 });
    this.addMesh(this.unit.hardBox, this.mat(0x8f3b35, .6), [0, -.01, .3], [.03, .02, .2], [0, 0, 0], head);
    this.snakes.push({ group: snake, head, x, z, y, phase: rand(0, TAU), cooldown: 0 });
    const h = this.addHazard({ type: 'snake', x, z, radius: r + .6, y: y + .1, label: '蛇窝', lethal: true, tick: 0 });
    this.addSign('蛇窝', '里面那位脾气不太好', x + r + 2.1, z - r * .6, -.7, true);
    return h;
  }

  makeGuillotine(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    const wood = woodTexture('#8c623e', '#68462c');
    const woodMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xd0a16b, roughness: .86 });
    // base
    this.box(3.6, .35, 2.8, 0x77543a, 0, .18, 0, { parent: g });
    for (const sx of [-1, 1]) this.addMesh(this.unit.box, woodMat, [sx * 1.25, 2.05, 0], [.26, 4.1, .26], null, g);
    this.addMesh(this.unit.box, woodMat, [0, 4.05, 0], [2.8, .32, .3], null, g);
    this.addMesh(this.unit.box, woodMat, [0, 3.7, 0], [2.2, .16, .24], null, g);
    // blade
    const bladeMat = this.mat(0xd7e1dc, .25, { metalness: .8 });
    const blade = new THREE.Group();
    blade.position.set(0, 3.05, .02);
    g.add(blade);
    const bladeMesh = this.addMesh(this.unit.boxHard, bladeMat, [0, .62, 0], [1.75, 1.28, .09], [0, 0, 0], blade);
    bladeMesh.rotation.z = .1;
    this.addMesh(this.unit.boxHard, bladeMat, [0, 1.32, .02], [1.9, .1, .13], null, blade);
    this.addMesh(this.unit.cyl, this.mat(0x83613e, .95), [0, 2.4, 0], [.02, 2.2, .02], null, blade);
    // rope handle
    this.addMesh(this.unit.torus, this.mat(0xb69462, .95), [2.15, 1.35, .1], [.22, .22, .22], [0, 0, .2], g);
    // basket-like side, sign
    this.addSign('咔嚓', '老实站好，别动', x + 3.1, z + 1.3, -.5, true);
    this.guillotine = { group: g, blade, state: 'up', timer: 0, cooldown: 0 };
    this.addCircleCollider(x - 2, z - 1.6, .2, 0, 4);
    this.addBoxCollider(x - 1.7, x + 1.7, z - 1.4, z + 1.4, 0, 4.4);
    this.addInteractable({
      type: 'guillotine', x: x + 2.1, z: z + 1.4, y, radius: 2.1, label: '拉下断头台', sub: '咔嚓',
      cooldown: 0, cooldownMax: 4.2,
      use: (game) => this.dropGuillotine(game),
    });
    this.npcSpawns.push({ x: x - .4, z: z + 1.9, yaw: 0 });
  }

  dropGuillotine(game) {
    const gg = this.guillotine;
    if (!gg || gg.cooldown > 0) { game.toast('刀片还在上升，等一下。', 'bad'); return; }
    gg.cooldown = 4.2;
    gg.state = 'drop';
    gg.timer = 0;
    game.audio.clickCuff();
    this.timers.push({ t: .28, fn: () => {
      game.fx.burst(new THREE.Vector3(this.guillotine.group.position.x, this.guillotine.group.position.y + .4, this.guillotine.group.position.z), { count: 14, colors: [0xfff1c1, 0xf4d64e], speed: 3, life: .5 });
      game.shake(.2);
      game.eliminateNear(this.guillotine.group.position.x, this.guillotine.group.position.z, 2.6, 'guillotine');
    } });
    game.toast('咔嚓。', 'good', '⚔');
  }

  buildBeach() {
    this.bounds = { minX: -58, maxX: 58, minZ: -34, maxZ: 50 };
    this.terrainHeight = (x, z) => {
      const dune = .3 * Math.sin(x * .13 + .7) * Math.cos(z * .16) + .15 * Math.sin((x - z) * .25);
      const sea = z < -12 ? (z + 12) * .09 : 0;
      return dune + Math.max(-1.4, sea);
    };
    const tex = sandTexture();
    this.buildTerrain({
      size: 150, segments: 130, heightAt: this.terrainHeight, map: tex,
      baseColor: 0xe4c486, accentColor: 0xf2d79f, darkColor: 0xb79966,
      colorAt: (x, z, y) => {
        if (z < -13) return new THREE.Color(0xb4a47c);
        return null;
      },
    });
    this.addOcean();
    // boardwalk / pathways
    for (let i = 0; i < 16; i++) {
      const z = 34 - i * 3.0;
      const x = Math.sin(i * .2) * 1.4;
      this.addMesh(this.unit.plane, this.mat(0xab8054, .9), [x, this.heightAt(x, z) + .03, z], [2.6, 2.8, 1], [-Math.PI / 2, 0, 0]);
    }
    // palms
    [[-31, 28, 1.1], [-22, 36, .9], [29, 31, 1.2], [42, 15, 1], [-44, 8, 1.15], [50, -8, .95], [17, 23, .85]]
      .forEach(([x, z, s]) => this.makePalm(x, z, s));
    this.makeBeachHut(-18, 12, .4, '椰风小馆');
    this.makeBeachHut(24, 13, -.35, '海盐冰室');
    this.makeLifeGuardTower(-28, -1);
    this.makeUmbrella(2, 26, 0xe96d58, 2.2);
    this.makeUmbrella(-9, 18, 0x4d9f9a, 1.9);
    this.makeUmbrella(13, 32, 0xe1b954, 1.7);
    this.makeUmbrella(36, 20, 0xd87b96, 1.9);
    this.makeUmbrella(-37, 28, 0x6d97bd, 1.8);
    // towels and beach props
    for (let i = 0; i < 6; i++) {
      const x = rand(-42, 42), z = rand(4, 38);
      this.addMesh(this.unit.plane, this.mat(choose([0xf28f7f, 0x74bdb9, 0xf2d36b, 0xc7a1d2]), .88), [x, this.heightAt(x, z) + .03, z], [1.4, 2.7, 1], [-Math.PI / 2, rand(0, TAU), 0]);
    }
    // beach ball
    const ball = this.addMesh(this.unit.sphere, this.mat(0xf46c5d, .55), [7, this.heightAt(7, 22) + .3, 22], [.32, .32, .32]);
    this.addMesh(this.unit.sphere, this.mat(0xf5f0df, .65), [7.02, this.heightAt(7, 22) + .31, 22.02], [.31, .31, .31], [0, .4, .2]);
    // rocks
    for (let i = 0; i < 9; i++) {
      const x = rand(-45, 45), z = rand(-10, 35);
      const y = this.heightAt(x, z);
      this.addMesh(this.unit.sphereLow, this.mat(0x837b67, .97), [x, y + .2, z], [rand(.25, .75), rand(.18, .5), rand(.25, .65)], [0, rand(0, TAU), 0]);
    }
    // quicksand
    this.makeQuicksand(32, 28, 4.1);
    // beach chairs near bar
    this.makeLounger(-10, 9, .9);
    this.makeLounger(-8.6, 9.4, .9);
    // signs
    this.addSign('落日海滩', 'SUNSET COVE · 小心鲨鱼', 0, 34, 0);
    this.addSign('禁止游泳', '鲨鱼表示非常欢迎', 1, -6, 0, true);
    // NPCs
    [[0, 28], [5, 24], [-6, 19], [-13, 25], [12, 17], [18, 6], [-23, 8], [-3, 2], [26, 2], [8, -3], [-30, -8], [34, 12], [40, 24], [-38, 20]]
      .forEach(([x, z], i) => this.addNpcSpawn(x, z, i % 3 ? 2.8 : Math.PI));
    // deep water hazard + shark
    this.addHazard({ type: 'deepwater', x: 0, z: -70, radius: 80, y: -.2, label: '深海', lethal: true, tick: 0, rect: { minX: -70, maxX: 70, minZ: -100, maxZ: -17 } });
    this.makeShark(-10, -38);
    // beach y/pos for shark
  }

  addOcean() {
    const geo = new THREE.PlaneGeometry(220, 180, 48, 40);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#256b86') },
        uShallow: { value: new THREE.Color('#71d6da') },
        uSky: { value: new THREE.Color('#ffc692') },
      },
      vertexShader: `
        uniform float uTime; varying vec2 vUv; varying float vWave; varying vec3 vWorld;
        void main(){
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * .18 + uTime * 1.1) * .25 + cos(p.y * .14 - uTime * .7) * .32;
          p.y += sin(p.x * .3 + uTime * 1.4) * .11;
          vWave = sin(p.x * .4 + uTime) * .5 + .5;
          vec4 world = modelMatrix * vec4(p,1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky;
        varying vec2 vUv; varying float vWave; varying vec3 vWorld;
        void main(){
          float d = smoothstep(0.0, .9, vUv.y);
          float bands = sin(vWorld.x * .42 + vWorld.z * .25 + uTime * 1.2) * .5 + .5;
          vec3 c = mix(uShallow, uDeep, d * .87);
          c = mix(c, uSky, clamp(.22 - d * .25, 0., .22) + smoothstep(.88,1.,vUv.y)*.2);
          c += vec3(.11,.12,.09) * bands * (0.5 + d * .5);
          float foam = smoothstep(.89, 1., vUv.y) * (.55 + .45 * sin(vWorld.x * .7 + uTime * 2.));
          c = mix(c, vec3(.96,.96,.86), foam * .55);
          float alpha = .93;
          gl_FragColor = vec4(c, alpha);
        }
      `,
      depthWrite: true,
    });
    mat.userData.unique = true;
    const ocean = new THREE.Mesh(geo, mat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -.28, -110);
    ocean.receiveShadow = true;
    this.root.add(ocean);
    this.oceanMat = mat;
    this.ocean = ocean;
    // foam line
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xf7f3de, transparent: true, opacity: .65, depthWrite: false });
    const foamGeo = new THREE.PlaneGeometry(130, 1.4, 40, 1);
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, -.1, -16.8);
    this.root.add(foam);
    this.foam = foam;
    // little shoreline foam sprites
    for (let i = 0; i < 18; i++) {
      const x = rand(-55, 55);
      this.addMesh(this.unit.cyl, this.mat(0xf3efda, .8, { transparent: true, opacity: .38 }), [x, -.05, rand(-17, -13)], [rand(.8, 2.8), .012, rand(.08, .2)]);
    }
  }

  makeShark(x, z) {
    const g = new THREE.Group();
    g.position.set(x, -.1, z);
    this.root.add(g);
    const finMat = this.mat(0x475a5d, .7);
    const fin = this.addMesh(this.unit.cone, finMat, [0, .35, 0], [.7, 1.5, .3], [.4, 0, 0], g);
    fin.castShadow = true;
    const body = this.addMesh(this.unit.sphereLow, this.mat(0x596968, .7), [0, -.15, 0], [1.7, .55, .7], [0, 0, 0], g);
    body.castShadow = true;
    this.addMesh(this.unit.cone, finMat, [0, -.15, -2.2], [.3, .8, .4], [-Math.PI / 2, 0, 0], g);
    this.shark = { group: g, fin, phase: rand(0, TAU), x, z, target: null, speed: 2.2 };
  }

  moveSharkTo(target) {
    if (!this.shark) return;
    this.shark.target = target.clone();
    this.shark.attackTimer = 3;
  }

  buildConstruction() {
    this.bounds = { minX: -52, maxX: 52, minZ: -48, maxZ: 50 };
    this.terrainHeight = (x, z) => .06 * Math.sin(x * .15) * Math.cos(z * .2) + .04 * Math.sin((x + z) * .35);
    const tex = dirtTexture();
    this.buildTerrain({
      size: 120, segments: 100, heightAt: this.terrainHeight, map: tex,
      baseColor: 0xad9a77, accentColor: 0xbfae8b, darkColor: 0x88785c,
    });
    // concrete construction area
    this.concreteTex = concreteTexture();
    const concreteMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0xd3cfc1, roughness: .95 });
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(58, 46), concreteMat);
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(0, .1, -6);
    slab.receiveShadow = true;
    this.root.add(slab);
    // building frame
    this.buildUnfinishedBuilding(0, -12);
    // construction fence
    this.buildSiteFence();
    // forklift, crane, mixer, trailers
    this.buildForklift(18, 20, 0);
    this.buildCrane(-18, -17);
    this.buildCementMixer(-24, 7);
    this.buildCementPit(-23, 1);
    this.buildRebarPit(23, -2);
    this.buildTrailer(-35, 27, .1);
    this.buildTrailer(35, 33, -.2);
    this.buildPortableToilet(29, 29);
    // barrels, cones, pallets
    for (let i = 0; i < 12; i++) {
      const x = rand(-36, 36), z = rand(-26, 35);
      if (Math.abs(x - 18) < 5 && Math.abs(z - 20) < 6) continue;
      this.makeBarrel(x, z, choose([0xce7b3f, 0x4f7895, 0x9d3d34, 0xcaa93e]));
    }
    for (let i = 0; i < 16; i++) {
      const x = rand(-34, 34), z = rand(-28, 36);
      this.makeCone(x, z);
    }
    for (let i = 0; i < 5; i++) {
      const x = rand(-28, 28), z = rand(-22, 30);
      this.makePallet(x, z);
    }
    // material piles and pipes
    for (const [gx, gz, gr] of [[26, 4, 3.6], [31, 8, 2.8], [-30, -10, 3.1]]) {
      const gy = this.heightAt(gx, gz);
      for (let i = 0; i < 4; i++) this.addMesh(this.unit.cone, this.mat(choose([0x8a7b5f, 0x9b8a6a, 0x776a54]), 1), [gx + rand(-.6, .6), gy + .5 + i * .16, gz + rand(-.6, .6)], [gr - i * .5, rand(1.2, 1.8), gr - i * .4], [0, rand(0, TAU), 0], this.root);
    }
    for (let i = 0; i < 9; i++) {
      const px = -27 + (i % 3) * .9, pz = 22 + Math.floor(i / 3) * .95;
      this.cyl(.42, 3.2, 0x8d8b80, px, this.heightAt(px, pz) + .45, pz, { rotation: [0, 0, Math.PI / 2], sx: .9, sz: .9 });
    }
    // simple excavator silhouette
    const ex = this.makeExcavator(30, -8);
    // signage
    this.addSign('施工重地', '安全第一 · 快乐第二', 0, 34, 0);
    this.addSign('水泥坑', '刚浇的，别踩', -10, 6, -.4, true);
    this.addSign('钢筋井', '掉下去不归我们管', 15, 2, .4, true);
    this.addSign('A 区', '12 层 · 在建', 18, 12, -.4);
    // NPCs
    [[0, 29], [6, 25], [-8, 22], [12, 15], [-17, 17], [23, 9], [-29, 12], [9, 2], [-7, -4], [27, 25], [-24, 34], [34, 14], [-34, 2]]
      .forEach(([x, z], i) => this.addNpcSpawn(x, z, i % 2 ? 2.6 : Math.PI));
    // place a couple of workers close to equipment/hazard
    this.npcSpawns.push({ x: 21, z: -1, yaw: 1.2 });
    this.npcSpawns.push({ x: -19, z: 2, yaw: 0.4 });
  }

  makeExcavator(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = -.55;
    this.root.add(g);
    const yellow = this.mat(0xd4a32e, .62);
    const dark = this.mat(0x353a36, .7);
    this.box(3.8, .8, 2.1, 0x50544f, 0, .65, 0, { parent: g });
    for (const sx of [-1, 1]) this.addMesh(this.unit.cyl, dark, [sx * 1.4, .5, 0], [.55, .55, .55], [0, 0, Math.PI / 2], g);
    this.box(2.2, 1.4, 2.1, 0xd4a32e, 0, 1.65, .1, { parent: g, material: yellow });
    this.box(1.4, 1.2, 1.1, 0x9fc0c1, .3, 1.8, .8, { parent: g, material: this.mat(0x8fb4b8, .3, { transparent: true, opacity: .6 }) });
    const boom = new THREE.Group();
    boom.position.set(0, 1.4, 1.2);
    boom.rotation.x = -.6;
    g.add(boom);
    this.box(.28, .28, 4.2, 0xc7972b, 0, 0, 2, { parent: boom, material: yellow });
    const arm = new THREE.Group();
    arm.position.set(0, 0, 4.2);
    arm.rotation.x = 1.2;
    boom.add(arm);
    this.box(.2, .2, 2.8, 0xc7972b, 0, 0, 1.4, { parent: arm, material: yellow });
    this.addMesh(this.unit.sphereLow, this.mat(0x5a5c53, .7), [0, -.2, 2.8], [.42, .45, .48], null, arm);
    this.addCircleCollider(x, z, 2.2);
    return g;
  }

  buildUnfinishedBuilding(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    this.root.add(g);
    const concrete = this.mat(0xa19d91, .96);
    const dark = this.mat(0x6e6b61, .9);
    // slab
    this.box(28, .25, 22, 0xb0aa9a, 0, .15, 0, { parent: g, material: concrete });
    // columns
    for (const cx of [-10, 0, 10]) for (const cz of [-8, 0, 8]) {
      this.cyl(.45, 8.4, 0xa49f90, cx, 4.3, cz, { parent: g, material: concrete, sx: .9, sz: .9 });
      this.addBoxCollider(x + cx - .5, x + cx + .5, z + cz - .5, z + cz + .5, 0, 8);
      // rebar sticking up
      for (let i = 0; i < 4; i++) this.cyl(.025, .45, 0x7b5239, cx + rand(-.3, .3), 8.6, cz + rand(-.3, .3), { parent: g });
    }
    // second-floor slab partial
    this.box(28, .32, 8, 0x9e998d, 0, 4.25, -6, { parent: g, material: concrete });
    this.box(8, .32, 8, 0x9e998d, -10, 4.25, 2, { parent: g, material: concrete });
    // partial walls
    this.box(.3, 4, 16, 0x9a8c7b, -13.5, 2.2, 0, { parent: g });
    this.box(12, 4, .3, 0x9a8c7b, 4, 2.2, -10.5, { parent: g });
    this.box(8, 4, .3, 0x9a8c7b, -5, 2.2, 2.5, { parent: g });
    this.addBoxCollider(x - 13.8, x - 13.2, z - 8, z + 8, 0, 4.2);
    this.addBoxCollider(x - 2, x + 10, z - 10.8, z - 10.2, 0, 4.2);
    this.addBoxCollider(x - 9, x - 1, z + 2.2, z + 2.8, 0, 4.2);
    // scaffolding
    for (let i = 0; i < 3; i++) {
      const sx = -16 + i * 1.8;
      this.cyl(.04, 5.4, 0x7f8a86, sx, 2.7, 9.4, { parent: g });
      this.cyl(.04, 5.4, 0x7f8a86, sx, 2.7, 5.2, { parent: g });
      this.box(1.9, .06, 4.3, 0x7f8a86, sx + .9, 3.8, 7.3, { parent: g, rotation: [0, 0, 0] });
    }
    // signage
    this.addSign('A 区', '未完工 · 请勿逗留', x + 15, z + 11, .3);
    // top safety netting
    this.box(30, .05, 1.3, 0x416d68, 0, 8.1, 10.3, { parent: g, rotation: [0, 0, 0] });
    // next storey slab and exposed columns
    this.box(22, .3, 14, 0x9e998d, 0, 8.65, -2, { parent: g, material: concrete });
    for (const cx of [-9, -3, 3, 9]) {
      this.cyl(.28, 2.4, 0xa49f90, cx, 9.7, -7, { parent: g, material: concrete, sx: .9, sz: .9 });
      for (let i = 0; i < 3; i++) this.cyl(.025, .45, 0x7b5239, cx + rand(-.15, .15), 11.0, -7 + rand(-.15, .15), { parent: g });
    }
    // green safety netting around one unfinished bay
    const netMat = new THREE.MeshBasicMaterial({ color: 0x3d6b60, transparent: true, opacity: .24, side: THREE.DoubleSide, depthWrite: false });
    for (const [x1, z1, x2, z2] of [[-14, 11, 8, 11], [14, -11, 14, 8], [-14, 11, -14, -8]]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x2 - x1, z2 - z1), 5.5), netMat);
      panel.position.set((x1 + x2) / 2, 5.4, (z1 + z2) / 2);
      panel.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI / 2;
      g.add(panel);
    }
    // tower light
    this.cyl(.08, 6, 0x6d716a, 14, 3, 12, { parent: g });
    const lamp = new THREE.PointLight(0xffe8ae, 1.1, 22, 2);
    lamp.position.set(14, 6.2, 12);
    g.add(lamp);
  }

  buildSiteFence() {
    const fenceMat = this.mat(0x6f817d, .8);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      const x = Math.cos(a) * 48;
      const z = Math.sin(a) * 46 - 2;
      if (Math.abs(x) < 8 && z > 35) continue;
      this.cyl(.05, 1.7, 0x6e807c, x, .85, z, { parent: this.root });
      if (i % 2 === 0) {
        const nx = Math.cos(a + .14) * 48;
        const nz = Math.sin(a + .14) * 46 - 2;
        const dx = nx - x, dz = nz - z;
        const len = Math.hypot(dx, dz);
        this.box(len, .05, .05, 0x526966, (x + nx) / 2, 1.1, (z + nz) / 2, { parent: this.root, rotation: [0, -Math.atan2(dz, dx), 0] });
        this.box(len, .05, .05, 0x526966, (x + nx) / 2, .6, (z + nz) / 2, { parent: this.root, rotation: [0, -Math.atan2(dz, dx), 0] });
      }
    }
  }

  buildTrailer(x, z, yaw = 0) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g);
    this.box(7.2, 2.8, 3.7, 0xd8d5c9, 0, 2.0, 0, { parent: g });
    this.box(7.4, .18, 3.9, 0x7a8a86, 0, 3.45, 0, { parent: g });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(.12, 1.0, 0x4e5551, sx * 2.7, .55, sz * 1.4, { parent: g });
    // windows / door
    for (const sx of [-1, 1]) this.box(1.45, 1.0, .06, 0x8fc0c3, sx * 2.1, 2.5, 1.87, { parent: g });
    this.box(.95, 2.1, .07, 0x6d7b76, -.2, 1.35, 1.88, { parent: g });
    this.addSign('项目部', 'SITE OFFICE', x + 4.1, z + 1.8, -.2);
    this.addBoxCollider(x - 3.7, x + 3.7, z - 2, z + 2, 0, 3.5);
  }

  buildForklift(x, z, yaw = 0) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = yaw; this.root.add(g);
    const yellow = this.mat(0xe4b82d, .55, { metalness: .1 });
    const dark = this.mat(0x3a3e3a, .7);
    this.box(2.0, .9, 2.8, 0xe4b82d, 0, .92, 0, { parent: g, material: yellow });
    this.box(1.5, 1.6, 1.4, 0x2f3b3b, 0, 2.0, -.35, { parent: g, material: dark });
    this.box(1.25, .7, 1.15, 0xb8d7d4, 0, 2.1, -.2, { parent: g, material: this.mat(0x89b8bb, .3, { transparent: true, opacity: .5 }) });
    this.box(.18, .16, 2.5, 0x585d59, -1.15, .62, .1, { parent: g });
    this.box(.18, .16, 2.5, 0x585d59, 1.15, .62, .1, { parent: g });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.addMesh(this.unit.cyl, dark, [sx * .9, .38, sz * .85], [.42, .28, .42], [0, 0, Math.PI / 2], g);
    }
    // forks
    this.box(.16, .12, 2.4, 0x646a65, -1.0, .28, 2.2, { parent: g });
    this.box(.16, .12, 2.4, 0x646a65, 1.0, .28, 2.2, { parent: g });
    this.box(2.2, .15, .12, 0x646a65, 0, .4, 3.3, { parent: g });
    this.box(.15, 1.8, .15, 0x6f7772, -1.1, 1.5, 1.25, { parent: g });
    this.box(.15, 1.8, .15, 0x6f7772, 1.1, 1.5, 1.25, { parent: g });
    this.addBoxCollider(x - 1.3, x + 1.3, z - 1.5, z + 1.7, 0, 2.5);
    const item = {
      type: 'forklift', x: x + 2.3, z: z + 1.5, y, radius: 2.5, label: '启动叉车', sub: '会向前开，按一下试试',
      cooldown: 0, cooldownMax: 5.5,
      use: (game) => this.driveForklift(game),
    };
    this.addInteractable(item);
    this.forklift = { group: g, baseX: x, baseZ: z, drive: 0, cooldown: 0, yaw };
  }

  driveForklift(game) {
    const f = this.forklift;
    if (!f || f.cooldown > 0) { game.toast('叉车还在冷却中。', 'bad'); return; }
    f.cooldown = 5.5;
    f.drive = .001;
    f.startZ = f.baseZ;
    game.audio.tone?.(220, .4, { type: 'square', gain: .05, endFreq: 300 });
    game.toast('叉车启动。前面的小人请自觉让路。', 'good', '🚜');
    this.timers.push({ t: 1.7, fn: () => {
      game.eliminateRect(f.baseX - 1.4, f.baseX + 1.4, f.startZ - 9, f.startZ + 1.9, 'forklift');
      game.shake(.28);
    } });
  }

  buildCrane(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); this.root.add(g);
    const yellow = this.mat(0xe6ad2f, .6, { metalness: .15 });
    // tower lattice
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(.15, 13, .15, 0xe6ad2f, sx * .7, 6.5, sz * .7, { parent: g, material: yellow });
    for (let i = 0; i < 6; i++) {
      const yy = 1 + i * 2.1;
      this.box(1.5, .08, .08, 0xe6ad2f, 0, yy, -.7, { parent: g, material: yellow });
      this.box(.08, .08, 1.5, 0xe6ad2f, -.7, yy, 0, { parent: g, material: yellow });
    }
    // jib
    this.box(18, .25, .35, 0xe6ad2f, 7.2, 13.2, 0, { parent: g, material: yellow });
    this.box(.2, 4.5, .2, 0x656a66, 0, 15.2, 0, { parent: g });
    this.cyl(.03, 9.9, 0x4d5351, 10.7, 8.4, 0, { parent: g });
    const ball = this.addMesh(this.unit.sphere, this.mat(0x4d4f4c, .55, { metalness: .45 }), [10.7, 3.2, 0], [1.45, 1.45, 1.45], null, g);
    // control cab
    this.box(2.0, 1.8, 2.0, 0xd7c16d, 1.1, 13.3, 0, { parent: g });
    this.box(1.4, 1.0, .06, 0x9fc6c8, 1.1, 13.4, 1.02, { parent: g });
    this.addBoxCollider(x - 1, x + 1, z - 1, z + 1, 0, 13.5);
    this.crane = { group: g, ball, swing: 0, cooldown: 0, base: new THREE.Vector3(x + 10.7, y, z), cable: g.children.find(c => c.geometry === this.unit.cyl) };
    this.addInteractable({
      type: 'crane', x: x + 2.2, z: z + 1.1, y, radius: 2.3, label: '摆动铁球', sub: '拆楼，也拆小人',
      use: (game) => this.swingCrane(game),
      cooldown: 0, cooldownMax: 6.5,
    });
    // target markings on ground
    const mark = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.4, 26), new THREE.MeshBasicMaterial({ color: 0xe7b738, transparent: true, opacity: .5, side: THREE.DoubleSide }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(x + 10.7, y + .06, z);
    this.root.add(mark);
  }

  swingCrane(game) {
    const c = this.crane;
    if (!c || c.cooldown > 0) { game.toast('铁球还在晃，等它停下来。', 'bad'); return; }
    c.cooldown = 6.5;
    c.swing = .001;
    game.toast('铁球出发。请注意头顶。', 'good', '🏗️');
    this.timers.push({ t: .7, fn: () => {
      game.eliminateNear(c.base.x, c.base.z, 3.1, 'crane');
      game.shake(.4);
      game.fx.dust(c.base.clone().setY(c.base.y), 18, 0xb9ad97, 18);
    } });
  }

  buildCementMixer(x, z) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z); this.root.add(g);
    const orange = this.mat(0xe77b3d, .62);
    this.box(2.1, .25, 2.0, 0x6e6a61, 0, .15, 0, { parent: g });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(.12, .7, 0x5d5a53, sx * .7, .35, sz * .65, { parent: g });
    const drum = new THREE.Group();
    drum.position.set(0, 1.1, 0);
    drum.rotation.z = -0.38;
    g.add(drum);
    this.addMesh(this.unit.cyl, orange, [0, .25, 0], [.7, 1.2, .7], [.15, 0, 0], drum);
    this.addMesh(this.unit.cyl, this.mat(0xc9652f, .65), [0, -.35, 0], [.45, .2, .45], null, drum);
    this.addMesh(this.unit.cyl, this.mat(0x8f8a7e, .75), [.45, -.15, .1], [.2, .12, .2], null, g);
    this.addMesh(this.unit.box, orange, [0, .45, 1.15], [.32, .12, 1.6], null, g);
    this.addBoxCollider(x - 1.1, x + 1.1, z - 1.1, z + 1.1, 0, 2);
    this.mixer = { group: g, drum, spin: 0 };
    this.addInteractable({
      type: 'mixer', x: x + 1.8, z: z + 1.0, y, radius: 2, label: '转动搅拌机', sub: '看看里面还有没有水泥',
      cooldown: 0, cooldownMax: 1,
      use: (game) => { this.mixer.spin = 5; game.audio.tone?.(140, .35, { type: 'sawtooth', gain: .035, endFreq: 190 }); game.toast('搅拌机嗡嗡嗡地转了起来。', 'good', '🌀'); },
    });
  }

  buildCementPit(x, z) {
    const y = this.heightAt(x, z);
    const w = 8, d = 5.2;
    // rim
    for (const [bx, bz, bw, bd] of [[0, -d / 2 - .18, w + 1, .36], [0, d / 2 + .18, w + 1, .36], [-w / 2 - .18, 0, .36, d + .7], [w / 2 + .18, 0, .36, d + .7]]) {
      this.box(bw, .38, bd, 0x8d887b, x + bx, y + .2, z + bz);
    }
    const mat = this.makeLiquidMaterial(['#6f6c61', '#b9b3a3'], .16, .99);
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(x, y + .24, z);
    this.root.add(surface);
    for (let i = 0; i < 10; i++) this.addMesh(this.unit.sphereLow, this.mat(0x868174, .95), [x + rand(-w / 2, w / 2), y + .18, z + rand(-d / 2, d / 2)], [rand(.2, .6), .12, rand(.2, .5)]);
    this.addHazard({ type: 'cement', x, z, radius: 3.4, y: y + .2, label: '水泥坑', lethal: true, tick: 0 });
  }

  buildRebarPit(x, z) {
    const y = this.heightAt(x, z);
    const mat = this.mat(0x252723, 1);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(2.5, 32), mat);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(x, y + .06, z);
    this.root.add(hole);
    for (let i = 0; i < 24; i++) {
      const a = rand(0, TAU), rr = rand(.4, 2.9);
      this.cyl(.025, rand(.3, 1.3), 0x8c5b3e, x + Math.cos(a) * rr, y + .2, z + Math.sin(a) * rr, { rotation: [rand(-.3, .3), 0, rand(-.3, .3)] });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      this.addMesh(this.unit.sphereLow, this.mat(0x8f826b, .95), [x + Math.cos(a) * 2.9, y + .1, z + Math.sin(a) * 2.9], [rand(.3, .5), .24, rand(.3, .5)]);
    }
    this.addHazard({ type: 'pit', x, z, radius: 2.4, y: y + .1, label: '钢筋井', lethal: true, tick: 0 });
  }

  makeBarrel(x, z, color = 0xca7b3f) {
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.root.add(g);
    this.cyl(.32, .95, color, 0, .48, 0, { parent: g });
    for (const yy of [.2, .75]) this.addMesh(this.unit.cyl, this.mat(0x434744, .6, { metalness: .4 }), [0, yy, 0], [.33, .05, .33], null, g);
    this.addCircleCollider(x, z, .36);
    if (chance(.2)) g.rotation.z = .2;
  }

  makeCone(x, z) {
    const y = this.heightAt(x, z);
    this.cone(.2, .55, 0xe87532, x, y + .3, z);
    this.box(.48, .05, .48, 0xd86629, x, y + .04, z);
    this.box(.29, .1, .29, 0xf7e4cc, x, y + .3, z);
  }

  makePallet(x, z) {
    const y = this.heightAt(x, z);
    for (let i = 0; i < 4; i++) this.box(1.8, .1, .22, 0x9b794d, x, y + .12, z - .65 + i * .4);
    for (let i = 0; i < 3; i++) this.box(.18, .12, 1.65, 0x856641, x - .7 + i * .7, y + .06, z);
  }

  buildPortableToilet(x, z) {
    const y = this.heightAt(x, z);
    this.box(1.3, 2.4, 1.3, 0x4b8d9b, x, y + 1.2, z);
    this.box(1.34, .15, 1.34, 0xdde6e0, x, y + 2.4, z);
    this.box(.9, 1.9, .04, 0x376a71, x, y + 1.1, z + .67);
    this.box(.13, .08, .06, 0xe2c451, x + .38, y + 1.15, z + .7);
  }

  buildBackrooms() {
    this.bounds = { minX: -26.5, maxX: 26.5, minZ: -26.5, maxZ: 26.5 };
    this.terrainHeight = () => 0;
    const N = 9;
    const cell = 5.6;
    const ox = -(N * cell) / 2;
    const oz = -(N * cell) / 2;
    // Floor / ceilings
    const carpet = carpetTexture();
    const floorMat = new THREE.MeshStandardMaterial({ map: carpet, color: 0xc2ad77, roughness: 1 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    const ceilTex = ceilingTexture();
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, color: 0xc6b98b, roughness: 1 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(56, 56), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 3.3;
    this.root.add(ceil);
    // Generate maze
    const wallTex = wallCanvas();
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xe2cc7e, roughness: .9 });
    const trimMat = this.mat(0x9d874c, .9);
    // hWalls[r][c]: wall on north side of cell r,c, r=0 boundary at oz, r=N at oz+N*cell
    const hWalls = Array.from({ length: N + 1 }, () => Array(N).fill(true));
    const vWalls = Array.from({ length: N }, () => Array(N + 1).fill(true));
    const visited = Array.from({ length: N }, () => Array(N).fill(false));
    const stack = [{ r: N - 1, c: 4 }];
    visited[N - 1][4] = true;
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    while (stack.length) {
      const { r, c } = stack[stack.length - 1];
      const options = [];
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= N || nc < 0 || nc >= N || visited[nr][nc]) continue;
        options.push({ nr, nc, dr, dc });
      }
      if (!options.length) { stack.pop(); continue; }
      const pick = options[(Math.random() * options.length) | 0];
      if (pick.dr === -1) hWalls[r][c] = false;
      else if (pick.dr === 1) hWalls[r + 1][c] = false;
      else if (pick.dc === -1) vWalls[r][c] = false;
      else vWalls[r][c + 1] = false;
      visited[pick.nr][pick.nc] = true;
      stack.push({ r: pick.nr, c: pick.nc });
    }
    // extra loops
    for (let i = 0; i < 13; i++) {
      const r = (Math.random() * N) | 0;
      const c = (Math.random() * N) | 0;
      if (chance(.5) && r > 0) hWalls[r][c] = false;
      else if (c > 0) vWalls[r][c] = false;
    }
    // ensure spawn cell can move by opening north side of (8,4)
    hWalls[8][4] = false;
    // Entrance visual blueish
    this.spawn = { x: ox + cell * 4.5, z: oz + cell * 8.5, yaw: Math.PI };
    // Build walls
    const T = .24;
    for (let r = 0; r <= N; r++) {
      for (let c = 0; c < N; c++) {
        if (!hWalls[r][c]) continue;
        const z = oz + r * cell;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(cell + T, 3.3, T), wallMat);
        wall.position.set(ox + cell * (c + .5), 1.65, z);
        wall.castShadow = false; wall.receiveShadow = true;
        this.root.add(wall);
        this.addBoxCollider(wall.position.x - cell / 2 - .1, wall.position.x + cell / 2 + .1, z - T / 2, z + T / 2, 0, 3.3);
        // baseboard
        this.box(cell, .16, .06, 0x7c6c3c, wall.position.x, .1, z + .14, { parent: this.root });
      }
    }
    for (let r = 0; r < N; r++) {
      for (let c = 0; c <= N; c++) {
        if (!vWalls[r][c]) continue;
        const x = ox + c * cell;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(T, 3.3, cell + T), wallMat);
        wall.position.set(x, 1.65, oz + cell * (r + .5));
        wall.castShadow = false; wall.receiveShadow = true;
        this.root.add(wall);
        this.addBoxCollider(x - T / 2, x + T / 2, wall.position.z - cell / 2 - .1, wall.position.z + cell / 2 + .1, 0, 3.3);
      }
    }
    // floor lights
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0 });
    const lightPanelMat = new THREE.MeshStandardMaterial({ color: 0xd9cc9f, roughness: .8 });
    this.flickerLights = [];
    for (let r = 0; r < N; r += 2) {
      for (let c = 0; c < N; c += 2) {
        const x = ox + cell * (c + .5);
        const z = oz + cell * (r + .5);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(2.4, .06, .6), lightMat);
        panel.position.set(x, 3.25, z);
        this.root.add(panel);
        const fixture = new THREE.Mesh(new THREE.BoxGeometry(2.6, .08, .75), lightPanelMat);
        fixture.position.set(x, 3.3, z);
        this.root.add(fixture);
        if (c % 4 === 0 && r % 4 === 0) {
          const l = new THREE.PointLight(0xffe8a8, 1.8, 15, 2);
          l.position.set(x, 2.8, z);
          this.root.add(l);
          this.flickerLights.push(l);
        }
      }
    }
    // add ambient fluorescent strips with no point lights
    // puddles and pit
    const puddleMat = this.makeLiquidMaterial(['#4d5d55', '#849585'], .2, .8);
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.7), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    const pX = ox + cell * 6.3, pZ = oz + cell * 6.5;
    puddle.position.set(pX, .02, pZ);
    this.root.add(puddle);
    this.addHazard({ type: 'puddle', x: pX, z: pZ, radius: 1.6, y: 0, label: '积水', lethal: false, tick: 0 });
    // elevator pit in open cell
    const pitX = ox + cell * 2.5, pitZ = oz + cell * 2.5;
    // carve no walls here? The cell walls exist based on maze; visual hole still fine
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), this.mat(0x11120e, 1));
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(pitX, .035, pitZ);
    this.root.add(hole);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      this.box(.18, .9, .18, 0xc7ac4e, pitX + Math.cos(a) * 1.7, .45, pitZ + Math.sin(a) * 1.7);
    }
    this.addHazard({ type: 'pit', x: pitX, z: pitZ, radius: 1.7, y: .05, label: '电梯井', lethal: true, tick: 0 });
    this.addSign('电梯井', '维修中 · 真的', pitX + 2.7, pitZ, -.6, true);
    // party room balloons (safe decoration)
    const partyCell = { r: 1, c: 6 };
    const partyX = ox + cell * (partyCell.c + .5), partyZ = oz + cell * (partyCell.r + .5);
    for (let i = 0; i < 7; i++) {
      const px = partyX + rand(-1.7, 1.7), pz = partyZ + rand(-1.7, 1.7);
      const g = new THREE.Group();
      g.position.set(px, rand(1.1, 2.1), pz);
      this.root.add(g);
      this.sphere(.19, choose([0xec7c80, 0xe6c44e, 0x7fc6b5, 0x9d8ac7]), 0, 0, 0, { parent: g });
      this.cyl(.012, .8, 0xcdc5a3, 0, -.5, 0, { parent: g });
    }
    // breaker interactable near spawn
    const bx = ox + cell * 5.5, bz = oz + cell * 8.2;
    this.box(.6, .8, .2, 0x5b5d52, bx, 1.4, bz, { rotation: [0, 0, 0] });
    this.box(.25, .1, .25, 0xe1b84a, bx + .1, 1.7, bz - .12);
    this.addInteractable({
      type: 'breaker', x: bx, z: bz + .7, y: 0, radius: 1.8, label: '拨一下电闸', sub: '灯会闪，但不会有人来修',
      cooldown: 0, cooldownMax: 2,
      use: (game) => {
        this.lightsOut = !this.lightsOut;
        this.root.traverse((o) => {
          if (o.isPointLight) o.intensity = this.lightsOut ? .6 : 1.8;
          if (o.isAmbientLight) o.intensity = this.lightsOut ? .2 : .55;
        });
        this.hemi.intensity = this.lightsOut ? .28 : .7;
        game.audio.clickCuff();
        game.toast(this.lightsOut ? '啪。灯暗了一半，人类的恐惧上升了。' : '啪。灯又亮了。', 'good', '💡');
      },
    });
    // NPCs: distinct maze cells
    const cells = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (r === 8 && c === 4) continue;
      if (r === 2 && c === 2) continue;
      cells.push({ r, c });
    }
    for (let i = cells.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [cells[i], cells[j]] = [cells[j], cells[i]]; }
    cells.slice(0, 12).forEach(({ r, c }) => {
      this.addNpcSpawn(ox + cell * (c + .5) + rand(-.7, .7), oz + cell * (r + .5) + rand(-.7, .7), rand(0, TAU));
    });
    this.partyCenter = new THREE.Vector3(partyX, 0, partyZ);
    // audio hum already; ambient lights
  }

  applyMapAtmosphere() {
    if (this.mapId === 'meadow') {
      this.scene.fog = new THREE.FogExp2(this.map.fog, .007);
      this.scene.background = new THREE.Color(this.map.sky[2]);
    } else if (this.mapId === 'beach') {
      this.scene.fog = new THREE.FogExp2(this.map.fog, .0045);
    } else if (this.mapId === 'construction') {
      this.scene.fog = new THREE.FogExp2(this.map.fog, .0075);
    } else {
      this.scene.fog = new THREE.FogExp2(this.map.fog, .045);
      this.scene.background = new THREE.Color('#1b1c14');
      // reduce bright ambient? keep yellow
    }
  }

  // ----- gameplay queries
  getHazardAt(x, z) {
    for (const h of this.hazards) {
      if (h.rect) {
        if (x >= h.rect.minX && x <= h.rect.maxX && z >= h.rect.minZ && z <= h.rect.maxZ) return h;
      } else if (Math.hypot(x - h.x, z - h.z) < h.radius) return h;
    }
    return null;
  }

  getInteractableNear(x, z, radius = 3.2) {
    let best = null;
    let bestD = radius;
    for (const item of this.interactables) {
      if (item.cooldown > 0) continue;
      const d = Math.hypot(x - item.x, z - item.z);
      if (d < bestD) { bestD = d; best = item; }
    }
    return best;
  }

  addFirePatch(pos, radius = 4, time = 8) {
    const mat = this.makeLiquidMaterial(['#b5320f', '#ffc43d'], 2.3, .9);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 26), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, this.heightAt(pos.x, pos.z) + .08, pos.z);
    this.root.add(mesh);
    const light = new THREE.PointLight(0xff742e, 2, radius * 3, 2);
    light.position.set(pos.x, 1.5, pos.z);
    this.root.add(light);
    const h = this.addHazard({ type: 'fire', x: pos.x, z: pos.z, radius, y: mesh.position.y, label: '火海', lethal: true, tick: 0, life: time, mesh, light });
    return h;
  }

  addSmokeCloud(pos, radius = 6, time = 11) {
    const group = new THREE.Group();
    this.root.add(group);
    const smokeMat = this.mat(0xe6e8dd, .95, { transparent: true, opacity: .55 });
    for (let i = 0; i < 26; i++) {
      const m = this.addMesh(this.unit.sphereLow, smokeMat, [rand(-radius, radius), rand(.2, 2.2), rand(-radius, radius)], [rand(1.4, 3.2), rand(1, 2.4), rand(1.4, 3.2)], [0, rand(0, TAU), 0], group);
      m.castShadow = false;
      m.userData.life = time + rand(-2, 2);
      m.userData.spin = rand(-.1, .1);
      m.userData.baseY = m.position.y;
    }
    this.root.add(group);
    this.smokeClouds = this.smokeClouds || [];
    this.smokeClouds.push({ group, time, age: 0 });
    const h = this.addHazard({ type: 'smoke', x: pos.x, z: pos.z, radius, y: pos.y || 0, label: '烟雾', lethal: false, tick: 0, life: time });
    return h;
  }

  update(dt) {
    this.time += dt;
    for (const m of this.liquidMats) m.uniforms.uTime.value = this.time;
    if (this.oceanMat) {
      this.oceanMat.uniforms.uTime.value = this.time;
      this.foam.position.z = -16.8 + Math.sin(this.time * .5) * .5;
      this.foam.material.opacity = .45 + Math.sin(this.time * .7) * .18;
    }
    for (const c of this.clouds) {
      c.position.x += c.userData.drift * dt;
      if (c.position.x > 84) c.position.x = -84;
    }
    // flags / balloons skip
    if (this.campfire) {
      this.campfire.timer -= dt;
      if (this.campfire.timer <= 0) {
        this.campfire.timer = .23;
        const p = new THREE.Vector3(this.campfire.x + rand(-.18, .18), this.campfire.y + rand(.2, .6), this.campfire.z + rand(-.18, .18));
        this.game.fx.fire(p, .55);
      }
      if (this.campfireLight) this.campfireLight.intensity = .55 + Math.sin(this.time * 9) * .12;
    }
    // snake animation
    for (const s of this.snakes) {
      s.phase += dt * .9;
      s.cooldown = Math.max(0, s.cooldown - dt);
      s.head.position.x = 2.2 + Math.sin(s.phase) * .7;
      s.head.position.z = Math.cos(s.phase * .8) * .8;
      s.head.rotation.y = Math.sin(s.phase) * .8;
      if (chance(dt * .7)) this.game.fx.dust(new THREE.Vector3(s.x + rand(-1, 1), s.y + .15, s.z + rand(-1, 1)), 1, 0x7a7054, 5);
    }
    // shark
    if (this.shark) {
      const sh = this.shark;
      if (sh.target) {
        const dir = new THREE.Vector3().subVectors(sh.target, sh.group.position);
        dir.y = 0;
        const d = dir.length();
        if (d > .5) {
          dir.normalize();
          sh.group.position.addScaledVector(dir, Math.min(d, dt * 12));
          sh.group.rotation.y = Math.atan2(dir.x, dir.z);
        }
        if (Math.random() < dt * 2) this.game.fx.splash(new THREE.Vector3(sh.group.position.x, -.05, sh.group.position.z), 0xa6e6e8, 5);
      } else {
        sh.phase += dt * .3;
        sh.group.position.x = -10 + Math.sin(sh.phase) * 26;
        sh.group.position.z = -27 + Math.cos(sh.phase * .6) * 6;
        sh.group.rotation.y = Math.atan2(Math.cos(sh.phase) * 26, -Math.sin(sh.phase * .6) * 6);
      }
    }
    // fog / lights
    if (this.flickerLights) {
      for (let i = 0; i < this.flickerLights.length; i++) {
        const l = this.flickerLights[i];
        const base = this.lightsOut ? .3 : 1.8;
        l.intensity = base * (0.92 + Math.sin(this.time * (8 + i * 3.1) + i) * .07) * (this.game.flickerBoost ? .2 : 1);
        if (chance(dt * .15)) l.intensity *= .25;
      }
    }
    // guillotine anim
    if (this.guillotine) {
      const gg = this.guillotine;
      gg.cooldown = Math.max(0, gg.cooldown - dt);
      if (gg.state === 'drop') {
        gg.timer += dt;
        const t = clamp(gg.timer / .22, 0, 1);
        gg.blade.position.y = 3.05 - t * 2.65;
        if (t >= 1) { gg.state = 'hold'; gg.timer = 0; }
      } else if (gg.state === 'hold') {
        gg.timer += dt;
        if (gg.timer > 1.4) { gg.state = 'up'; gg.timer = 0; }
      } else if (gg.state === 'up') {
        gg.timer += dt;
        gg.blade.position.y = Math.min(3.05, gg.blade.position.y + dt * 1.4);
        if (gg.timer > .2) gg.state = 'idle';
      }
    }
    // forklift anim
    if (this.forklift) {
      const f = this.forklift;
      f.cooldown = Math.max(0, f.cooldown - dt);
      if (f.drive) {
        f.drive += dt;
        const t = clamp(f.drive / 3.2, 0, 1);
        f.group.position.z = f.baseZ - t * 9;
        f.group.rotation.x = Math.sin(t * Math.PI) * .02;
        if (t >= 1) setTimeout(() => { if (this.forklift) { this.forklift.group.position.z = this.forklift.baseZ; this.forklift.drive = 0; this.forklift.group.rotation.x = 0; } }, 900);
      }
    }
    // crane
    if (this.crane) {
      const c = this.crane;
      c.cooldown = Math.max(0, c.cooldown - dt);
      if (c.swing) {
        c.swing += dt;
        const angle = Math.sin(c.swing * 2.4) * .7 * Math.min(1, c.swing * 2);
        c.ball.position.x = 10.7 + Math.sin(angle) * 2.5;
        c.ball.position.z = Math.sin(angle) * 1.8;
        c.ball.position.y = 3.2 + Math.cos(angle) * 1.2;
        if (c.swing > 3.4) { c.swing = 0; c.ball.position.set(10.7, 3.2, 0); }
      }
    }
    // mixer
    if (this.mixer && this.mixer.spin > 0) {
      this.mixer.spin = Math.max(0, this.mixer.spin - dt);
      this.mixer.drum.rotation.y += dt * 5;
    }
    // smoke fade
    if (this.smokeClouds) {
      for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
        const s = this.smokeClouds[i];
        s.age += dt;
        const k = s.age / s.time;
        s.group.children.forEach((m, j) => {
          m.position.y += dt * .16;
          m.rotation.y += dt * (m.userData.spin || 0);
          m.material = m.material; // no-op to keep lint happy
          m.scale.multiplyScalar(1 + dt * .008);
        });
        if (s.age > s.time) {
          this.root.remove(s.group);
          this.smokeClouds.splice(i, 1);
        }
      }
    }
    // timers
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) { this.timers.splice(i, 1); try { t.fn(); } catch (e) { console.error(e); } }
    }
    // hazard life & bubble effects
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (h.life != null) {
        h.life -= dt;
        if (h.type === 'fire') {
          h.tick -= dt;
          if (h.tick <= 0) { h.tick = .12; this.game.fx.fire(new THREE.Vector3(h.x + rand(-h.radius * .7, h.radius * .7), h.y + .2, h.z + rand(-h.radius * .7, h.radius * .7)), 1); }
          if (h.mesh) h.mesh.material.uniforms.uOpacity.value = clamp(h.life / 1.2, 0, 1) * .9;
          if (h.light) h.light.intensity = clamp(h.life / 2, 0, 1) * 2;
        }
        if (h.life <= 0) {
          if (h.mesh) { this.root.remove(h.mesh); h.mesh.geometry.dispose(); h.mesh.material.dispose(); }
          if (h.light) this.root.remove(h.light);
          this.hazards.splice(i, 1);
          continue;
        }
      }
      if (h.type === 'lava' || h.type === 'acid' || h.type === 'quicksand') {
        h.tick -= dt;
        if (h.tick <= 0) {
          h.tick = h.type === 'quicksand' ? .6 : .28;
          const a = rand(0, TAU);
          const rr = rand(.2, h.radius * .8);
          const p = new THREE.Vector3(h.x + Math.cos(a) * rr, h.y + .1, h.z + Math.sin(a) * rr);
          if (h.type === 'lava') this.game.fx.fire(p, .9);
          else if (h.type === 'acid') this.game.fx.smokeCloud(p, 2, 0xbfe67d, .3, 12);
          else this.game.fx.dust(p, 2, 0xb29662, 8);
        }
      }
    }
  }

  dispose() {
    this.disposed = true;
    if (this.root.parent) this.root.parent.remove(this.root);
    const geos = new Set();
    const mats = new Set();
    const textures = new Set();
    this.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          mats.add(m);
          for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k]) textures.add(m[k]);
        }
      }
    });
    for (const g of geos) g.dispose?.();
    for (const m of mats) m.dispose?.();
    for (const t of textures) t.dispose?.();
    for (const m of this.materialCache.values()) m.dispose?.();
    if (this.scene) {
      this.scene.fog = null;
      this.scene.background = null;
    }
    this.colliders = [];
    this.hazards = [];
    this.interactables = [];
    this.timers = [];
    this.npcSpawns = [];
  }
}
