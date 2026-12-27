import * as THREE from 'three';
import {
  TAU, clamp, damp, dampAngle, lerp, rand, randInt, choose, chance,
} from './utils.js';
import { MAPS, FEAR_LINES, HURT_LINES, IDLE_LINES, TIED_LINES, HOOK_LINES, HAZARD_LINES, PANIC_LINES } from './config.js';
import {
  makeHumanStyle, buildAvatar, animateAvatar, setAvatarDeadPose, makeBubbleSprite, makePersonLabel, disposeAvatar, mat,
} from './humanoid.js';
import { buildPhoneDrop } from './weapons.js';

const JOB_VALUE = {
  '人气主播': 1.22, '女团练习生': 1.2, '旅行博主': 1.15, '平面模特': 1.12, 'rapper': 1.08,
  '程序员': 1.05, '产品经理': 1.02, '建筑设计师': 1.04, '医生': 1.1,
};
const STATE_LABEL = {
  idle: '在发呆', wander: '在散步', phone: '在刷手机', scared: '举手投降', flee: '撒腿就跑',
  hurt: '呲牙咧嘴', tied: '被捆住了', hooked: '被钓在半空', dead: '已放倒', burning: '烫烫烫烫',
  sinking: '正在下沉', poisoned: '被蛇咬了', swimming: '在扑腾', deepwater: '掉进深水区',
  carried: '被拎着', shark: '鲨鱼外卖已签收',
};

export class Npc {
  constructor(game, opts = {}) {
    this.game = game;
    this.id = ++game.npcSerial;
    this.style = makeHumanStyle({
      theme: opts.theme || game.world.mapId,
      gender: opts.gender,
      job: opts.job,
      hasPhone: opts.hasPhone,
      name: opts.name,
      hairStyle: opts.hairStyle,
    });
    this.name = this.style.name;
    this.job = this.style.job;
    this.gender = this.style.gender;
    this.theme = opts.theme || game.world.mapId;
    this.avatar = buildAvatar(this.style);
    this.group = this.avatar.group;
    this.position = this.group.position;
    this.spawnPoint = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
    this.yaw = opts.yaw ?? rand(-Math.PI, Math.PI);
    const w = game.world;
    let x = opts.x ?? rand(-10, 10);
    let z = opts.z ?? rand(-10, 10);
    for (let i = 0; i < 10; i++) {
      if (!w.isBlocked(x, z, .42)) break;
      x += rand(-2.4, 2.4);
      z += rand(-2.4, 2.4);
    }
    x = clamp(x, w.bounds.minX + 1, w.bounds.maxX - 1);
    z = clamp(z, w.bounds.minZ + 1, w.bounds.maxZ - 1);
    const y = w.heightAt(x, z);
    this.position.set(x, y, z);
    this.spawnPoint.set(x, y, z);
    this.group.rotation.y = this.yaw;
    game.actorsRoot.add(this.group);

    this.health = 100;
    this.maxHealth = 100;
    this.radius = .34;
    this.state = opts.state || (chance(.3) ? 'phone' : 'idle');
    this.stateTime = 0;
    this.age = 0;
    this.phase = rand(0, 20);
    this.home = { x, z, r: rand(5, 12) };
    this.moveSpeed = rand(.8, 1.35);
    this.walkTarget = new THREE.Vector3();
    this.hasTarget = false;
    this.velocity = new THREE.Vector3();
    this.impact = new THREE.Vector3();
    this.fearTimer = 0;
    this.fearCheck = rand(.2, .9);
    this.talkTimer = rand(2, 6);
    this.wanderTimer = rand(.5, 2.5);
    this.scareSeen = false;
    this.tied = false;
    this.tiedTool = null;
    this.hooked = false;
    this.carried = false;
    this.burning = false;
    this.sinking = false;
    this.poisoned = false;
    this.spokenHazard = false;
    this.dead = false;
    this.deathTime = 0;
    this.deathVy = 0;
    this.deathSpin = 0;
    this.removeTimer = 0;
    this.looted = false;
    this.phoneTaken = false;
    this.hasPhone = !!this.style.hasPhone;
    this.walletCash = randInt(16, 46);
    this.phoneCash = randInt(28, 58);
    this.bounty = Math.round(randInt(55, 88) * (JOB_VALUE[this.job] || 1) * (game.world.map.reward || 1));
    this.frozen = opts.frozen ?? false;
    this.menuPose = opts.menuPose || 'idle';
    this.phoneDropMesh = null;
    this.restraints = [];
    this.glow = null;
    this.bubble = null;
    this.bubbleTimer = 0;
    this.walkPhase = rand(0, TAU);
    this.aimFocus = null;
    this.speedNow = 0;
    this.lastBlocked = 0;
    this.nameTag = makePersonLabel(this.name, this.job);
    this.nameTag.position.copy(this.position);
    this.nameTag.position.y += 2.02;
    this.game.scene.add(this.nameTag);
    this.swimTimer = 0;
    this.deepwater = false;
    this.waterHazard = null;
    this.hitFlash = 0;
    this.attacker = null;
    this.fireCause = 'fire';
    this.waterCooldown = 0;
    this.sharkTriggered = false;

    // initialised poses
    this.chooseWanderTarget();
    if (this.state === 'phone') this.phoneOn();
    if (chance(.12)) this.say(choose(IDLE_LINES), 2.4);
    // phone drop glow ring
  }

  get isTargetable() { return !this.dead; }
  get alive() { return !this.dead; }
  get isSpecialState() {
    return ['dead', 'burning', 'sinking', 'poisoned', 'swimming', 'deepwater', 'hooked', 'carried'].includes(this.state);
  }

  phoneOn() {
    if (!this.hasPhone) { this.state = 'idle'; return; }
    this.state = 'phone';
    this.stateTime = 0;
  }

  chooseWanderTarget() {
    let attempts = 0;
    do {
      const a = rand(0, TAU);
      const rr = rand(1.4, this.home.r);
      this.walkTarget.set(clamp(this.home.x + Math.cos(a) * rr, this.game.world.bounds.minX + 1.2, this.game.world.bounds.maxX - 1.2), 0, clamp(this.home.z + Math.sin(a) * rr, this.game.world.bounds.minZ + 1.2, this.game.world.bounds.maxZ - 1.2));
      attempts++;
    } while (this.game.world.isBlocked(this.walkTarget.x, this.walkTarget.z, .45) && attempts < 8);
    this.hasTarget = true;
    this.wanderTimer = rand(2.8, 7);
  }

  setState(state) {
    if (this.dead) return;
    if (this.state === state) return;
    const prev = this.state;
    this.state = state;
    this.stateTime = 0;
    this.scareSeen = state === 'scared' || state === 'flee';
    if (state !== 'hooked' && this.game.rodTarget === this) this.game.releaseRod(false);
    if (state !== 'carried') this.carried = false;
    if (state === 'flee') {
      this.hasTarget = false;
      this.moveSpeed = rand(2.9, 3.9);
    }
    if (state === 'idle' || state === 'wander') {
      this.moveSpeed = rand(.8, 1.35);
      this.chooseWanderTarget();
    }
    if (state !== 'scared' && state !== 'flee') this.scareSeen = false;
    if (prev === 'phone' && state !== 'phone') {
      // phone goes in pocket
    }
  }

  say(text, duration = 2.4, color = null) {
    if (!text) return;
    if (this.bubble) {
      this.game.scene.remove(this.bubble);
      this.bubble.material.map?.dispose();
      this.bubble.material.dispose();
      this.bubble = null;
    }
    const activeBubbles = this.game.npcs.reduce((n, x) => n + (x.bubble ? 1 : 0), 0);
    if (!this.bubble && activeBubbles >= 3) return;
    const sprite = makeBubbleSprite(text, {
      bg: color || (this.state === 'scared' ? '#22291d' : '#1d251a'),
      color: '#f7f1df',
    });
    sprite.position.copy(this.position);
    sprite.position.y += 2.15;
    this.bubble = sprite;
    this.bubbleTimer = duration;
    this.game.scene.add(sprite);
  }

  sayRandom(lines, duration = 2.4) {
    this.say(choose(lines), duration);
  }

  // ---------------------------------------------------------- combat
  getHitParts() {
    const p = this.position;
    const tilt = this.avatar.motion.rotation.z;
    if (this.dead) {
      // lying: hit spheres near the body
      return [
        { type: 'head', center: new THREE.Vector3(p.x + Math.sin(this.group.rotation.y + tilt) * 1.35, p.y + .72, p.z + Math.cos(this.group.rotation.y + tilt) * 1.35), radius: .3 },
        { type: 'body', center: new THREE.Vector3(p.x + Math.sin(this.group.rotation.y + tilt) * .65, p.y + .55, p.z + Math.cos(this.group.rotation.y + tilt) * .65), radius: .48 },
      ];
    }
    return [
      { type: 'head', center: new THREE.Vector3(p.x, p.y + 1.58, p.z), radius: .27 },
      { type: 'body', center: new THREE.Vector3(p.x, p.y + 1.03, p.z), radius: .42 },
    ];
  }

  hit(damage, { head = false, dir = null, force = 2, source = 'gun' } = {}) {
    if (this.dead) return false;
    const dmg = Math.round(damage);
    this.health -= dmg;
    this.hitFlash = .16;
    this.attacker = source;
    if (this.bubbleTimer <= .2) this.say(choose(HURT_LINES), 1.35);
    if (head && chance(.6)) this.game.fx.starBurst(new THREE.Vector3(this.position.x, this.position.y + 1.65, this.position.z), 6);
    const hitPos = head ? new THREE.Vector3(this.position.x, this.position.y + 1.56, this.position.z) : new THREE.Vector3(this.position.x, this.position.y + 1.02, this.position.z);
    this.game.fx.burst(hitPos, {
      count: head ? 15 : 9, colors: [0xffec91, 0xffb95d, 0xfff8dd, 0xffd0ce],
      speed: 3.2, life: .45, size: head ? 9 : 6, gravity: -8,
    });
    if (dir) {
      this.impact.addScaledVector(dir, force);
      this.impact.y = Math.max(this.impact.y, .3);
    }
    if (this.health <= 0) {
      this.die(source, { head, dir, force });
      return true;
    }
    this.game.audio.hurt();
    if (this.state === 'phone') this.phoneOff();
    if (this.state === 'hooked') {
      this.stateTime = 0;
      this.game.fx.floatText(new THREE.Vector3(this.position.x, this.position.y + 1.3, this.position.z), choose(['哎哟！', '别打了！', '我招！']), { color: '#ffb583', size: .72, life: .9 });
      return false;
    }
    if (this.tied) {
      this.stateTime = 0;
      return false;
    }
    if (this.state !== 'burning' && this.state !== 'sinking' && this.state !== 'deepwater') {
      this.setState('hurt');
      this.stateTime = 0;
      this.scareSeen = true;
      this.game.audio.hurt();
      this.game.alertNpcs(this.position, 18);
    }
    return false;
  }

  phoneOff() {
    if (this.avatar.phoneProp) this.avatar.phoneProp.visible = false;
  }

  die(cause = 'gun', opts = {}) {
    if (this.dead) return;
    this.dead = true;
    this.state = 'dead';
    this.stateTime = 0;
    this.deathTime = 0;
    this.deathVy = opts.quick ? 0 : rand(1.2, 2.8);
    this.deathSpin = rand(-1.5, 1.5);
    this.health = 0;
    this.hooked = false;
    this.carried = false;
    this.tied = false;
    this.burning = false;
    this.sinking = false;
    this.frozen = false;
    if (this.game.rodTarget === this) this.game.releaseRod(false);
    if (this.bubble) {
      this.game.scene.remove(this.bubble);
      this.bubble.material.map?.dispose();
      this.bubble.material.dispose();
      this.bubble = null;
    }
    if (this.nameTag) this.nameTag.visible = false;
    // put the avatar on the floor
    setAvatarDeadPose(this.avatar);
    this.group.rotation.x = 0;
    this.group.rotation.z = 0;
    const g = this.game.world.heightAt(this.position.x, this.position.z);
    this.position.y = g;
    this.avatar.motion.position.y = .23 + (opts.quick ? 0 : rand(0, .2));
    if (this.avatar.phoneProp) this.avatar.phoneProp.visible = false;
    if (this.hasPhone) this.makePhoneDrop();
    // final cartoon flourish
    this.game.fx.starBurst(new THREE.Vector3(this.position.x, this.position.y + 1.0, this.position.z), 8);
    this.game.fx.confetti(new THREE.Vector3(this.position.x, this.position.y + 1.2, this.position.z), randInt(8, 16));
    if (cause === 'shark') {
      this.game.fx.splash(new THREE.Vector3(this.position.x, this.position.y + .2, this.position.z), 0xa7e7e4, 24);
      this.avatar.group.visible = false;
    } else if (cause === 'acid') {
      this.game.fx.smokeCloud(new THREE.Vector3(this.position.x, this.position.y + .4, this.position.z), 15, 0xbdea80, .8, 20);
    } else if (cause === 'lava' || cause === 'fire') {
      this.game.fx.fireBurst(new THREE.Vector3(this.position.x, this.position.y + .7, this.position.z), 1.3);
    } else if (cause === 'quicksand' || cause === 'cement') {
      this.game.fx.dust(new THREE.Vector3(this.position.x, this.position.y + .3, this.position.z), 15, 0xb6a277, 14);
    } else if (cause === 'pit') {
      this.game.fx.dust(new THREE.Vector3(this.position.x, this.position.y + .3, this.position.z), 9, 0x6d6353, 14);
    }
    this.removeTimer = 36;
    this.game.onNpcDied(this, cause, opts);
  }

  makePhoneDrop() {
    if (this.phoneDropMesh) return;
    const mesh = buildPhoneDrop(this.style.phoneColor || 0x26292c);
    mesh.position.set(this.position.x + .45, this.game.world.heightAt(this.position.x + .45, this.position.z + .3) + .025, this.position.z + .3);
    mesh.rotation.set(-Math.PI / 2, 0, rand(0, TAU));
    mesh.scale.setScalar(1.45);
    this.game.scene.add(mesh);
    this.phoneDropMesh = mesh;
    // glow sprite / ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(.26, .42, 20),
      new THREE.MeshBasicMaterial({ color: 0xf4d64e, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(mesh.position);
    ring.position.y += .013;
    this.game.scene.add(ring);
    this.phoneGlow = ring;
  }

  removePhoneDrop() {
    if (this.phoneDropMesh) {
      // geometry and body material are shared with the weapon/prop libraries;
      // do not dispose them here or every other gun could lose its buffer.
      this.game.scene.remove(this.phoneDropMesh);
      this.phoneDropMesh = null;
    }
    if (this.phoneGlow) {
      this.game.scene.remove(this.phoneGlow);
      this.phoneGlow.geometry.dispose();
      this.phoneGlow.material.dispose();
      this.phoneGlow = null;
    }
  }

  // ---------------------------------------------------------- interaction
  tie(tool = 'cuffs', byPlayer = true) {
    if (this.dead || this.state === 'burning' || this.state === 'sinking' || this.state === 'deepwater') return false;
    if (this.tied) return false;
    if (this.state === 'hooked') this.game.releaseRod(false);
    this.tied = true;
    this.tiedTool = tool;
    this.hooked = false;
    this.carried = false;
    this.setState('tied');
    this.hasTarget = false;
    this.moveSpeed = 0;
    this.say(choose(TIED_LINES), 2.8);
    this.addRestraints(tool);
    this.game.audio.clickCuff();
    this.game.fx.ring(new THREE.Vector3(this.position.x, this.position.y + .05, this.position.z), 0xf4d64e, 1.2, .35);
    this.game.fx.floatText(new THREE.Vector3(this.position.x, this.position.y + 1.6, this.position.z), tool === 'cuffs' ? '咔哒！' : '绑住了！', { color: '#f4d64e', size: .8 });
    if (byPlayer && this.game.onNpcTied) this.game.onNpcTied(this, tool);
    return true;
  }

  addRestraints(tool) {
    const m = new THREE.MeshStandardMaterial({ color: tool === 'cuffs' ? 0xbfcbd0 : 0xb59363, roughness: .4, metalness: tool === 'cuffs' ? .75 : 0, emissive: 0x111111 });
    const torusGeo = new THREE.TorusGeometry(1, .12, 5, 14);
    for (const hand of [this.avatar.armL.hand, this.avatar.armR.hand]) {
      const ring = new THREE.Mesh(torusGeo, m);
      ring.scale.set(.064, .064, .07);
      ring.rotation.set(Math.PI / 2, 0, 0);
      ring.position.y = -.01;
      ring.castShadow = true;
      hand.add(ring);
      this.restraints.push(ring);
    }
    if (tool === 'rope') {
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(torusGeo, m);
        ring.scale.set(.16, .1, .21);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 1.04 + i * .07, 0);
        ring.castShadow = true;
        this.avatar.motion.add(ring);
        this.restraints.push(ring);
      }
    }
    this.restraintMaterial = m;
  }

  hook() {
    if (this.dead || this.hooked) return false;
    if (this.state === 'sinking') return false;
    if (this.tied) {
      // can hook tied people too, but prefer tied state? let's not
    }
    this.hooked = true;
    this.carried = false;
    this.setState('hooked');
    this.say(choose(HOOK_LINES), 2.7);
    this.game.audio.hook();
    this.game.fx.starBurst(new THREE.Vector3(this.position.x, this.position.y + 1.4, this.position.z), 5);
    return true;
  }

  releaseHook() {
    if (!this.hooked) return;
    this.hooked = false;
    if (this.dead) return;
    this.setState(this.tied ? 'tied' : 'scared');
    this.position.y = this.game.world.heightAt(this.position.x, this.position.z);
  }

  catchFire(cause = 'fire') {
    if (this.dead || this.burning) return false;
    this.burning = true;
    this.fireCause = cause;
    this.tied = false;
    this.hooked = false;
    this.setState('burning');
    this.say(choose(HAZARD_LINES), 2.5);
    this.game.fx.fireBurst(new THREE.Vector3(this.position.x, this.position.y + .8, this.position.z), 1.1);
    this.game.audio.fireWhoosh();
    this.stateTime = 0;
    return true;
  }

  sink(type = 'quicksand') {
    if (this.dead || this.sinking) return false;
    this.sinking = true;
    this.hooked = false;
    this.tied = false;
    this.setState('sinking');
    this.startSinkY = this.position.y;
    this.sinkKind = type;
    this.say(type === 'quicksand' ? 'HELP! 我陷进去了！' : type === 'cement' ? '这水泥怎么还没干？！' : '这水怎么是绿色的？！', 2.6);
    this.game.audio.splash();
    if (type === 'acid') this.game.fx.smokeCloud(new THREE.Vector3(this.position.x, this.position.y + .3, this.position.z), 12, 0xbdea80, .7, 16);
    else this.game.fx.dust(new THREE.Vector3(this.position.x, this.position.y + .1, this.position.z), 14, 0xb2a073, 14);
    return true;
  }

  poison() {
    if (this.dead || this.poisoned) return false;
    this.poisoned = true;
    this.setState('poisoned');
    this.say('哎哟！有蛇！', 2);
    this.game.fx.starBurst(new THREE.Vector3(this.position.x, this.position.y + 1.2, this.position.z), 6);
    this.game.audio.hurt();
    return true;
  }

  enterWater(deep = false, hazard = null) {
    if (this.dead) return;
    this.waterHazard = hazard;
    this.deepwater = deep;
    if (this.state === 'swimming' || this.state === 'deepwater') return;
    this.setState(deep ? 'deepwater' : 'swimming');
    this.swimTimer = 0;
    this.tied = false;
    this.hooked = false;
    this.say(deep ? 'HELP! 这里好深！' : '噗——谁把泳池修这儿的？', 2.2);
    this.game.fx.splash(new THREE.Vector3(this.position.x, this.position.y + .1, this.position.z), 0xa2e4e7, deep ? 18 : 10);
    this.game.audio.splash();
  }

  leaveWater() {
    if (this.state !== 'swimming') return;
    this.deepwater = false;
    const h = this.waterHazard;
    if (h) {
      const a = Math.atan2(this.position.z - h.z, this.position.x - h.x);
      const tx = h.x + Math.cos(a) * (h.radius + 1.1);
      const tz = h.z + Math.sin(a) * (h.radius + 1.1);
      if (!this.game.world.isBlocked(tx, tz, .35)) {
        this.position.x = tx;
        this.position.z = tz;
        this.position.y = this.game.world.heightAt(tx, tz);
      }
    }
    this.waterCooldown = 3.5;
    this.setState('flee');
    this.say('不游了不游了！', 2);
  }

  takePhoneFromLiving() {
    if (!this.alive || !this.hasPhone || this.phoneTaken) return false;
    this.hasPhone = false;
    this.phoneTaken = true;
    if (this.avatar.phoneProp) this.avatar.phoneProp.visible = false;
    this.say('我手机！还我手机！', 2.4);
    this.setState('flee');
    this.game.fx.floatText(new THREE.Vector3(this.position.x, this.position.y + 1.6, this.position.z), '手机到手', { color: '#a9e4bd', size: .74 });
    return true;
  }

  canStealPhone() {
    return this.alive && this.hasPhone && !this.phoneTaken && this.state !== 'hooked' && this.state !== 'carried';
  }

  lootBody() {
    if (!this.dead || this.looted) return null;
    this.looted = true;
    const got = { wallet: this.walletCash, phone: false, phoneValue: 0 };
    if (this.hasPhone && !this.phoneTaken) {
      got.phone = true;
      got.phoneValue = this.phoneCash;
      this.hasPhone = false;
      this.phoneTaken = true;
      this.removePhoneDrop();
    }
    this.lootedAt = this.age;
    return got;
  }

  canLoot() {
    return this.dead && !this.looted;
  }

  getStateLabel() {
    return STATE_LABEL[this.state] || '在发呆';
  }

  setFrozen(frozen) {
    this.frozen = frozen;
    if (frozen) {
      this.hasTarget = false;
      this.velocity.set(0, 0, 0);
      if (this.state !== 'phone') this.setState('idle');
    }
  }

  // ---------------------------------------------------------- update
  update(dt, time) {
    this.age += dt;
    this.stateTime += dt;
    this.waterCooldown = Math.max(0, this.waterCooldown - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.bubble) {
      this.bubbleTimer -= dt;
      const groundY = this.dead ? this.position.y + 1.1 : this.position.y + 2.18;
      this.bubble.position.set(this.position.x, groundY, this.position.z);
      const s = 1 + Math.sin(time * 4) * .01;
      this.bubble.scale.set(1.5 * s, .75 * s, 1);
      this.bubble.visible = !this.game.isScoped;
      if (this.bubbleTimer <= 0) {
        this.game.scene.remove(this.bubble);
        this.bubble.material.map?.dispose();
        this.bubble.material.dispose();
        this.bubble = null;
      }
    }
    if (this.nameTag) {
      const cam = this.game.camera?.position;
      const d = cam ? cam.distanceTo(this.position) : 9;
      this.nameTag.visible = !this.dead && !this.bubble && ['idle', 'wander', 'phone'].includes(this.state) && !this.game.isScoped && this.game.state === 'playing' && d > 3.8 && d < 20;
      this.nameTag.position.set(this.position.x, this.position.y + 2.03, this.position.z);
    }
    if (this.glow) {
      this.glow.position.copy(this.position);
      this.glow.position.y += .06;
      this.glow.material.opacity = .18 + .12 * Math.sin(time * 3 + this.phase);
    }
    if (this.phoneGlow) {
      this.phoneGlow.material.opacity = .25 + .12 * Math.sin(time * 2.5 + this.phase);
      this.phoneGlow.rotation.z += dt * .35;
    }
    if (this.phoneDropMesh) {
      this.phoneDropMesh.rotation.z += dt * .7;
      this.phoneDropMesh.position.y = this.game.world.heightAt(this.phoneDropMesh.position.x, this.phoneDropMesh.position.z) + .08 + Math.sin(time * 2 + this.phase) * .025;
    }

    if (this.dead) {
      this.updateDead(dt, time);
      return;
    }

    if (this.frozen) {
      this.speedNow = 0;
      // menu cast: look nice, maybe use phone
      const pose = this.menuPose === 'phone' && this.hasPhone ? 'phone' : 'idle';
      if (pose === 'phone' && !this.hasPhone) {
        animateAvatar(this.avatar, 'idle', dt, time, { phase: this.phase, stationary: true, lookYaw: -this.group.rotation.y * 0 });
      } else {
        animateAvatar(this.avatar, pose, dt, time, { phase: this.phase, stationary: true });
      }
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z);
      this.updateRootY();
      return;
    }

    if (this.state === 'hooked') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'hooked', dt, time, { phase: this.phase });
      // position controlled by game rod; only tell them HELP occasionally
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) { this.talkTimer = rand(3, 5.5); this.sayRandom(HOOK_LINES, 2.6); }
      this.updateRootY();
      return;
    }
    if (this.state === 'carried') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'tied', dt, time, { phase: this.phase });
      this.updateRootY();
      return;
    }
    if (this.state === 'tied') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'tied', dt, time, { phase: this.phase });
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) { this.talkTimer = rand(4, 8); this.sayRandom(TIED_LINES, 2.4); }
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z);
      return;
    }
    if (this.state === 'burning') {
      this.speedNow = 2.2;
      this.stateTime += 0;
      animateAvatar(this.avatar, 'burn', dt, time, { phase: this.phase });
      const a = this.phase + time * 2;
      this.move((Math.sin(a) * .8), Math.cos(a) * .8, dt);
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z);
      this.game.fx.fire(new THREE.Vector3(this.position.x, this.position.y + .8, this.position.z), 1);
      if (this.stateTime > 1.6) this.die(this.fireCause || 'fire');
      return;
    }
    if (this.state === 'sinking') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'sink', dt, time, { phase: this.phase });
      const sinkTime = this.stateTime;
      const depth = clamp(sinkTime / (this.sinkKind === 'acid' ? 1.6 : 3), 0, 1);
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z) - depth * 1.05;
      this.avatar.motion.rotation.z = Math.sin(sinkTime * 3 + this.phase) * .12;
      if (chance(dt * 3)) this.game.fx.dust(new THREE.Vector3(this.position.x + rand(-.3, .3), this.position.y + .05, this.position.z + rand(-.3, .3)), 1, this.sinkKind === 'acid' ? 0xbfe56c : 0xb4a074, 8);
      if (sinkTime > (this.sinkKind === 'acid' ? 1.8 : 3.1)) this.die(this.sinkKind);
      return;
    }
    if (this.state === 'poisoned') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'hurt', dt, time, { phase: this.phase, hurtTime: this.stateTime });
      this.group.rotation.z = Math.sin(this.stateTime * 14) * .05;
      if (this.stateTime > 2.4) this.die('snake');
      return;
    }
    if (this.state === 'swimming') {
      this.speedNow = 0;
      this.swimTimer += dt;
      animateAvatar(this.avatar, 'hooked', dt, time, { phase: this.phase });
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z) - .68 + Math.sin(time * 2.2 + this.phase) * .08;
      this.avatar.motion.rotation.z = Math.sin(time * 1.1 + this.phase) * .06;
      if (this.swimTimer > 4.8) {
        this.position.y = this.game.world.heightAt(this.position.x, this.position.z);
        this.avatar.motion.rotation.z = 0;
        this.leaveWater();
      }
      return;
    }
    if (this.state === 'deepwater') {
      this.speedNow = 0;
      this.swimTimer += dt;
      animateAvatar(this.avatar, this.swimTimer > 1.4 ? 'sink' : 'hooked', dt, time, { phase: this.phase });
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z) - .75 + Math.sin(time * 2.5) * .1;
      if (this.swimTimer > 1.8 && !this.spokenHazard) {
        this.spokenHazard = true;
        this.say('HELP! 有鲨鱼！', 2.2);
        this.game.triggerShark(this);
      }
      return;
    }

    // fear / AI
    this.fearCheck -= dt;
    if (this.fearCheck <= 0) {
      this.fearCheck = rand(.35, .75);
      this.checkFear();
    }

    if (this.state === 'hurt') {
      this.speedNow = 0;
      const decay = Math.exp(-dt * 5.2);
      this.impact.multiplyScalar(decay);
      this.move(this.impact.x, this.impact.z, dt);
      animateAvatar(this.avatar, 'hurt', dt, time, { phase: this.phase, hurtTime: this.stateTime });
      if (this.stateTime > .42) {
        this.impact.set(0, 0, 0);
        if (this.tied) this.setState('tied');
        else this.setState('flee');
      }
      this.updateRootY();
      return;
    }

    if (this.state === 'scared') {
      this.speedNow = 0;
      const toPlayer = this.game.player.position.clone().sub(this.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      this.faceTowards(this.game.player.position.x, this.game.player.position.z, dt, 6);
      animateAvatar(this.avatar, 'scared', dt, time, { phase: this.phase });
      if (dist < 3.2 && dist > .01) {
        toPlayer.normalize();
        this.move(-toPlayer.x * .48, -toPlayer.z * .48, dt);
        this.group.rotation.y = Math.atan2(-toPlayer.x, -toPlayer.z);
      }
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z);
      if (this.stateTime > rand(0, 0)) {
        if (this.stateTime > 4.2) this.setState('idle');
        else if (this.stateTime > 1.1 && chance(dt * .28)) {
          this.setState('flee');
          this.sayRandom(PANIC_LINES, 2.2);
        }
      }
      return;
    }

    if (this.state === 'flee') {
      this.stateTime += 0; // stateTime already incremented
      const away = this.position.clone().sub(this.game.player.position);
      away.y = 0;
      if (away.lengthSq() < .01) away.set(rand(-1, 1), 0, rand(-1, 1));
      away.normalize();
      const arc = Math.sin(this.stateTime * 2.2 + this.phase) * .55;
      const nx = away.x * Math.cos(arc) - away.z * Math.sin(arc);
      const nz = away.x * Math.sin(arc) + away.z * Math.cos(arc);
      const speed = this.moveSpeed;
      const moved = this.move(nx * speed, nz * speed, dt);
      this.speedNow = moved ? speed : 0;
      if (!moved) {
        this.stateTime += .5;
        this.lastBlocked = this.age;
      }
      this.faceTowards(this.position.x + nx, this.position.z + nz, dt, 9);
      animateAvatar(this.avatar, 'flee', dt, time, { phase: this.phase });
      this.updateRootY();
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) { this.talkTimer = rand(2.5, 5); if (chance(.45)) this.sayRandom(PANIC_LINES, 1.8); }
      if (this.stateTime > 5.2) {
        this.setState('scared');
        this.stateTime = 0;
        this.moveSpeed = rand(.8, 1.35);
      }
      return;
    }

    if (this.state === 'phone') {
      this.speedNow = 0;
      animateAvatar(this.avatar, 'phone', dt, time, { phase: this.phase, stationary: true });
      this.group.position.y = this.game.world.heightAt(this.position.x, this.position.z);
      this.faceTowards(this.position.x + Math.sin(this.yaw + Math.PI) * 2, this.position.z + Math.cos(this.yaw + Math.PI) * 2, dt, 2);
      if (this.stateTime > rand(5, 8)) {
        this.state = 'idle';
        this.stateTime = 0;
        this.hasTarget = true;
        this.chooseWanderTarget();
      }
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) { this.talkTimer = rand(4, 8); this.sayRandom(IDLE_LINES, 2.1); }
      return;
    }

    // idle + wander
    if (!this.hasTarget) this.chooseWanderTarget();
    const toTarget = this.walkTarget.clone().sub(this.position);
    toTarget.y = 0;
    const d = toTarget.length();
    if (d < .55 || this.wanderTimer <= 0) {
      this.state = 'idle';
      this.hasTarget = false;
      if (chance(.34) && this.hasPhone) {
        this.state = 'phone';
        this.stateTime = 0;
        this.talkTimer = rand(1, 3);
        return;
      }
      this.chooseWanderTarget();
    } else {
      toTarget.normalize();
      const speed = .9;
      const moved = this.move(toTarget.x * speed, toTarget.z * speed, dt);
      this.speedNow = moved ? speed : 0;
      if (!moved) { this.hasTarget = false; this.wanderTimer = 0; }
      this.faceTowards(this.walkTarget.x, this.walkTarget.z, dt, 4);
      animateAvatar(this.avatar, 'walk', dt, time, { phase: this.phase, speed: .9 });
      this.wanderTimer -= dt;
      this.updateRootY();
      this.talkTimer -= dt;
      if (this.talkTimer <= 0) {
        this.talkTimer = rand(6, 12);
        if (chance(.2)) this.sayRandom(IDLE_LINES, 1.8);
      }
      return;
    }
    this.speedNow = 0;
    animateAvatar(this.avatar, 'idle', dt, time, { phase: this.phase });
    this.updateRootY();
    this.talkTimer -= dt;
    if (this.talkTimer <= 0) {
      this.talkTimer = rand(7, 13);
      if (chance(.25)) this.sayRandom(IDLE_LINES, 1.8);
    }
    if (this.hasPhone && chance(dt * .035)) {
      this.state = 'phone';
      this.stateTime = 0;
    }
  }

  checkFear() {
    if (this.frozen || this.dead) return;
    if (!this.game.isPlayerArmed()) return;
    if (this.state !== 'idle' && this.state !== 'wander' && this.state !== 'phone') return;
    const d = this.position.distanceTo(this.game.player.position);
    if (d > 14.5) return;
    if (this.game.canNpcSeePlayer && !this.game.canNpcSeePlayer(this)) return;
    if (d < 13.5) {
      this.setState('scared');
      this.phoneOffIfNeeded();
      this.say(choose(FEAR_LINES), 2.8);
      this.game.stats.scared = (this.game.stats.scared || 0) + 1;
      this.game.onNpcScared?.(this);
    }
  }

  phoneOffIfNeeded() {
    if (this.state === 'phone') {
      // keep the phone in pocket; no state transition needed here
    }
    if (this.avatar.phoneProp) this.avatar.phoneProp.visible = false;
  }

  faceTowards(x, z, dt, rate = 5) {
    const angle = Math.atan2(x - this.position.x, z - this.position.z);
    this.group.rotation.y = dampAngle(this.group.rotation.y, angle, rate, dt);
    this.yaw = this.group.rotation.y;
  }

  move(dx, dz, dt) {
    const w = this.game.world;
    const moved = w.moveActor(this.position, dx * dt, dz * dt, .32);
    if (moved) {
      // stay away from walls maybe
    }
    return moved;
  }

  updateRootY() {
    if (this.state === 'hooked' || this.state === 'carried') return;
    const ground = this.game.world.heightAt(this.position.x, this.position.z);
    this.group.position.y = ground + this.avatar.motion.position.y * 0;
  }

  updateDead(dt, time) {
    this.removeTimer -= dt;
    this.deathTime += dt;
    const ground = this.game.world.heightAt(this.position.x, this.position.z);
    if (this.deathVy > 0) {
      this.deathVy -= dt * 14;
      this.avatar.motion.position.y += this.deathVy * dt;
      if (this.avatar.motion.position.y < .2) {
        this.avatar.motion.position.y = .2;
        this.deathVy = 0;
      }
    }
    this.group.position.y = ground;
    this.group.rotation.y += this.deathSpin * dt * Math.max(0, 1 - this.deathTime * 2);
    if (this.deathTime < .6) {
      const flail = Math.sin(this.deathTime * 18) * .18;
      this.avatar.armL.shoulder.rotation.z = -.7 + flail;
      this.avatar.armR.shoulder.rotation.z = .7 - flail;
      this.avatar.legL.knee.rotation.x = .25 + flail;
      this.avatar.legR.knee.rotation.x = .3 - flail;
    }
    if (this.hitFlash > 0) this.group.position.x = this.position.x;
    if (this.removeTimer < 2) {
      const s = clamp(this.removeTimer / 2, 0, 1);
      this.group.scale.setScalar(Math.max(.01, s));
      if (chance(dt * 8)) this.game.fx.sparkLayer.add({ pos: new THREE.Vector3(this.position.x, this.position.y + .4, this.position.z), vel: new THREE.Vector3(rand(-.3, .3), rand(.4, 1.2), rand(-.3, .3)), color: new THREE.Color(0xf4d64e), size: 4, grow: 0, gravity: 1, drag: 1, life: .7, maxLife: .7 });
    }
    if (this.removeTimer <= 0) {
      this.removePhoneDrop();
      this.game.removeNpc(this);
    }
  }

  dispose() {
    if (this.bubble) {
      this.game.scene.remove(this.bubble);
      this.bubble.material.map?.dispose();
      this.bubble.material.dispose();
    }
    this.removePhoneDrop();
    if (this.nameTag) { this.game.scene.remove(this.nameTag); this.nameTag.material.map?.dispose(); this.nameTag.material.dispose(); this.nameTag = null; }
    if (this.glow) { this.game.scene.remove(this.glow); this.glow.geometry.dispose(); this.glow.material.dispose(); }
    for (const r of this.restraints) r.geometry?.dispose?.();
    if (this.restraintMaterial) this.restraintMaterial.dispose();
    disposeAvatar(this.avatar);
    if (this.group.parent) this.group.parent.remove(this.group);
  }
}

export function spawnInitialNpcs(game, count) {
  const spawns = [...game.world.npcSpawns];
  const used = [];
  const npcs = [];
  for (let i = 0; i < count; i++) {
    let spawn;
    if (i < spawns.length) spawn = spawns[i];
    else spawn = { x: game.world.spawn.x + rand(-10, 10), z: game.world.spawn.z + rand(-10, 10), yaw: rand(0, TAU) };
    const npc = new Npc(game, {
      x: spawn.x, z: spawn.z, yaw: spawn.yaw,
      theme: game.world.mapId,
    });
    npc.spawnPoint.set(spawn.x, game.world.heightAt(spawn.x, spawn.z), spawn.z);
    npcs.push(npc);
    used.push(spawn);
  }
  return npcs;
}
