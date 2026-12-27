import * as THREE from 'three';
import {
  WEAPONS, MAPS, STARTING_MONEY, STARTING_ITEMS, TASK_DEFS,
} from './config.js';
import {
  TAU, clamp, damp, dampAngle, lerp, rand, randInt, choose, chance,
  formatMoney, raySphere,
} from './utils.js';
import { World } from './world.js';
import { FX } from './effects.js';
import { AudioEngine } from './audio.js';
import { Npc, spawnInitialNpcs } from './npc.js';
import { buildWeaponModel } from './weapons.js';
import { makePlayerStyle, buildAvatar, animateAvatar } from './humanoid.js';
import { UI } from './ui.js';

const HAZARD_CAUSES = new Set(['lava', 'acid', 'quicksand', 'snake', 'shark', 'guillotine', 'fire', 'cement', 'pit', 'forklift', 'crane']);

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.captureMode = new URLSearchParams(location.search).has('capture');
    this.isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
    document.body.classList.toggle('touch-device', this.isTouch);
    this.touchMove = { x: 0, y: 0 };
    this.touchLookId = null;
    this.ui = null;
    this.state = 'menu';
    this.overlay = null;
    this.menuMapId = 'meadow';
    this.pointerLocked = false;
    this.time = 0;
    this.menuTime = 0;
    this.lastFrame = performance.now();
    this.npcs = [];
    this.npcSerial = 0;
    this.projectiles = [];
    this.rodLine = null;
    this.rodTarget = null;
    this.rodHeight = 2.4;
    this.rodDistance = 5.6;
    this.rodDangleTime = 0;
    this.carriedNpc = null;
    this.keys = {};
    this.mouseDown = false;
    this.aiming = false;
    this.isScoped = false;
    this.weaponModels = {};
    this.equipped = 'pistol';
    this.owned = new Set(STARTING_ITEMS);
    this.money = STARTING_MONEY;
    this.runEarned = 0;
    this.tasks = TASK_DEFS.map((t) => ({ ...t, progress: 0, done: false }));
    this.stats = { kills: 0, headshots: 0, hazardKills: 0, phones: 0, scared: 0 };
    this.combo = 0;
    this.comboTimer = 0;
    this.respawnCooldown = 0;
    this.npcRespawnTimer = 9;
    this.aimTarget = null;
    this.aimHit = null;
    this.nextInteraction = null;
    this.nearCandidates = { phone: null, body: null, tied: null, interactable: null };
    this.ammo = {};
    this.reload = null;
    this.nextShotAt = 0;
    this.toolCooldown = 0;
    this.throwCooldown = 0;
    this.shakeAmount = 0;
    this.lookYaw = Math.PI;
    this.lookPitch = .04;
    this.cameraDistance = 4.7;
    this.playerWading = false;
    this.safetyCooldown = 0;
    this.warnedLock = false;
    this.lastAimCheck = 0;
    this.lastAlert = 0;
    this.menuCameraBase = new THREE.Vector3();
    this.loaded = false;
    this.renderPaused = false;
    this._loop = this.loop.bind(this);

    try {
      this.initRenderer();
      this.initScene();
      this.buildPlayer();
      this.resetInput();
      this.buildWorld('meadow', { menu: true });
      this.ui = new UI(this);
      this.ui.updateHudMap();
      this.ui.updateTasks();
      this.ui.refreshMoney(true);
      this.bindInputs();
      this.applyWindowSize();
      this.player.avatar.group.visible = false;
      this.state = 'menu';
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.loaded = true;
      setTimeout(() => this.ui?.showLoading(false), 380);
      if (this.captureMode) {
        this.ui?.showLoading(false);
        this.renderer.render(this.scene, this.camera);
        this.renderPaused = true;
      } else {
        requestAnimationFrame(this._loop);
      }
      this.exposeDebug();
    } catch (err) {
      console.error('LITTLE WORLD INIT FAILED', err);
      this.showFatal(err);
    }
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.captureMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = !this.captureMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, .08, 600);
    this.camera.position.set(3.5, 2.4, 46);
    this.audio = new AudioEngine();
    this.fx = new FX(this.scene);
    this.actorsRoot = new THREE.Group();
    this.actorsRoot.name = 'actors';
    this.scene.add(this.actorsRoot);
    this.menuFill = new THREE.PointLight(0xffe1b2, 0, 18, 2);
    this.menuFill.position.set(0, 3.5, 0);
    this.scene.add(this.menuFill);
  }

  buildPlayer() {
    this.playerStyle = makePlayerStyle();
    this.playerAvatar = buildAvatar(this.playerStyle, { player: true });
    this.scene.add(this.playerAvatar.group);
    this.player = {
      avatar: this.playerAvatar,
      position: this.playerAvatar.group.position,
      yaw: Math.PI,
      pitch: 0,
      velY: 0,
      onGround: true,
      walkPhase: 0,
      speed: 0,
      wading: false,
    };
    this.playerAvatar.group.position.set(0, 0, 42);
    this.lookYaw = Math.PI;
    this.lookPitch = .04;
    this.ensureWeaponModels();
  }

  ensureWeaponModels() {
    for (const id of this.owned) this.ensureWeaponModel(id);
    this.updateWeaponVisibility();
  }

  ensureWeaponModel(id) {
    if (this.weaponModels[id]) return;
    const model = buildWeaponModel(id);
    model.visible = false;
    model.scale.setScalar(.9);
    this.playerAvatar.weaponAnchor.add(model);
    this.weaponModels[id] = model;
  }

  updateWeaponVisibility() {
    for (const [id, model] of Object.entries(this.weaponModels)) model.visible = id === this.equipped && this.state !== 'menu';
  }

  resetInput() {
    this.keys = {};
    this.mouseDown = false;
    this.aiming = false;
    this.isScoped = false;
  }

  buildWorld(mapId, { menu = false } = {}) {
    this.releaseRod(true);
    this.dropCarried(true);
    this.clearProjectiles();
    this.clearNpcs();
    this.aimTarget = null;
    this.aimHit = null;
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    this.world = new World(this, mapId);
    const spawn = this.world.spawn;
    const sy = this.world.heightAt(spawn.x, spawn.z);
    this.player.position.set(spawn.x, sy, spawn.z);
    this.player.yaw = spawn.yaw;
    this.player.pitch = .04;
    this.player.velY = 0;
    this.player.onGround = true;
    this.player.wading = false;
    this.lookYaw = spawn.yaw;
    this.lookPitch = .05;
    this.playerAvatar.group.rotation.set(0, spawn.yaw, 0);
    this.playerAvatar.motion.rotation.set(0, 0, 0);
    this.playerAvatar.motion.position.y = 0;
    this.playerAvatar.group.visible = !menu;
    // spawn a lively population
    const count = Math.min(this.world.map.population, this.world.npcSpawns.length + 3);
    const spawned = spawnInitialNpcs(this, count);
    this.npcs.push(...spawned);
    if (menu) {
      this.stageMenuCast();
      this.setMenuCamera(true);
    } else {
      for (const n of this.npcs) n.setFrozen(false);
      this.setGameCamera(true);
    }
    this.combo = 0;
    this.comboTimer = 0;
    this.respawnCooldown = 0;
    this.npcRespawnTimer = 8;
    this.safetyCooldown = 0;
    this.resetAmmoForRun();
    this.updateWeaponVisibility();
    if (this.ui) {
      this.ui.updateHudMap();
      this.ui.buildHotbar();
      this.ui.refreshMoney(true);
      this.ui.updateTasks();
      this.ui.resizeMinimap();
    }
    if (this.audio.ready) this.audio.startAmbient(mapId);
  }

  stageMenuCast() {
    const s = this.world.spawn;
    const camX = s.x + 3.4;
    const camZ = s.z + 5.1;
    const casts = [
      { dx: -1.15, dz: 0.4, pose: 'phone', gender: 'female' },
      { dx: -2.75, dz: -1.0, pose: 'idle', gender: 'male' },
      { dx: -0.2, dz: -0.9, pose: 'idle', gender: 'female' },
      { dx: 0.6, dz: -3.7, pose: 'idle', gender: 'male' },
    ];
    const count = Math.min(casts.length, this.npcs.length);
    for (let i = 0; i < count; i++) {
      const npc = this.npcs[i];
      const c = casts[i];
      const x = s.x + c.dx;
      const z = s.z + c.dz;
      if (!this.world.isBlocked(x, z, .5)) {
        npc.position.x = x;
        npc.position.z = z;
        npc.position.y = this.world.heightAt(x, z);
        npc.spawnPoint.copy(npc.position);
        npc.home.x = x; npc.home.z = z;
      }
      npc.frozen = true;
      npc.menuPose = c.pose;
      npc.state = c.pose === 'phone' && npc.hasPhone ? 'phone' : 'idle';
      npc.stateTime = 0;
      npc.yaw = Math.atan2(camX - npc.position.x, camZ - npc.position.z);
      npc.group.rotation.y = npc.yaw;
      npc.avatar.motion.rotation.set(0, 0, 0);
      npc.group.visible = true;
    }
    // scatter the rest to look natural
    for (let i = count; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      npc.frozen = true;
      npc.state = 'idle';
    }
  }

  setMenuCamera(initial = false) {
    const s = this.world.spawn;
    const y = this.world.heightAt(s.x, s.z);
    this.menuCameraLook = new THREE.Vector3(s.x - .15, y + 1.18, s.z + .1);
    this.menuCameraBase.set(s.x + 3.4, y + 2.18, s.z + 5.1);
    if (this.menuFill) {
      this.menuFill.position.set(s.x + 1.2, y + 3.6, s.z + 4.2);
      this.menuFill.intensity = 3.6;
    }
    if (initial) {
      this.camera.position.copy(this.menuCameraBase);
      this.camera.lookAt(this.menuCameraLook);
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
    }
  }

  setGameCamera(initial = false) {
    if (this.menuFill) this.menuFill.intensity = 0;
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.updateCamera(initial ? 1 : .05, initial);
  }

  startGame(mapId) {
    if (this.state !== 'menu') return;
    this.audio.ensure();
    const id = mapId && MAPS[mapId] ? mapId : this.menuMapId;
    this.resetRunState();
    if (this.world.mapId !== id) {
      this.buildWorld(id, { menu: false });
    } else {
      this.playerAvatar.group.visible = true;
      const s = this.world.spawn;
      this.player.position.set(s.x, this.world.heightAt(s.x, s.z), s.z);
      this.lookYaw = s.yaw;
      this.lookPitch = .05;
      this.player.yaw = s.yaw;
      this.playerAvatar.group.rotation.y = s.yaw;
      for (const n of this.npcs) {
        n.setFrozen(false);
        n.state = (n.state === 'phone' && n.hasPhone) ? 'phone' : 'idle';
        n.stateTime = 0;
        n.talkTimer = rand(2, 5);
      }
      this.setGameCamera(true);
    }
    this.state = 'playing';
    this.overlay = null;
    this.updateWeaponVisibility();
    this.ui.updateHudMap();
    this.ui.buildHotbar();
    this.ui.updateTasks();
    this.ui.refreshMoney(true);
    this.requestPointer();
    this.audio.startAmbient(id);
    setTimeout(() => {
      if (!this.ui) return;
      this.ui.toast('小人们看见枪会举手。Tab 手机 · B 黑市 · E 互动。', '', '✦');
    }, 800);
    this.audio.uiOpen();
  }

  resetRunState() {
    this.stats = { kills: 0, headshots: 0, hazardKills: 0, phones: 0, scared: 0 };
    this.tasks = TASK_DEFS.map((t) => ({ ...t, progress: 0, done: false }));
    this.runEarned = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.respawnCooldown = 0;
    this.npcRespawnTimer = 9;
    this.releaseRod(true);
    this.dropCarried(true);
    this.reload = null;
    this.nextShotAt = 0;
    this.toolCooldown = 0;
    this.throwCooldown = 0;
    this.shoveCooldown = 0;
    this.safetyCooldown = 0;
  }

  resetAmmoForRun() {
    this.ammo = {};
    for (const id of this.owned) {
      const def = WEAPONS[id];
      if (def?.kind === 'gun') this.ammo[id] = def.mag;
    }
    if (WEAPONS[this.equipped]?.kind === 'gun' && this.ammo[this.equipped] == null) {
      this.ammo[this.equipped] = WEAPONS[this.equipped].mag;
    }
  }

  backToMenu() {
    this.state = 'menu';
    this.overlay = null;
    this.releaseRod(true);
    this.dropCarried(true);
    this.clearProjectiles();
    this.setMenuCamera(false);
    this.buildWorld(this.world.mapId, { menu: true });
    this.playerAvatar.group.visible = false;
    this.resetInput();
    document.exitPointerLock?.();
    this.ui.els.hud.classList.add('hidden');
    this.ui.els['start-screen'].style.display = '';
    this.ui.els['start-screen'].classList.remove('out');
    this.ui.selectedMap = this.world.mapId;
    this.ui.syncMenuSelection();
    this.state = 'menu';
  }

  switchMap(mapId, resume = true) {
    if (!MAPS[mapId] || !this.world) return;
    if (this.state === 'menu') {
      this.loaded = false;
      this.buildWorld(mapId, { menu: true });
      this.loaded = true;
      this.state = 'menu';
      return;
    }
    this.state = 'loading';
    this.overlay = null;
    this.releaseRod(true);
    this.dropCarried(true);
    this.resetInput();
    this.audio.mapTransition();
    clearTimeout(this._mapTipTimer);
    const wipe = this.ui?.els['transition-wipe'];
    if (wipe) wipe.classList.add('show');
    setTimeout(() => {
      this.buildWorld(mapId, { menu: false });
      this.state = 'playing';
      this.ui.updateHudMap();
      this.ui.refreshMoney(true);
      this.ui.toast(`${this.world.map.name} · 新地方，同一种缺德。`, 'good', this.world.map.icon);
      if (wipe) wipe.classList.remove('show');
      if (resume) this.requestPointer();
      const tip = {
        meadow: '流沙、岩浆、硫酸、断头台和蛇窝都在附近，注意看路牌。',
        beach: '把小人物弄进深水区，鲨鱼会给你一个五星好评。',
        construction: '叉车、铁球和水泥坑，都是工地标配。',
        backrooms: '这里的小人手机没信号。你的小游戏除外。',
      }[mapId];
      if (this.ui) this.ui.els['toast-layer'].innerHTML = '';
      this._mapTipTimer = setTimeout(() => this.ui?.toast(tip, '', '✧'), 900);
    }, 230);
  }

  clearNpcs() {
    for (const npc of this.npcs) npc.dispose();
    this.npcs = [];
    if (this.carriedNpc) this.carriedNpc = null;
    if (this.rodTarget) this.releaseRod(true);
  }

  removeNpc(npc) {
    const i = this.npcs.indexOf(npc);
    if (i >= 0) this.npcs.splice(i, 1);
    if (this.rodTarget === npc) this.releaseRod(true);
    if (this.carriedNpc === npc) this.carriedNpc = null;
    npc.dispose();
  }

  spawnNpcAt(spawn) {
    const npc = new Npc(this, { x: spawn.x, z: spawn.z, yaw: spawn.yaw ?? rand(0, TAU), theme: this.world.mapId });
    this.npcs.push(npc);
    return npc;
  }

  spawnRandomNpc({ minDistance = 9, silent = true } = {}) {
    const b = this.world.bounds;
    const spawns = this.world.npcSpawns;
    let best = null;
    for (let i = 0; i < 24; i++) {
      const s = spawns[(Math.random() * spawns.length) | 0] || { x: rand(b.minX + 3, b.maxX - 3), z: rand(b.minZ + 3, b.maxZ - 3) };
      if (!s) continue;
      const d = Math.hypot(s.x - this.player.position.x, s.z - this.player.position.z);
      if (d > minDistance && !this.world.isBlocked(s.x, s.z, .5) && !this.world.getHazardAt(s.x, s.z)) { best = s; break; }
    }
    if (!best) {
      best = { x: clamp(this.player.position.x + rand(-25, 25), b.minX + 2, b.maxX - 2), z: clamp(this.player.position.z + rand(-25, 25), b.minZ + 2, b.maxZ - 2), yaw: rand(0, TAU) };
    }
    const npc = this.spawnNpcAt(best);
    if (!silent) this.fx.confetti(new THREE.Vector3(npc.position.x, npc.position.y + 1, npc.position.z), 8);
    return npc;
  }

  requestRespawn() {
    if (this.state !== 'playing' || this.overlay) return;
    if (this.respawnCooldown > 0) { this.ui.toast('补货冷却中，稍等一下。', 'bad'); return; }
    this.respawnCooldown = 10;
    let n = 0;
    const alive = this.npcs.filter((x) => !x.dead).length;
    for (let i = 0; i < 3; i++) {
      if (alive + i >= this.world.map.population + 2) break;
      this.spawnRandomNpc({ minDistance: 8, silent: false });
      n++;
    }
    this.toast(`叫来了 ${n} 个小人，他们说是来散步的。`, 'good', '✦');
    this.audio.uiOpen();
  }

  bindInputs() {
    this.onResize = () => this.applyWindowSize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));
    window.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    this.canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.overlay && document.pointerLockElement !== this.canvas) this.requestPointer();
    });
    window.addEventListener('blur', () => {
      this.keys = {};
      this.mouseDown = false;
      this.aiming = false;
      this.isScoped = false;
      this.touchMove = { x: 0, y: 0 };
    });
    if (this.isTouch) this.bindTouchControls();
  }

  bindTouchControls() {
    const stick = document.getElementById('touch-stick');
    const knob = document.getElementById('touch-stick-knob');
    const actions = document.querySelector('.touch-actions');
    if (!stick || !knob) return;
    let stickId = null;
    const resetStick = () => {
      stickId = null;
      this.touchMove = { x: 0, y: 0 };
      knob.style.transform = 'translate(-50%,-50%)';
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      stickId = e.pointerId;
      stick.setPointerCapture?.(e.pointerId);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== stickId) return;
      e.preventDefault();
      const r = stick.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const max = r.width * .34;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      this.touchMove = { x: dx / max, y: dy / max };
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    stick.addEventListener('pointerup', resetStick);
    stick.addEventListener('pointercancel', resetStick);
    stick.addEventListener('lostpointercapture', resetStick);
    actions.querySelectorAll('[data-touch]').forEach((btn) => {
      const kind = btn.dataset.touch;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        btn.setPointerCapture?.(e.pointerId);
        if (kind === 'fire') { this.mouseDown = true; this.tryPrimaryAction(); }
        else if (kind === 'jump') { this.jumpQueued = true; }
        else if (kind === 'interact') { this.interact(); }
        else if (kind === 'aim') {
          this.aiming = !this.aiming;
          this.isScoped = this.aiming && WEAPONS[this.equipped]?.id === 'sniper';
        } else if (kind === 'phone') {
          this.ui?.openPhone();
        } else if (kind === 'shop') {
          this.ui?.openShop();
        }
      });
      btn.addEventListener('pointerup', (e) => {
        e.preventDefault();
        if (kind === 'fire') this.mouseDown = false;
      });
      btn.addEventListener('pointercancel', () => { if (kind === 'fire') this.mouseDown = false; });
    });
    // drag the right side of the viewport to look
    let lookX = 0, lookY = 0;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (this.touchLookId !== null) return;
      this.touchLookId = e.pointerId;
      lookX = e.clientX; lookY = e.clientY;
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || e.pointerId !== this.touchLookId) return;
      const dx = e.clientX - lookX;
      const dy = e.clientY - lookY;
      lookX = e.clientX; lookY = e.clientY;
      this.lookYaw -= dx * .006;
      this.lookPitch = clamp(this.lookPitch - dy * .005, -.52, .74);
    });
    const endLook = (e) => { if (e.pointerId === this.touchLookId) this.touchLookId = null; };
    this.canvas.addEventListener('pointerup', endLook);
    this.canvas.addEventListener('pointercancel', endLook);
  }

  applyWindowSize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.captureMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.ui?.resizeMinimap?.();
  }

  requestPointer() {
    if (this.isTouch) return;
    if (this.state !== 'playing' || this.overlay) return;
    if (document.pointerLockElement === this.canvas) return;
    try {
      const p = this.canvas.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {
        if (!this.warnedLock) {
          this.warnedLock = true;
          this.ui?.toast('鼠标锁定未开启，移动鼠标仍可以瞄准。点击画面可重试。', 'bad');
        }
      });
    } catch {
      if (!this.warnedLock) {
        this.warnedLock = true;
        this.ui?.toast('鼠标锁定未开启，移动鼠标仍可以瞄准。', 'bad');
      }
    }
  }

  onPointerLockChange() {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked && this.state === 'playing' && !this.overlay) {
      this.ui?.openPause();
    }
  }

  enterOverlay(name) {
    if (this.overlay === name) return;
    this.overlay = name;
    if (this.state === 'playing') this.state = 'paused';
    this.resetInput();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  exitOverlay(name) {
    if (this.overlay !== name) return;
    this.overlay = null;
    if (this.state === 'paused') this.state = 'playing';
    this.setGameCamera(false);
    this.requestPointer();
  }

  leaveOverlays() {
    this.overlay = null;
    if (this.state === 'paused') this.state = 'playing';
  }

  closeAnyOverlay() {
    const ui = this.ui;
    if (!ui) return false;
    if (ui.phone.visible) { ui.closePhone(); return true; }
    if (ui.els['shop-screen'].classList.contains('open')) { ui.closeShop(); return true; }
    if (ui.els['help-screen'].classList.contains('open')) { ui.closeHelp(); return true; }
    if (ui.els['pause-screen'].classList.contains('open')) { ui.resume(); return true; }
    return false;
  }

  onKeyDown(e) {
    const key = e.key.toLowerCase();
    if (this.state === 'menu') {
      if (e.key === 'Escape') { if (this.ui?.els['help-screen'].classList.contains('open')) this.ui.closeHelp(); return; }
      if ((key === 'enter' || key === ' ') && !this.ui?.els['help-screen'].classList.contains('open')) {
        e.preventDefault();
        this.ui?.startGame();
      }
      return;
    }
    if (this.overlay || this.state !== 'playing') {
      if (e.key === 'Escape') this.closeAnyOverlay();
      if (key === 'tab' && this.ui?.phone.visible) { e.preventDefault(); this.ui.closePhone(); }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      this.ui.openPause();
      return;
    }
    if (e.key === 'Tab') { e.preventDefault(); this.ui.openPhone(); return; }
    if (key === 'b') { e.preventDefault(); this.ui.openShop(); return; }
    if (key === 'h') { this.ui.openHelp(false); return; }
    if (key === 'm') { this.toggleMute(); return; }
    if (key === 'p') { this.ui.openPause(); return; }
    if (key === 'r' && !e.repeat) { this.startReload(); return; }
    if (key === 'e' && !e.repeat) { this.interact(); return; }
    if (key === 'f' && !e.repeat) { this.shoveNearby(); return; }
    if (key === ' ') {
      e.preventDefault();
      this.keys.space = true;
      if (!e.repeat) this.jumpQueued = true;
      return;
    }
    if (key === 'shift') { this.keys.shift = true; return; }
    if (/^[1-9]$/.test(key)) {
      const w = Object.values(WEAPONS).find((x) => x.slot === Number(key) && this.owned.has(x.id));
      if (w) this.equip(w.id);
      return;
    }
    this.keys[key] = true;
  }

  onKeyUp(e) {
    const key = e.key.toLowerCase();
    this.keys[key] = false;
    if (key === 'shift') this.keys.shift = false;
    if (key === ' ') this.keys.space = false;
  }

  onMouseMove(e) {
    if (this.isTouch || this.state !== 'playing' || this.overlay) return;
    if (!this.pointerLocked && (e.buttons & 0) && e.target !== this.canvas) {
      // still allow mouse look without lock; this is the graceful fallback
    }
    const mx = e.movementX || 0;
    const my = e.movementY || 0;
    if (!this.pointerLocked && !this.fallbackLook && e.target !== this.canvas) return;
    this.lookYaw -= mx * .00235;
    this.lookPitch = clamp(this.lookPitch - my * .00195, -.52, .74);
  }

  onMouseDown(e) {
    if (this.isTouch || this.state !== 'playing' || this.overlay) return;
    if (e.target.closest?.('button, input, .overlay')) return;
    if (this.state === 'playing' && !this.pointerLocked) this.requestPointer();
    if (e.button === 0) {
      this.mouseDown = true;
      this.tryPrimaryAction();
    } else if (e.button === 2) {
      e.preventDefault();
      if (this.rodTarget) { this.releaseRod(false); return; }
      this.aiming = true;
      this.isScoped = this.aiming && WEAPONS[this.equipped]?.id === 'sniper';
      this.audio.click();
    }
  }

  onMouseUp(e) {
    if (this.isTouch) return;
    if (e.button === 0) this.mouseDown = false;
    if (e.button === 2) {
      this.aiming = false;
      this.isScoped = false;
    }
  }

  onWheel(e) {
    if (this.state !== 'playing' || this.overlay) return;
    if (this.rodTarget) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -.55 : .55;
      this.rodHeight = clamp(this.rodHeight + delta, .25, 8.4);
      this.audio.click();
    }
  }

  toggleMute() {
    this.audio.ensure();
    const muted = !this.audio.muted;
    this.audio.setMuted(muted);
    this.ui?.els['mute-hud'].classList.toggle('off', muted);
    this.ui?.toast(muted ? '声音已关闭。世界安静了，但小人还在举手。' : '声音已开启。', '', muted ? '♪' : '♪');
  }

  toast(text, type = '', icon = '') { this.ui?.toast(text, type, icon); }

  shake(amount = .2) {
    this.shakeAmount = Math.max(this.shakeAmount || 0, amount);
  }

  isPlayerArmed() {
    const def = WEAPONS[this.equipped];
    return !!(def && this.state !== 'menu');
  }

  // ------------------------------------------------------------ main loop
  loop(now) {
    requestAnimationFrame(this._loop);
    if (this.renderPaused) return;
    const dt = Math.min(.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.time += dt;
    if (!this.loaded) { this.renderer.render(this.scene, this.camera); return; }
    if (this.state === 'menu') {
      this.menuTime += dt;
      this.updateMenu(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.state === 'paused' || this.state === 'loading') {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.updatePlaying(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateMenu(dt) {
    this.world?.update(dt);
    for (const npc of this.npcs) {
      npc.update(dt, this.time);
    }
    this.fx.update(dt, this.camera);
    const s = this.world.spawn;
    const y = this.world.heightAt(s.x, s.z);
    const t = this.menuTime;
    const angle = t * .075;
    const target = new THREE.Vector3(s.x - .15, y + 1.2, s.z + .1);
    const pos = new THREE.Vector3(
      s.x + 3.4 + Math.sin(angle) * .45,
      y + 2.18 + Math.sin(t * .45) * .06,
      s.z + 5.1 + Math.cos(angle) * .22,
    );
    this.camera.position.lerp(pos, 1 - Math.exp(-dt * 2.4));
    this.camera.lookAt(target);
    this.camera.fov = lerp(this.camera.fov, 46, 1 - Math.exp(-dt * 2));
    this.camera.updateProjectionMatrix();
  }

  updatePlaying(dt) {
    this.player.walkPhase += dt * (this.player.speed > 3.5 ? 9.5 : 5.4);
    this.updatePlayer(dt);
    this.updateCamera(dt);
    this.updateAim();
    this.updateInteractionTargets();
    this.updateWeaponState(dt);
    for (const npc of this.npcs) npc.update(dt, this.time);
    this.updateRod(dt);
    this.updateCarried(dt);
    this.updateHazards(dt);
    this.updateProjectiles(dt);
    this.world.update(dt);
    this.fx.update(dt, this.camera);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) this.combo = 0;
    this.respawnCooldown = Math.max(0, this.respawnCooldown - dt);
    this.safetyCooldown = Math.max(0, this.safetyCooldown - dt);
    this.shoveCooldown = Math.max(0, (this.shoveCooldown || 0) - dt);
    for (const item of this.world.interactables) item.cooldown = Math.max(0, (item.cooldown || 0) - dt);
    this.npcRespawnTimer -= dt;
    if (this.npcRespawnTimer <= 0) {
      this.npcRespawnTimer = rand(7, 12);
      const alive = this.npcs.reduce((n, x) => n + (x.dead ? 0 : 1), 0);
      if (alive < this.world.map.population) this.spawnRandomNpc({ minDistance: 12 });
    }
    this.updateAutomaticFire(dt);
    this.ui?.update(dt);
  }

  updatePlayer(dt) {
    const p = this.player;
    let ix = 0, iz = 0;
    if (this.keys.w) iz += 1;
    if (this.keys.s) iz -= 1;
    if (this.keys.d) ix += 1;
    if (this.keys.a) ix -= 1;
    if (this.touchMove && this.isTouch && !this.rodTarget) { ix += this.touchMove.x; iz += -this.touchMove.y; }
    const forward = new THREE.Vector3(Math.sin(this.lookYaw), 0, Math.cos(this.lookYaw));
    const right = new THREE.Vector3(-Math.cos(this.lookYaw), 0, Math.sin(this.lookYaw));
    const move = new THREE.Vector3().addScaledVector(forward, iz).addScaledVector(right, ix);
    if (move.lengthSq() > 0) move.normalize();
    const touchSprint = this.isTouch && Math.hypot(this.touchMove.x, this.touchMove.y) > .84;
    let speed = (this.keys.shift || touchSprint) ? 7.9 : 4.9;
    if (this.aiming) speed *= .72;
    const hazard = this.world.getHazardAt(p.position.x, p.position.z);
    p.wading = !!(hazard && ['pool', 'deepwater', 'puddle'].includes(hazard.type));
    this.playerWading = p.wading;
    if (p.wading) speed *= .5;
    const targetVx = move.x * speed;
    const targetVz = move.z * speed;
    const accel = p.onGround ? 18 : 8;
    this.player.velX = damp(this.player.velX || 0, targetVx, accel, dt);
    this.player.velZ = damp(this.player.velZ || 0, targetVz, accel, dt);
    const dx = this.player.velX * dt;
    const dz = this.player.velZ * dt;
    if (dx || dz) {
      const beforeX = p.position.x, beforeZ = p.position.z;
      this.world.moveActor(p.position, dx, dz, .36);
      if (Math.abs(p.position.x - beforeX) < .0001) this.player.velX = 0;
      if (Math.abs(p.position.z - beforeZ) < .0001) this.player.velZ = 0;
    }
    const ground = this.world.heightAt(p.position.x, p.position.z);
    if (this.jumpQueued && p.onGround) {
      p.velY = 6.15;
      p.onGround = false;
      this.audio.tone?.(180, .12, { type: 'sine', gain: .015, endFreq: 250 });
    }
    this.jumpQueued = false;
    if (!p.onGround) {
      p.velY -= 21 * dt;
      p.position.y += p.velY * dt;
      if (p.position.y <= ground) { p.position.y = ground; p.velY = 0; p.onGround = true; }
    } else {
      if (p.position.y > ground + .05 && p.velY <= 0) {
        p.position.y = Math.max(ground, p.position.y - dt * 9);
        if (p.position.y - ground < .03) p.position.y = ground;
      } else {
        p.position.y = ground;
      }
    }
    if (this.world.mapId === 'backrooms' && p.position.y > 2.9) { p.position.y = 2.9; p.velY = Math.min(0, p.velY); }
    const planarSpeed = Math.hypot(this.player.velX, this.player.velZ);
    p.speed = planarSpeed;
    p.yaw = this.lookYaw;
    this.playerAvatar.group.rotation.y = dampAngle(this.playerAvatar.group.rotation.y, this.lookYaw, 18, dt);
    const def = WEAPONS[this.equipped];
    const armed = !!def;
    let anim = 'idle';
    if (planarSpeed > .25) anim = planarSpeed > 4.8 ? 'walk' : 'walk';
    if (p.wading) anim = planarSpeed > .2 ? 'walk' : 'idle';
    animateAvatar(this.playerAvatar, anim, dt, this.time, {
      speed: planarSpeed, phase: this.player.walkPhase, armed,
      stationary: planarSpeed <= .25,
    });
    if (p.wading) {
      this.playerAvatar.motion.position.y = Math.sin(this.time * 3.1) * .04 - .1;
    }
    // rescue player from lethal playground equipment
    if (hazard && hazard.lethal && !['deepwater', 'pool'].includes(hazard.type) && this.safetyCooldown <= 0) {
      this.safetyCooldown = 2.5;
      this.ui?.flashDamage();
      this.fx.poof(new THREE.Vector3(p.position.x, p.position.y + .8, p.position.z), 0xf7e7c3);
      this.shakeAmount = .5;
      this.toast('沙盒保护启动：你被拎回了安全区。小人表示强烈抗议。', 'bad', '✦');
      this.audio.error();
      this.teleportToSpawn();
    }
    if (hazard && hazard.type === 'puddle' && chance(dt * 2)) {
      this.fx.splash(new THREE.Vector3(p.position.x, p.position.y + .1, p.position.z), 0x91b2a3, 3);
    }
    const slope = this.world.heightAt(p.position.x + .05, p.position.z) - this.world.heightAt(p.position.x - .05, p.position.z);
    // subtle tilt is intentionally left out; Roblox-style characters stay upright
    this.player.lastGround = ground;
  }

  updateCamera(dt, snap = false) {
    const p = this.player;
    const center = new THREE.Vector3(p.position.x, p.position.y + 1.42, p.position.z);
    const pitch = this.lookPitch;
    const yaw = this.lookYaw;
    const viewDir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ).normalize();
    const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    let dist = this.isScoped ? 1.4 : (this.aiming ? 3.5 : 4.8);
    const shoulder = this.isScoped ? .18 : .52;
    const desired = center.clone().addScaledVector(viewDir, -dist).addScaledVector(right, shoulder);
    // camera collision
    const dirToCam = desired.clone().sub(center);
    const camLen = dirToCam.length();
    if (camLen > .01) {
      dirToCam.normalize();
      const hit = this.world.raycastWorld(center, dirToCam, camLen + .2);
      if (hit.distance < camLen) dist = Math.max(.75, hit.distance - .25);
    }
    const camPos = center.clone().addScaledVector(viewDir, -dist).addScaledVector(right, shoulder);
    const minY = this.world.heightAt(camPos.x, camPos.z) + .25;
    if (camPos.y < minY) camPos.y = minY;
    if (this.world.mapId === 'backrooms') camPos.y = Math.min(camPos.y, 3.02);
    if (this.world.mapId === 'beach' && p.position.z < -14) camPos.y = Math.max(camPos.y, this.world.heightAt(camPos.x, camPos.z) + .3);
    if (snap) this.camera.position.copy(camPos);
    else this.camera.position.lerp(camPos, 1 - Math.exp(-dt * 18));
    this.camera.lookAt(this.camera.position.clone().add(viewDir));
    const wantFov = this.isScoped ? 30 : this.aiming ? 47 : 62;
    this.camera.fov = snap ? wantFov : damp(this.camera.fov, wantFov, 10, dt);
    this.camera.updateProjectionMatrix();
    if (this.shakeAmount > 0.001) {
      const s = this.shakeAmount;
      this.camera.position.x += rand(-s, s) * .22;
      this.camera.position.y += rand(-s, s) * .18;
      this.camera.rotation.z += rand(-s, s) * .009;
      this.shakeAmount = damp(this.shakeAmount, 0, 8, dt);
    }
    this.scoped = this.isScoped;
    this.player.avatar.group.visible = !this.isScoped;
  }

  updateAim() {
    this.aimHit = this.getAimHit(0);
    this.aimTarget = this.aimHit?.npc && !this.aimHit.npc.dead ? this.aimHit.npc : null;
    if (this.ui) {
      const def = WEAPONS[this.equipped];
      if (def?.kind === 'tool' && this.aimTarget) {
        const d = this.player.position.distanceTo(this.aimTarget.position);
        this.ui.setAim(d <= def.range, def.tool === 'rod');
      } else {
        this.ui.setAim(false);
      }
    }
  }

  updateInteractionTargets() {
    const p = this.player.position;
    let phone = null, body = null, tied = null, interactable = null;
    let phoneD = 2.9, bodyD = 3.1, tiedD = 3.0;
    for (const npc of this.npcs) {
      if (npc.dead) {
        if (!npc.looted && npc.canLoot()) {
          const d = p.distanceTo(npc.position);
          if (d < bodyD) { bodyD = d; body = npc; }
        }
        continue;
      }
      const d = p.distanceTo(npc.position);
      if (npc.canStealPhone() && d < phoneD) { phoneD = d; phone = npc; }
      if (npc.tied && !npc.carried && d < tiedD) { tiedD = d; tied = npc; }
    }
    let bestD = 3.25;
    for (const item of this.world.interactables) {
      if (item.cooldown > 0) continue;
      const d = Math.hypot(p.x - item.x, p.z - item.z);
      if (d < bestD) { bestD = d; interactable = item; }
    }
    this.nearCandidates = { phone, body, tied, interactable };
    let prompt = null;
    if (this.carriedNpc) prompt = { key: 'E', text: `放下 ${this.carriedNpc.name}`, sub: '再按一次就松手' };
    else if (this.rodTarget) prompt = this.isTouch
      ? { key: 'E', text: '收起钓竿', sub: '摇杆上下升降 · 挂久了会手滑' }
      : { key: '滚轮', text: '钓竿收放', sub: '右键放生 · 挂久了有概率脱钩' };
    else if (phone) prompt = { key: 'E', text: `顺走手机 +${formatMoney(phone.phoneCash)}`, sub: phone.name };
    else if (body) prompt = { key: 'E', text: body.hasPhone && !body.phoneTaken ? '搜刮手机和钱包' : '搜刮钱包', sub: body.name };
    else if (tied) prompt = { key: 'E', text: `拖走 ${tied.name}`, sub: '拖到危险设施旁边再放手' };
    else if (interactable) prompt = { key: 'E', text: interactable.label, sub: interactable.sub || '' };
    this.nextInteraction = prompt;
  }

  getInteractionPrompt() {
    return this.nextInteraction;
  }

  getAimTarget() {
    return this.aimTarget;
  }

  getAimHit(spread = 0) {
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    if (spread > 0) {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      dir.addScaledVector(right, rand(-1, 1) * spread).addScaledVector(up, rand(-1, 1) * spread).normalize();
    }
    const worldHit = this.world.raycastWorld(origin, dir, 200);
    let bestDist = worldHit.distance;
    let hitNpc = null;
    let hitPart = null;
    for (const npc of this.npcs) {
      if (npc.dead) continue;
      for (const part of npc.getHitParts()) {
        const t = raySphere(origin, dir, part.center, part.radius);
        if (t > .2 && t < bestDist) {
          bestDist = t;
          hitNpc = npc;
          hitPart = part;
        }
      }
    }
    return {
      npc: hitNpc, part: hitPart, distance: bestDist, dir,
      point: origin.clone().addScaledVector(dir, bestDist),
      worldHit,
    };
  }

  // ------------------------------------------------------------ weapons
  updateWeaponState(dt) {
    this.nextShotAt = Math.max(0, this.nextShotAt - dt);
    this.toolCooldown = Math.max(0, this.toolCooldown - dt);
    this.throwCooldown = Math.max(0, this.throwCooldown - dt);
    if (this.reload) {
      this.reload.time -= dt;
      if (this.reload.time <= 0) {
        const def = WEAPONS[this.reload.id];
        this.ammo[this.reload.id] = def.mag;
        this.reload = null;
        this.audio.reload();
      }
    }
  }

  updateAutomaticFire(dt) {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'gun' || !def.auto) return;
    if (this.mouseDown && this.nextShotAt <= 0 && this.state === 'playing' && !this.overlay) {
      this.fireGun();
    }
  }

  tryPrimaryAction() {
    if (this.state !== 'playing' || this.overlay) return;
    const def = WEAPONS[this.equipped];
    if (!def) return;
    if (def.kind === 'gun') {
      this.fireGun();
    } else if (def.kind === 'throwable') {
      this.throwItem();
    } else if (def.kind === 'tool') {
      this.useTool();
    }
  }

  fireGun() {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'gun') return;
    if (this.reload) return;
    if (this.nextShotAt > 0) return;
    const ammo = this.ammo[this.equipped] ?? def.mag;
    if (ammo <= 0) { this.startReload(); return; }
    this.ammo[this.equipped] = ammo - 1;
    this.nextShotAt = def.rate;
    const spread = def.spread * (this.isScoped ? .16 : this.aiming ? .4 : 1) * (this.player.speed > .4 ? 1.65 : 1);
    this.audio.shoot(def.sound);
    const muzzle = this.getMuzzlePosition();
    this.fx.muzzleFlash(muzzle, def.color, def.id === 'shotgun' || def.id === 'sniper' ? 3 : 1.8);
    this.shakeAmount = Math.max(this.shakeAmount, def.kick * .035);
    this.lookPitch = clamp(this.lookPitch + def.kick * .0011, -.52, .74);
    let hitSomething = false;
    for (let i = 0; i < def.pellets; i++) {
      const hit = this.getAimHit(spread);
      const p = hit.point;
      if (i < 4) this.fx.tracer(muzzle, p, def.color, 1);
      if (hit.npc) {
        hitSomething = true;
        const head = hit.part?.type === 'head';
        const damage = def.damage * (head ? def.headshot : 1);
        const killed = hit.npc.hit(damage, {
          head, dir: hit.dir.clone(), force: def.knock, source: head ? 'headshot' : 'gun',
        });
        this.ui?.showHitmarker();
        this.audio.hit(head);
        this.fx.burst(hit.point, {
          count: head ? 14 : 7, colors: [0xffeda0, 0xffc66e, 0xffffff], speed: 2.4, life: .4, size: 7, gravity: -8,
        });
        if (head) this.stats.headshots++;
      } else if (hit.worldHit?.collider) {
        this.fx.burst(p, { count: 5, colors: [0xffdc9d, 0xfff4d1], speed: 1.8, life: .3, size: 5, gravity: -10 });
        this.fx.dust(p, 3, hit.worldHit.collider.type === 'ground' ? this.world.map.ground : 0xbfae94, 8);
      }
    }
    if (hitSomething) this.audio.hit(false);
    this.alertNpcs(this.player.position, 25);
    if (this.player.speed > .5) this.lookPitch = clamp(this.lookPitch + .006, -.52, .74);
    if (this.ammo[this.equipped] <= 0) setTimeout(() => this.startReload(), 120);
    this.updateWeaponVisibility();
  }

  getMuzzlePosition() {
    const model = this.weaponModels[this.equipped];
    if (model && model.userData.muzzle) {
      const v = new THREE.Vector3();
      model.userData.muzzle.getWorldPosition(v);
      if (Number.isFinite(v.x)) return v;
    }
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return this.camera.position.clone().addScaledVector(dir, .6).add(new THREE.Vector3(0, -.15, 0));
  }

  startReload() {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'gun' || this.reload) return;
    if (this.ammo[this.equipped] >= def.mag) return;
    this.reload = { id: this.equipped, time: def.reload, max: def.reload };
    this.audio.reload();
    this.ui?.toast(`${def.name}换弹中…`, '', '↻');
  }

  getAmmoDisplay() {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'gun') return { current: '∞', max: '∞' };
    if (this.reload) return { current: '···', max: def.mag };
    return { current: this.ammo[this.equipped] ?? def.mag, max: def.mag };
  }

  equip(id) {
    if (!this.owned.has(id) || this.equipped === id) return;
    this.equipped = id;
    this.reload = null;
    this.isScoped = false;
    this.aiming = false;
    if (this.rodTarget) this.releaseRod(false);
    this.ensureWeaponModel(id);
    this.updateWeaponVisibility();
    this.ui?.buildHotbar();
    this.audio.click();
    this.ui?.setPrompt(null);
  }

  buyItem(id) {
    const def = WEAPONS[id];
    if (!def) return { ok: false, reason: '没有这件货' };
    if (this.owned.has(id)) return { ok: true, owned: true };
    if (this.money < def.price) return { ok: false, reason: '钱不够，去放倒几个小人。' };
    this.money -= def.price;
    this.owned.add(id);
    this.ensureWeaponModel(id);
    if (def.kind === 'gun') this.ammo[id] = def.mag;
    this.audio.cash();
    this.ui?.refreshMoney(true);
    this.ui?.buildHotbar();
    this.ui?.updateTasks?.();
    return { ok: true };
  }

  addMoney(amount, reason = '') {
    this.money += Math.max(0, Math.round(amount));
    if (reason) this.runEarned = (this.runEarned || 0) + Math.round(amount);
    this.ui?.refreshMoney();
  }

  // ------------------------------------------------------------ tools
  useTool() {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'tool') return;
    if (this.toolCooldown > 0) return;
    const target = this.aimTarget;
    if (this.rodTarget) {
      this.ui?.toast('已经钓着一个了。滚轮收放，右键放生。', '', '钓');
      return;
    }
    if (!target || target.dead) {
      this.toolCooldown = .6;
      this.ui?.toast('先对准一个小人。', 'bad');
      this.audio.error();
      return;
    }
    const distance = this.player.position.distanceTo(target.position);
    if (distance > def.range) {
      this.toolCooldown = .7;
      this.ui?.toast(`太远了，走近一点（${Math.round(def.range)} 米以内）。`, 'bad');
      this.audio.error();
      return;
    }
    this.toolCooldown = def.rate;
    if (def.tool === 'rod') {
      if (target.hook()) {
        this.rodTarget = target;
        this.rodHeight = 2.5;
        this.rodDistance = clamp(distance, 4.4, 8.2);
        this.rodDangleTime = 0;
        this.createRodLine();
        this.ui?.toast(this.isTouch ? `${target.name} 被钓了起来。摇杆升降，按互动放生。` : `${target.name} 被钓了起来。滚轮收放，右键放生。`, 'good', '钓');
        this.audio.hook();
      }
    } else if (def.tool === 'cuffs' || def.tool === 'rope') {
      if (target.tied) {
        this.ui?.toast('已经捆住了，走近按 E 可以拖走。', '', '铐');
        return;
      }
      if (target.tie(def.tool, true)) {
        this.toolCooldown = .8;
        this.audio.clickCuff();
        this.ui?.toast(`${target.name} 被${def.tool === 'cuffs' ? '铐' : '捆'}住了。走近按 E 拖走。`, 'good', def.icon);
      }
    }
  }

  createRodLine() {
    this.removeRodLine();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xe9d49a, transparent: true, opacity: .92, depthTest: true });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.renderOrder = 15;
    this.scene.add(line);
    this.rodLine = line;
  }

  removeRodLine() {
    if (!this.rodLine) return;
    this.scene.remove(this.rodLine);
    this.rodLine.geometry.dispose();
    this.rodLine.material.dispose();
    this.rodLine = null;
  }

  updateRod(dt) {
    if (!this.rodTarget) return;
    const npc = this.rodTarget;
    if (this.isTouch) {
      // On touch screens, the joystick doubles as a reel while the rod is out.
      this.rodHeight = clamp(this.rodHeight - this.touchMove.y * dt * 5.2, .25, 8.4);
    }
    if (npc.dead || !npc.hooked) { this.releaseRod(true); return; }
    this.rodDangleTime += dt;
    const yaw = this.lookYaw;
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const anchor = this.player.position.clone().addScaledVector(forward, this.rodDistance).addScaledVector(right, .25);
    const ground = this.world.heightAt(anchor.x, anchor.z);
    npc.position.x = damp(npc.position.x, anchor.x, 7, dt);
    npc.position.z = damp(npc.position.z, anchor.z, 7, dt);
    npc.position.y = Math.max(ground, this.world.heightAt(anchor.x, anchor.z)) + this.rodHeight + Math.sin(this.time * 2.6) * .07;
    npc.hooked = true;
    npc.hooked = true;
    npc.group.rotation.y = dampAngle(npc.group.rotation.y, yaw + Math.PI, 3, dt);
    // rod line from a point near the player's hand to the NPC chest
    if (this.rodLine) {
      const start = this.player.position.clone().addScaledVector(forward, .35).addScaledVector(right, .35);
      start.y += 1.25;
      const end = npc.position.clone();
      end.y += 1.32;
      const attr = this.rodLine.geometry.attributes.position;
      const sag = Math.max(.25, 1.2 - this.rodHeight * .09);
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const px = lerp(start.x, end.x, t);
        const py = lerp(start.y, end.y, t) - Math.sin(t * Math.PI) * sag;
        const pz = lerp(start.z, end.z, t);
        attr.setXYZ(i, px, py, pz);
      }
      attr.needsUpdate = true;
    }
    // a small chance to slip and crash down
    if (this.rodDangleTime > 2.2 && this.rodHeight > 2.2) {
      if (chance(dt * .035)) {
        this.toast(`${npc.name} 手滑了！`, 'bad', '!');
        const high = this.rodHeight;
        this.releaseRod(false);
        if (high > 5 && chance(.35)) npc.die('fall');
        else npc.hit(22, { source: 'fall', force: 0, dir: new THREE.Vector3(0, 0, 0) });
      }
    }
    // if the player walks away very far, let go
    if (this.player.position.distanceTo(npc.position) > 15) this.releaseRod(false);
  }

  releaseRod(silent = false) {
    const npc = this.rodTarget;
    if (!npc) { this.removeRodLine(); return; }
    this.rodTarget = null;
    this.removeRodLine();
    npc.hooked = false;
    if (!npc.dead) {
      if (npc.state === 'hooked') npc.setState(npc.tied ? 'tied' : 'scared');
      const ground = this.world.heightAt(npc.position.x, npc.position.z);
      npc.position.y = ground;
    }
    if (!silent) this.ui?.toast(`${npc.name}：谢谢放生。`, '', '钓');
  }

  useTiedCarry() {
    // handled in interact()
  }

  pickUpTied(npc) {
    if (!npc || npc.dead || !npc.tied) return;
    this.carriedNpc = npc;
    npc.carried = true;
    npc.setState('carried');
    this.ui?.toast(`拖着 ${npc.name} 走。再按 E 放下。`, 'good', '铐');
    this.audio.clickCuff();
  }

  dropCarried(silent = false) {
    const npc = this.carriedNpc;
    if (!npc) return;
    this.carriedNpc = null;
    npc.carried = false;
    if (!npc.dead) {
      npc.position.y = this.world.heightAt(npc.position.x, npc.position.z);
      npc.setState('tied');
    }
    if (!silent) this.ui?.toast(`把 ${npc.name} 放下了。`, '', '铐');
  }

  updateCarried(dt) {
    if (!this.carriedNpc) return;
    const npc = this.carriedNpc;
    if (npc.dead) { this.carriedNpc = null; return; }
    const yaw = this.lookYaw;
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const target = this.player.position.clone().addScaledVector(forward, -1.1).addScaledVector(right, .65);
    npc.position.x = damp(npc.position.x, target.x, 8, dt);
    npc.position.z = damp(npc.position.z, target.z, 8, dt);
    npc.position.y = this.world.heightAt(npc.position.x, npc.position.z);
    npc.group.rotation.y = dampAngle(npc.group.rotation.y, yaw, 6, dt);
    npc.avatar.motion.rotation.z = Math.sin(this.time * 9) * .05;
  }

  // ------------------------------------------------------------ throwables
  throwItem() {
    const def = WEAPONS[this.equipped];
    if (!def || def.kind !== 'throwable' || this.throwCooldown > 0) return;
    this.throwCooldown = def.cooldown || .9;
    const dir = new THREE.Vector3(Math.sin(this.lookYaw) * Math.cos(this.lookPitch), Math.sin(this.lookPitch), Math.cos(this.lookYaw) * Math.cos(this.lookPitch)).normalize();
    const right = new THREE.Vector3(-Math.cos(this.lookYaw), 0, Math.sin(this.lookYaw));
    const start = this.player.position.clone().addScaledVector(dir, .6).addScaledVector(right, .28);
    start.y += 1.25;
    const g = new THREE.Group();
    const isFire = def.id === 'molotov';
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(.065, .08, .25, 8),
      new THREE.MeshStandardMaterial({ color: isFire ? 0xa6c477 : 0x97a9a1, roughness: .35, metalness: .25, transparent: isFire, opacity: isFire ? .8 : 1 }),
    );
    bottle.castShadow = true;
    g.add(bottle);
    if (isFire) {
      const rag = new THREE.Mesh(new THREE.CylinderGeometry(.019, .019, .15, 6), new THREE.MeshStandardMaterial({ color: 0xe7d6b0, roughness: 1 }));
      rag.position.y = .2;
      g.add(rag);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffb53c }));
      flame.position.y = .3;
      flame.scale.y = 1.8;
      g.add(flame);
    } else {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(.081, .081, .06, 8), new THREE.MeshStandardMaterial({ color: 0xdbd2ba, roughness: .8 }));
      band.position.y = .02;
      g.add(band);
    }
    g.position.copy(start);
    this.scene.add(g);
    this.projectiles.push({
      group: g, vel: dir.clone().multiplyScalar(16).add(new THREE.Vector3(0, 3.4, 0)),
      spin: new THREE.Vector3(rand(-5, 5), rand(-5, 5), rand(-5, 5)), type: isFire ? 'molotov' : 'smoke', age: 0,
    });
    this.audio.throwItem();
    this.alertNpcs(this.player.position, 20);
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vel.y -= 17 * dt;
      p.group.position.addScaledVector(p.vel, dt);
      p.group.rotation.x += p.spin.x * dt;
      p.group.rotation.z += p.spin.z * dt;
      const x = p.group.position.x, y = p.group.position.y, z = p.group.position.z;
      const floor = this.world.heightAt(x, z);
      const blocked = this.world.isBlocked(x, z, .08);
      if (y <= floor + .08 || blocked || p.age > 8) {
        const impact = new THREE.Vector3(x, Math.max(floor + .04, y), z);
        if (p.type === 'molotov') {
          this.fx.fireBurst(impact, 1.5);
          this.audio.fireWhoosh();
          this.world.addFirePatch(impact, 4.3, 9);
          this.shakeAmount = Math.max(this.shakeAmount, .25);
        } else {
          this.fx.smokeCloud(impact, 30, 0xf0ede4, 2.7, 30);
          this.audio.throwItem();
          this.world.addSmokeCloud(impact, 6, 11);
        }
        this.scene.remove(p.group);
        p.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
        this.projectiles.splice(i, 1);
      }
    }
  }

  clearProjectiles() {
    for (const p of this.projectiles) {
      this.scene.remove(p.group);
      p.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    }
    this.projectiles = [];
  }

  // ------------------------------------------------------------ interactions & hazards
  shoveNearby() {
    if (this.state !== 'playing' || this.overlay) return;
    if ((this.shoveCooldown || 0) > 0) return;
    this.shoveCooldown = .55;
    const forward = new THREE.Vector3(Math.sin(this.lookYaw), 0, Math.cos(this.lookYaw));
    let shoved = 0;
    for (const npc of this.npcs) {
      if (npc.dead || shoved >= 2) continue;
      const to = npc.position.clone().sub(this.player.position);
      to.y = 0;
      const d = to.length();
      if (d > 2.9 || d < .2) continue;
      to.normalize();
      if (to.dot(forward) < .05) continue;
      npc.hit(1, { dir: to, force: 9, source: 'push' });
      npc.impact.y = 2.4;
      this.fx.starBurst(npc.position.clone().setY(npc.position.y + 1.1), 4);
      shoved++;
    }
    if (shoved) {
      this.audio.hurt();
      this.shake(.09);
    } else {
      this.ui?.toast('前面没人。空气被你推了一下。', '', '✋');
    }
  }

  interact() {
    if (this.carriedNpc) { this.dropCarried(); return; }
    if (this.rodTarget) { this.releaseRod(false); return; }
    const c = this.nearCandidates;
    if (c.phone && c.phone.alive) {
      const npc = c.phone;
      const cash = npc.phoneCash;
      if (npc.takePhoneFromLiving()) {
        this.addMoney(cash, '偷手机');
        this.stats.phones++;
        this.progressTask('phone', 1);
        this.audio.cash();
        this.ui?.toast(`顺走 ${npc.name} 的手机 +${formatMoney(cash)} · “我的手机！”`, 'good', '▣');
        this.fx.floatText(npc.position.clone().setY(npc.position.y + 1.7), `+${formatMoney(cash)}`, { color: '#a9e4bd', size: .82 });
        this.ui?.updateTasks();
      }
      return;
    }
    if (c.tied) { this.pickUpTied(c.tied); return; }
    if (c.body) {
      const npc = c.body;
      const got = npc.lootBody();
      if (got) {
        let total = got.wallet;
        let detail = `钱包 +${formatMoney(got.wallet)}`;
        if (got.phone) {
          total += got.phoneValue;
          detail += ` · 手机 +${formatMoney(got.phoneValue)}`;
          this.stats.phones++;
          this.progressTask('phone', 1);
        }
        this.addMoney(total, '搜刮');
        this.audio.cash();
        this.fx.cashBurst(new THREE.Vector3(npc.position.x, npc.position.y + .8, npc.position.z), 12);
        this.ui?.toast(`搜刮 ${npc.name}：${detail}`, 'good', '¥');
      }
      return;
    }
    if (c.interactable) {
      const item = c.interactable;
      if (item.cooldown > 0) { this.ui?.toast('还在冷却中。', 'bad'); return; }
      item.use?.(this);
      item.cooldown = item.cooldownMax || 2;
      this.audio.click();
      return;
    }
  }

  updateHazards(dt) {
    const now = this.time;
    for (const npc of this.npcs) {
      if (npc.dead) continue;
      const hazard = this.world.getHazardAt(npc.position.x, npc.position.z);
      if (!hazard) continue;
      const ground = this.world.heightAt(npc.position.x, npc.position.z);
      const dangling = npc.state === 'hooked' && npc.position.y > ground + 1.3;
      if (dangling && hazard.type !== 'deepwater') continue;
      switch (hazard.type) {
        case 'lava':
          if (npc.state !== 'burning') npc.catchFire('lava');
          break;
        case 'acid':
          if (npc.state !== 'sinking') npc.sink('acid');
          break;
        case 'quicksand':
          if (npc.state !== 'sinking') npc.sink('quicksand');
          break;
        case 'cement':
          if (npc.state !== 'sinking') npc.sink('cement');
          break;
        case 'fire':
          if (!npc.burning && npc.state !== 'sinking') npc.catchFire('fire');
          break;
        case 'pit':
          if (npc.state !== 'sinking' && !npc.dead) npc.die('pit');
          break;
        case 'deepwater':
          if (npc.state !== 'deepwater' && npc.state !== 'swimming' && !npc.sharkTriggered) npc.enterWater(true, hazard);
          break;
        case 'pool':
          if (npc.state !== 'swimming' && npc.state !== 'deepwater' && !npc.sharkTriggered && npc.waterCooldown <= 0) npc.enterWater(false, hazard);
          break;
        default: break;
      }
      if (npc.state === 'swimming' || npc.state === 'deepwater') {
        npc.waterHazard = hazard;
      }
    }
    // snakes
    for (const snake of this.world.snakes) {
      if (snake.cooldown > 0) continue;
      let victim = null;
      let best = 4.6;
      for (const npc of this.npcs) {
        if (npc.dead || npc.poisoned || npc.state === 'hooked') continue;
        const d = Math.hypot(npc.position.x - snake.x, npc.position.z - snake.z);
        if (d < best && npc.position.y < snake.y + 1.4) { best = d; victim = npc; }
      }
      if (victim) {
        snake.cooldown = 5.2;
        victim.poison();
        this.fx.starBurst(new THREE.Vector3(victim.position.x, victim.position.y + .8, victim.position.z), 8);
        this.toast(`蛇窝开饭了：${victim.name} 被咬了一口。`, '', '☠');
      }
    }
  }

  triggerShark(npc) {
    if (!npc || npc.dead || npc.sharkTriggered) return;
    npc.sharkTriggered = true;
    this.audio.splash();
    this.fx.splash(npc.position.clone().setY(npc.position.y + .1), 0xa7e7e4, 20);
    if (this.world.shark) this.world.moveSharkTo(npc.position.clone());
    this.toast('鲨鱼来活了。它看起来很有礼貌。', '', '🦈');
    setTimeout(() => {
      if (!npc.dead && npc.state === 'deepwater') npc.die('shark', { quick: true });
    }, 1050);
  }

  onNpcDied(npc, cause, opts) {
    if (npc._rewarded) return;
    npc._rewarded = true;
    if (this.carriedNpc === npc) this.carriedNpc = null;
    if (this.rodTarget === npc) this.releaseRod(true);
    if (this.comboTimer > 0) this.combo += 1; else this.combo = 1;
    this.comboTimer = 3.2;
    const comboBonus = Math.min(24, Math.max(0, this.combo - 1) * 4);
    const headBonus = cause === 'headshot' ? 18 : 0;
    const money = npc.bounty + comboBonus + headBonus;
    this.stats.kills++;
    if (headBonus) this.stats.headshots++;
    let hazard = false;
    if (HAZARD_CAUSES.has(cause)) { this.stats.hazardKills++; hazard = true; }
    this.addMoney(money, '放倒小人');
    this.fx.cashBurst(new THREE.Vector3(npc.position.x, npc.position.y + .9, npc.position.z), 10);
    this.fx.floatText(new THREE.Vector3(npc.position.x, npc.position.y + 1.2, npc.position.z), `+${formatMoney(money)}`, { color: '#f4d64e', size: .82 });
    this.ui?.showKillfeed(npc.name, cause, money);
    this.ui?.showHitmarker();
    this.audio.ko();
    this.audio.cash();
    this.progressTask('knock', 1);
    if (hazard) this.progressTask('hazard', 1);
    this.shakeAmount = Math.max(this.shakeAmount, .12);
    if (this.stats.kills === 1) this.ui?.toast('第一位幸运观众已退场。靠近按 E 可以搜刮。', 'good', '✦');
  }

  progressTask(id, amount = 1) {
    let changed = false;
    for (const task of this.tasks) {
      if (task.id !== id || task.done) continue;
      task.progress = Math.min(task.target, task.progress + amount);
      changed = true;
      if (task.progress >= task.target) {
        task.done = true;
        this.addMoney(task.reward, '任务奖励');
        this.ui?.toast(`整活清单完成：${task.label} · +${formatMoney(task.reward)}`, 'good', '✓');
        this.audio.cash();
      }
    }
    if (changed) this.ui?.updateTasks();
  }

  onNpcTied(npc, tool) {
    this.fx.ring(npc.position.clone().setY(npc.position.y + .05), 0xf4d64e, 1.25, .35);
    this.ui?.toast(`${npc.name} 被${tool === 'cuffs' ? '铐' : '捆'}住了。按 E 拖走。`, 'good', tool === 'cuffs' ? '铐' : '绳');
  }

  onNpcScared(npc) {
    this._scaredToastShown = true;
  }

  alertNpcs(position, radius) {
    for (const npc of this.npcs) {
      if (npc.dead || npc.frozen) continue;
      const d = npc.position.distanceTo(position);
      if (d > radius) continue;
      if (['idle', 'wander', 'phone', 'scared'].includes(npc.state)) {
        npc.setState('flee');
        if (chance(.28)) npc.sayRandom(['快跑啊！那个人有枪！', '报警！啊不对，这里没警察！', '别推我！'], 1.7);
      }
    }
  }

  canNpcSeePlayer(npc) {
    const from = npc.position.clone();
    from.y += 1.55;
    const to = this.player.position.clone();
    to.y += 1.1;
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    const hit = this.world.raycastWorld(from, dir, dist);
    return hit.distance >= dist - .55;
  }

  eliminateNear(x, z, radius, cause) {
    for (const npc of [...this.npcs]) {
      if (npc.dead) continue;
      if (Math.hypot(npc.position.x - x, npc.position.z - z) <= radius) {
        this.fx.starBurst(new THREE.Vector3(npc.position.x, npc.position.y + 1.1, npc.position.z), 8);
        npc.die(cause);
      }
    }
  }

  eliminateRect(minX, maxX, minZ, maxZ, cause) {
    for (const npc of [...this.npcs]) {
      if (npc.dead) continue;
      if (npc.position.x >= minX && npc.position.x <= maxX && npc.position.z >= minZ && npc.position.z <= maxZ) {
        npc.die(cause);
      }
    }
  }

  teleportToSpawn() {
    const s = this.world.spawn;
    this.player.position.set(s.x, this.world.heightAt(s.x, s.z), s.z);
    this.player.velY = 0;
    this.player.velX = 0;
    this.player.velZ = 0;
    this.player.onGround = true;
    this.lookYaw = s.yaw;
    this.lookPitch = .05;
    this.setGameCamera(true);
    this.fx.poof(this.player.position.clone().setY(this.player.position.y + .8), 0xfff3cd);
  }

  showFatal(err) {
    const loading = document.getElementById('loading-screen');
    if (loading) {
      loading.classList.remove('gone');
      loading.innerHTML = `<div style="max-width:520px;text-align:center;padding:24px;line-height:1.8;font-family:sans-serif;color:#f7f1df"><h2 style="color:#f4d64e">小人乐园加载失败</h2><p>你的浏览器可能没有开启 WebGL。</p><p style="font-size:11px;opacity:.5">${String(err).slice(0, 240)}</p></div>`;
    }
  }

  // ------------------------------------------------------------ debug
  exposeDebug() {
    window.__game = this;
    window.__lw = {
      start: (map = 'meadow') => { this.ui?.startGame?.(); this.startGame(map); },
      switchMap: (map) => this.switchMap(map),
      setMoney: (n) => { this.money = n; this.ui?.refreshMoney(true); },
      buy: (id) => this.buyItem(id),
      equip: (id) => this.equip(id),
      spawn: (n = 1) => { const arr = []; for (let i = 0; i < n; i++) arr.push(this.spawnRandomNpc({ minDistance: 4, silent: false })); return arr; },
      killAll: (cause = 'gun') => { for (const n of [...this.npcs]) if (!n.dead) n.die(cause); },
      hit: (id, damage = 45, head = false) => { const n = this.npcs.find(x => x.id === id); if (n) return n.hit(damage, { head, source: head ? 'headshot' : 'gun', dir: new THREE.Vector3(0, 0, 1), force: 2 }); return false; },
      aimAt: (id) => this.debugAimAt(id),
      look: (yaw, pitch = .05) => { this.lookYaw = yaw; this.lookPitch = pitch; },
      teleport: (x, z) => { this.player.position.x = x; this.player.position.z = z; this.player.position.y = this.world.heightAt(x, z); },
      openPhone: () => this.ui?.openPhone(),
      openShop: () => this.ui?.openShop(),
      closePhone: () => this.ui?.closePhone(),
      menu: () => this.ui?.backToMenu(),
      state: () => ({ state: this.state, overlay: this.overlay, money: this.money, alive: this.npcs.filter(n => !n.dead).length, map: this.world?.mapId, equipped: this.equipped }),
      npcs: () => this.npcs.map(n => ({ id: n.id, name: n.name, gender: n.gender, state: n.state, x: +n.position.x.toFixed(1), z: +n.position.z.toFixed(1), hp: n.health, hasPhone: n.hasPhone })),
      task: (id) => this.progressTask(id, 1),
      reset: () => { this.money = STARTING_MONEY; this.owned = new Set(STARTING_ITEMS); this.equipped = 'pistol'; this.ensureWeaponModels(); this.ui?.refreshMoney(true); this.ui?.buildHotbar(); },
      pauseRender: () => { this.renderPaused = true; },
      resumeRender: () => { this.renderPaused = false; this.lastFrame = performance.now(); },
      renderOnce: () => this.renderer.render(this.scene, this.camera),
      tick: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { this.time += dt; if (this.state === 'playing') this.updatePlaying(dt); else if (this.state === 'menu') { this.menuTime += dt; this.updateMenu(dt); } } this.renderer.render(this.scene, this.camera); },
      pick: (sx, sy) => {
        const rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1), this.camera);
        const hits = rc.intersectObjects([this.scene], true).slice(0, 6);
        return hits.map(h => ({ name: h.object.name || h.object.type, parent: h.object.parent?.name || '', pos: h.point.toArray().map(v => +v.toFixed(1)), dist: +h.distance.toFixed(1), mat: h.object.material?.name || h.object.material?.type, geo: h.object.geometry?.type }));
      },
    };
  }

  debugAimAt(id) {
    const npc = this.npcs.find(n => n.id === id) || this.npcs[0];
    if (!npc) return;
    for (let i = 0; i < 12; i++) {
      this.updateCamera(1, true);
      const from = this.camera.position.clone();
      const to = new THREE.Vector3(npc.position.x, npc.position.y + 1.05, npc.position.z);
      const dir = to.sub(from).normalize();
      this.lookYaw = Math.atan2(dir.x, dir.z);
      this.lookPitch = Math.asin(clamp(dir.y, -.99, .99));
    }
    this.updateCamera(1, true);
    this.updateAim();
  }
}
