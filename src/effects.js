import * as THREE from 'three';
import { TAU, rand, choose, clamp, makeCanvas, canvasTexture, easeOutCubic, disposeObject3D } from './utils.js';

let softTexture = null;
function getSoftTexture() {
  if (!softTexture) {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(.28, 'rgba(255,255,255,.86)');
    grd.addColorStop(.62, 'rgba(255,255,255,.33)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
    softTexture = canvasTexture(c);
  }
  return softTexture;
}

let starTexture = null;
function getStarTexture() {
  if (!starTexture) {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.translate(64, 64);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 18 : 52;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    starTexture = canvasTexture(c);
  }
  return starTexture;
}

class ParticleLayer {
  constructor(capacity, blending, opacity = 1) {
    this.capacity = capacity;
    this.particles = [];
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.geometry = geo;
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: getSoftTexture() } },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (14.0 / max(1.0, -mv.z)), 1.0, 150.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tx = texture2D(uMap, gl_PointCoord);
          if (tx.a < 0.008) discard;
          gl_FragColor = vec4(vColor, tx.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending,
      opacity,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  add(p) {
    if (this.particles.length >= this.capacity) this.particles.shift();
    this.particles.push(p);
  }

  update(dt) {
    const arr = this.particles;
    let w = 0;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.life -= dt;
      if (p.life <= 0) { arr.splice(i, 1); continue; }
      p.vel.y += (p.gravity || 0) * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - (p.drag || 0) * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.size += (p.grow || 0) * dt;
      const n = arr.length;
      // fill sequential later
    }
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      this.positions[w * 3] = p.pos.x;
      this.positions[w * 3 + 1] = p.pos.y;
      this.positions[w * 3 + 2] = p.pos.z;
      this.colors[w * 3] = p.color.r;
      this.colors[w * 3 + 1] = p.color.g;
      this.colors[w * 3 + 2] = p.color.b;
      this.sizes[w] = Math.max(0.001, p.size);
      const k = clamp(p.life / p.maxLife, 0, 1);
      this.alphas[w] = p.fade === 'inout' ? Math.sin(k * Math.PI) : k;
      w++;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.geometry.setDrawRange(0, w);
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'fx';
    this.root.renderOrder = 20;
    scene.add(this.root);
    this.sparkLayer = new ParticleLayer(620, THREE.AdditiveBlending);
    this.softLayer = new ParticleLayer(420, THREE.NormalBlending);
    this.fireLayer = new ParticleLayer(300, THREE.AdditiveBlending);
    this.starLayer = new ParticleLayer(120, THREE.NormalBlending);
    this.root.add(this.sparkLayer.points, this.softLayer.points, this.fireLayer.points, this.starLayer.points);
    this.tracers = [];
    this.rings = [];
    this.texts = [];
    this.flashes = [];
    this.time = 0;
    this.flashLight = new THREE.PointLight(0xffc66e, 0, 14, 2);
    this.root.add(this.flashLight);
    this.flashTimer = 0;
    this.sparksTexture = getSoftTexture();
  }

  attach(scene) {
    if (!scene) return;
    this.scene = scene;
    if (this.root.parent) this.root.parent.remove(this.root);
    scene.add(this.root);
  }

  particle(layer, pos, opts = {}) {
    layer.add({
      pos: pos.clone(),
      vel: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(opts.speed || 2).add(opts.vel || new THREE.Vector3()),
      color: new THREE.Color(opts.color ?? 0xffffff),
      size: opts.size ?? 6,
      grow: opts.grow ?? 0,
      gravity: opts.gravity ?? -8,
      drag: opts.drag ?? 1.2,
      life: opts.life ?? rand(.3, .7),
      maxLife: opts.life ?? .6,
      fade: opts.fade || 'out',
    });
  }

  burst(pos, { count = 12, colors = [0xffe58c, 0xffbd6a, 0xffffff], speed = 3, life = .55, size = 8, gravity = -10, vel = null, spread = 1 } = {}) {
    for (let i = 0; i < count; i++) {
      this.particle(this.sparkLayer, pos, {
        color: choose(colors), speed: rand(speed * .3, speed), life: rand(life * .5, life),
        size: rand(size * .4, size), gravity, vel, grow: 0, drag: 1.3,
      });
    }
    if (spread) this.impactFlash(pos);
  }

  impactFlash(pos) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: getStarTexture(), color: 0xfff1b2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(pos);
    m.scale.setScalar(.32);
    m.renderOrder = 22;
    this.root.add(m);
    this.flashes.push({ mesh: m, life: .11, max: .11 });
  }

  dust(pos, count = 10, color = 0xc9b896, size = 12) {
    for (let i = 0; i < count; i++) {
      this.particle(this.softLayer, pos, {
        color, speed: rand(.3, 1.3), life: rand(.4, 1.2), size: rand(size * .45, size),
        gravity: .15, grow: rand(5, 12), drag: 1.4,
      });
    }
  }

  smokeCloud(pos, count = 20, color = 0xe9e6dc, spread = 2.2, size = 26) {
    for (let i = 0; i < count; i++) {
      const p = pos.clone().add(new THREE.Vector3(rand(-spread, spread), rand(0, 1.4), rand(-spread, spread)));
      this.particle(this.softLayer, p, {
        color: new THREE.Color(color).offsetHSL(0, 0, rand(-.05, .05)), speed: rand(.1, .7),
        life: rand(1.3, 2.8), size: rand(size * .5, size), gravity: .2, grow: rand(8, 18), drag: 1.8,
        fade: 'inout',
      });
    }
  }

  fire(pos, scale = 1) {
    for (let i = 0; i < 3; i++) {
      this.particle(this.fireLayer, pos.clone().add(new THREE.Vector3(rand(-.22, .22) * scale, rand(0, .25), rand(-.22, .22) * scale)), {
        color: choose([0xffb338, 0xff7138, 0xffe279, 0xff4e24]), speed: rand(.25, .7) * scale,
        life: rand(.32, .8), size: rand(7, 15) * scale, gravity: 1.8, grow: 9 * scale, drag: 1.6,
      });
    }
    if (Math.random() < .22) {
      this.particle(this.softLayer, pos.clone().add(new THREE.Vector3(rand(-.3, .3), rand(.2, 1), rand(-.3, .3))), {
        color: 0x4e4a43, speed: .4, life: rand(.8, 1.6), size: rand(7, 13) * scale, gravity: 1.2, grow: 10, drag: 2,
      });
    }
  }

  fireBurst(pos, scale = 1) {
    for (let i = 0; i < 22; i++) {
      this.particle(this.fireLayer, pos, {
        color: choose([0xffb338, 0xff7138, 0xffe279, 0xff4e24]), speed: rand(1, 5) * scale,
        life: rand(.3, .9), size: rand(5, 14) * scale, gravity: 1.5, grow: 8 * scale, drag: 1.8,
      });
    }
    this.dust(pos, 10, 0x3d3730, 18);
  }

  splash(pos, color = 0x8edbe4, count = 18) {
    for (let i = 0; i < count; i++) {
      this.particle(this.sparkLayer, pos, {
        color: choose([color, 0xd5f8ff, 0xffffff]), speed: rand(1, 3.8), life: rand(.35, .9),
        size: rand(4, 10), gravity: -14, drag: .9,
      });
    }
    this.rings.push({ pos: pos.clone(), color, radius: .3, max: 2.2, life: .6, maxLife: .6 });
  }

  confetti(pos, count = 20) {
    const colors = [0xf4d64e, 0xff8c7a, 0x9ce3bd, 0x99d4ff, 0xf5f0e1];
    for (let i = 0; i < count; i++) {
      this.particle(this.sparkLayer, pos, {
        color: choose(colors), speed: rand(1.2, 4.4), life: rand(.8, 1.8), size: rand(3.5, 7),
        gravity: -9, drag: .7,
      });
    }
  }

  poof(pos, color = 0xf1e5cd) {
    this.dust(pos, 18, color, 20);
    this.burst(pos, { count: 10, colors: [0xffe47b, 0xffffff, color], speed: 2.2, life: .7, size: 7, gravity: -2 });
  }

  cashBurst(pos, count = 14) {
    for (let i = 0; i < count; i++) {
      this.particle(this.sparkLayer, pos, {
        color: choose([0xf4d64e, 0xffea82, 0xe3b42c]), speed: rand(1.2, 3.8),
        life: rand(.5, 1.2), size: rand(4, 8), gravity: -8, drag: .8,
      });
    }
  }

  starBurst(pos, count = 10) {
    for (let i = 0; i < count; i++) {
      this.particle(this.starLayer, pos, {
        color: choose([0xffe061, 0xfff4b1, 0xffb75e]), speed: rand(1.2, 3.4),
        life: rand(.4, .9), size: rand(10, 18), gravity: 1.2, drag: 2.2,
      });
    }
  }

  ring(pos, color = 0xffd97d, max = 1.5, life = .35) {
    this.rings.push({ pos: pos.clone(), color, radius: .2, max, life, maxLife: life });
  }

  tracer(a, b, color = 0xffe3a6, width = 1) {
    const geo = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, m);
    line.renderOrder = 25;
    this.root.add(line);
    this.tracers.push({ line, life: .08, max: .08 });
  }

  muzzleFlash(pos, color = 0xffd27a, intensity = 2.2) {
    this.flashLight.position.copy(pos);
    this.flashLight.color.set(color);
    this.flashLight.intensity = Math.max(this.flashLight.intensity, intensity * 18);
    this.flashTimer = .075;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: getStarTexture(), color: 0xffe9ab, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    sprite.position.copy(pos);
    sprite.scale.setScalar(.55);
    sprite.renderOrder = 26;
    this.root.add(sprite);
    this.flashes.push({ mesh: sprite, life: .075, max: .075 });
  }

  floatText(pos, text, { color = '#f4d64e', size = 1, y = 0.8, life = 1.2 } = {}) {
    const c = makeCanvas(512, 160);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 160);
    ctx.font = `900 62px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 13; ctx.strokeStyle = 'rgba(18,20,14,.6)'; ctx.lineJoin = 'round';
    ctx.strokeText(text, 256, 80);
    ctx.fillStyle = color; ctx.fillText(text, 256, 80);
    const tex = canvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.userData.unique = true;
    const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, opacity: 1 });
    material.userData.unique = true;
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(2.1 * size, .66 * size, 1);
    sprite.position.copy(pos);
    sprite.position.y += y;
    sprite.renderOrder = 30;
    this.root.add(sprite);
    this.texts.push({ sprite, life, maxLife: life, baseY: sprite.position.y, wobble: rand(-.2, .2) });
  }

  update(dt, camera) {
    this.time += dt;
    this.sparkLayer.update(dt);
    this.softLayer.update(dt);
    this.fireLayer.update(dt);
    this.starLayer.update(dt);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = clamp(t.life / t.max, 0, 1) * .9;
      if (t.life <= 0) {
        this.root.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (!r.mesh) {
        const geo = new THREE.RingGeometry(.75, 1, 32);
        const mat = new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.copy(r.pos);
        mesh.position.y += .04;
        this.root.add(mesh);
        r.mesh = mesh;
      }
      const k = 1 - r.life / r.maxLife;
      const radius = r.radius + (r.max - r.radius) * easeOutCubic(k);
      r.mesh.scale.setScalar(radius);
      r.mesh.material.opacity = (1 - k) * .65;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      const k = 1 - t.life / t.maxLife;
      t.sprite.position.y = t.baseY + k * .85;
      t.sprite.position.x += Math.sin(k * 8 + t.wobble) * dt * .12;
      t.sprite.material.opacity = t.life < .35 ? t.life / .35 : 1;
      t.sprite.scale.setScalar(1 + Math.sin(Math.min(1, k * 5) * Math.PI / 2) * .06);
      if (t.life <= 0) {
        this.root.remove(t.sprite);
        t.sprite.material.map?.dispose();
        t.sprite.material.dispose();
        this.texts.splice(i, 1);
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      const k = clamp(f.life / f.max, 0, 1);
      f.mesh.material.opacity = k;
      if (f.life <= 0) {
        this.root.remove(f.mesh);
        f.mesh.material.dispose();
        this.flashes.splice(i, 1);
      }
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flashLight.intensity *= Math.exp(-dt * 22);
      if (this.flashTimer <= 0) this.flashLight.intensity = 0;
    }
  }

  dispose() {
    if (this.root.parent) this.root.parent.remove(this.root);
    for (const l of [this.sparkLayer, this.softLayer, this.fireLayer, this.starLayer]) {
      l.points.geometry.dispose();
      l.points.material.dispose();
    }
    for (const t of this.tracers) { t.line.geometry.dispose(); t.line.material.dispose(); }
    for (const r of this.rings) { if (r.mesh) { r.mesh.geometry.dispose(); r.mesh.material.dispose(); } }
    for (const t of this.texts) { t.sprite.material.map?.dispose(); t.sprite.material.dispose(); }
    for (const f of this.flashes) { f.mesh.material.dispose(); }
    this.tracers = []; this.rings = []; this.texts = []; this.flashes = [];
  }
}
