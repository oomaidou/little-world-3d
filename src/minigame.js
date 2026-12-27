import { TAU, clamp, rand, randInt, choose } from './utils.js';

const TIPS = [
  '蓝色小人拥有无限血量，放心冲。',
  '自动瞄准最近的红色小人，你只管走位。',
  '每打倒一个红色小人，结算时变成整活金币。',
  '连续击倒会提高连击倍率。',
];

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class MiniGame {
  constructor(canvas, overlay, { audio = null, onPayout = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.overlay = overlay;
    this.audio = audio;
    this.onPayout = onPayout;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = 320;
    this.h = 420;
    this.keys = {};
    this.pointer = { x: 0, y: 0, down: false, active: false };
    this.active = false;
    this.running = false;
    this.raf = 0;
    this.last = 0;
    this.timeLeft = 40;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.kills = 0;
    this.player = { x: 0, y: 0, r: 13, speed: 128, aim: 0, bob: 0 };
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.texts = [];
    this.spawnTimer = .25;
    this.fireTimer = 0;
    this.stars = [];
    this.shock = 0;
    this.bossSpawned = false;
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.loop = this.loop.bind(this);
    this.resize = this.resize.bind(this);
    this.showStart();
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerUp);
    // background stars for atmosphere
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resize();
  }

  showStart() {
    this.overlay.innerHTML = `
      <div class="mini-overlay" id="mini-start">
        <div class="mini-blue"></div>
        <h3>蓝色小人 VS 红色小人</h3>
        <p>你是无限血的蓝色小人。<br>红色小人会源源不断从四周涌来。<br>自动瞄准，打倒他们，赚取金币。</p>
        <button class="mini-btn" id="mini-start-btn">开始游戏 · 40 秒</button>
        <div class="mini-fineprint">${choose(TIPS)}</div>
      </div>`;
    this.overlay.querySelector('#mini-start-btn').addEventListener('click', () => this.start());
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.w = rect.width;
    this.h = rect.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.player.x) { this.player.x = this.w / 2; this.player.y = this.h / 2 + 30; }
    this.player.x = clamp(this.player.x, 18, this.w - 18);
    this.player.y = clamp(this.player.y, 58, this.h - 18);
  }

  onKeyDown(e) {
    if (!this.active) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
    this.keys[k] = true;
  }
  onKeyUp(e) { this.keys[e.key.toLowerCase()] = false; }
  onPointerDown(e) {
    if (!this.active) return;
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = e.clientX - r.left;
    this.pointer.y = e.clientY - r.top;
    this.pointer.down = true;
    this.pointer.active = true;
  }
  onPointerMove(e) {
    if (!this.active) return;
    const r = this.canvas.getBoundingClientRect();
    this.pointer.x = e.clientX - r.left;
    this.pointer.y = e.clientY - r.top;
    if (e.pointerType === 'touch' && this.pointer.down) this.pointer.active = true;
  }
  onPointerUp() { this.pointer.down = false; this.pointer.active = false; }

  start() {
    this.resize();
    this.active = true;
    this.running = true;
    this.timeLeft = 40;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.kills = 0;
    this.enemies = [];
    this.bullets = [];
    this.particles = [];
    this.texts = [];
    this.stars = [];
    this.player.x = this.w / 2;
    this.player.y = this.h / 2 + 30;
    this.spawnTimer = .25;
    this.fireTimer = .12;
    this.claimed = false;
    this.last = performance.now();
    this.overlay.innerHTML = '';
    this.overlay.style.display = 'none';
    this.audio?.click?.();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  end() {
    this.active = false;
    this.running = false;
    cancelAnimationFrame(this.raf);
    const coins = Math.max(3, Math.round(this.score * 1.4 + this.bestCombo * 1.2));
    this.overlay.style.display = 'flex';
    this.overlay.innerHTML = `
      <div class="mini-overlay">
        <div class="mini-end-emoji">🪙</div>
        <h3>整活结束！</h3>
        <p>打倒 <b style="color:#f4d64e">${this.kills}</b> 个红色小人 · 最高连击 <b style="color:#f4d64e">x${Math.max(1, this.bestCombo)}</b><br>获得金币：<b style="color:#f4d64e;font-size:16px">+ ${coins}</b></p>
        <button class="mini-btn" id="mini-claim-btn">收下金币</button>
        <div class="mini-fineprint">金币已经打进你的整活钱包。</div>
      </div>`;
    const claim = () => {
      if (this.claimed) return;
      this.claimed = true;
      this.onPayout?.(coins, { score: this.score, kills: this.kills, combo: this.bestCombo });
      this.overlay.innerHTML = `
        <div class="mini-overlay">
          <div class="mini-end-emoji">✅</div>
          <h3>金币到账</h3>
          <p>余额已经更新。<br>你可以退出小游戏，去黑市挥霍了。</p>
          <button class="mini-btn" id="mini-close-result">继续玩</button>
        </div>`;
      this.overlay.querySelector('#mini-close-result').addEventListener('click', () => this.showStart());
    };
    this.overlay.querySelector('#mini-claim-btn').addEventListener('click', claim);
    // allow closing overlay? no
  }

  stop() {
    this.active = false;
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerUp);
    this.resizeObserver?.disconnect();
  }

  spawnEnemy() {
    const t = this.timeLeft;
    const edge = randInt(0, 3);
    let x, y;
    if (edge === 0) { x = rand(18, this.w - 18); y = rand(48, 78); }
    else if (edge === 1) { x = this.w - rand(18, 40); y = rand(80, this.h - 22); }
    else if (edge === 2) { x = rand(18, this.w - 18); y = this.h - rand(18, 38); }
    else { x = rand(18, 40); y = rand(80, this.h - 22); }
    let type = 'normal';
    const bossTime = this.kills >= 12 && !this.bossSpawned;
    if (bossTime) { type = 'boss'; this.bossSpawned = true; }
    else if (this.kills > 7 && Math.random() < .22) type = 'tank';
    const hp = type === 'boss' ? 12 : type === 'tank' ? 3 : 1;
    this.enemies.push({
      x, y, vx: 0, vy: 0, r: type === 'boss' ? 21 : type === 'tank' ? 16 : 12,
      hp, maxHp: hp, type, phase: rand(0, TAU), color: type === 'boss' ? '#ff9e4d' : choose(['#f0635e', '#ef7d64', '#db4f5f', '#f28a5b']),
      speed: type === 'boss' ? 28 : type === 'tank' ? 42 : rand(55, 78), flash: 0,
      dead: false, wobble: rand(0, TAU),
    });
  }

  shoot(target) {
    const ang = Math.atan2(target.y - this.player.y, target.x - this.player.x);
    const spread = (Math.random() - .5) * .06;
    const speed = 470;
    this.bullets.push({
      x: this.player.x + Math.cos(ang) * 16, y: this.player.y + Math.sin(ang) * 16,
      vx: Math.cos(ang + spread) * speed, vy: Math.sin(ang + spread) * speed,
      life: 1.2, radius: 3.2,
    });
    // muzzle particles
    for (let i = 0; i < 3; i++) {
      this.particles.push({ x: this.player.x + Math.cos(ang) * 18, y: this.player.y + Math.sin(ang) * 18, vx: Math.cos(ang) * rand(12, 50) + rand(-20, 20), vy: Math.sin(ang) * rand(12, 50) + rand(-20, 20), life: rand(.08, .2), max: .2, color: '#ffe9a3', size: rand(1, 2.6), gravity: 0 });
    }
    this.audio?.hit?.(false);
  }

  defeat(e) {
    e.dead = true;
    this.kills++;
    const points = e.type === 'boss' ? 10 : e.type === 'tank' ? 3 : 1;
    this.score += points * (1 + Math.floor(this.combo / 6));
    this.combo++;
    this.comboTimer = 2.1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const colors = e.type === 'boss' ? ['#ffd76b', '#ff9e4d', '#ffffff'] : ['#f4d64e', '#ff8f7b', '#ffffff'];
    for (let i = 0; i < (e.type === 'boss' ? 30 : 12); i++) {
      this.particles.push({ x: e.x, y: e.y, vx: rand(-130, 130), vy: rand(-160, 70), life: rand(.4, .9), max: .9, color: choose(colors), size: rand(2, 5.5), gravity: 350 });
    }
    this.texts.push({ x: e.x, y: e.y - 20, text: `+${points}`, life: .8, max: .8, color: '#f4d64e' });
    if (this.combo > 1 && this.combo % 5 === 0) {
      this.texts.push({ x: this.w / 2, y: 90, text: `COMBO x${this.combo}`, life: 1.1, max: 1.1, color: '#ffb06b', center: true, size: 18 });
    }
    this.audio?.hit?.(true);
    this.spawnCoins(e.x, e.y, e.type === 'boss' ? 8 : 2);
  }

  spawnCoins(x, y, n) {
    for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: rand(-60, 60), vy: rand(-130, -40), life: rand(.4, .8), max: .8, color: '#efc23b', size: rand(2.5, 4.5), gravity: 200, coin: true });
  }

  update(dt) {
    if (!this.running) return;
    this.timeLeft -= dt;
    this.player.bob += dt;
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.end(); return; }
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 0; }

    // input
    let mx = 0, my = 0;
    if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) mx += 1;
    if (this.keys['w'] || this.keys['arrowup']) my -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) my += 1;
    if (this.pointer.down && (this.pointer.active || ePointerActive(this.pointer))) {
      const dx = this.pointer.x - this.player.x;
      const dy = this.pointer.y - this.player.y;
      if (Math.hypot(dx, dy) > 8) { mx += dx / Math.max(1, Math.hypot(dx, dy)); my += dy / Math.max(1, Math.hypot(dx, dy)); }
    }
    const mlen = Math.hypot(mx, my);
    if (mlen > 0) {
      mx /= mlen; my /= mlen;
      this.player.x += mx * this.player.speed * dt;
      this.player.y += my * this.player.speed * dt;
    }
    this.player.x = clamp(this.player.x, 18, this.w - 18);
    this.player.y = clamp(this.player.y, 62, this.h - 18);

    // spawn
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = clamp(.7 - this.ageFactor() * .28, .18, .7) + rand(-.08, .08);
      this.spawnEnemy();
      if (Math.random() < .2) this.spawnEnemy();
    }

    // nearest target
    let nearest = null, nd = Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (d < nd) { nd = d; nearest = e; }
    }
    if (nearest) {
      this.player.aim = Math.atan2(nearest.y - this.player.y, nearest.x - this.player.x);
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = .23;
        this.shoot(nearest);
      }
    } else this.fireTimer = .1;

    // enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.phase += dt * 3;
      e.flash = Math.max(0, e.flash - dt);
      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const wob = Math.sin(e.phase) * .35;
      const nx = dx / d, ny = dy / d;
      const px = nx * Math.cos(wob) - ny * Math.sin(wob);
      const py = nx * Math.sin(wob) + ny * Math.cos(wob);
      e.x += px * e.speed * dt;
      e.y += py * e.speed * dt;
      // crowd separation
      for (const o of this.enemies) {
        if (o === e || o.dead) continue;
        const ox = e.x - o.x, oy = e.y - o.y;
        const od = Math.hypot(ox, oy);
        const min = e.r + o.r + 2;
        if (od > 0 && od < min) {
          e.x += (ox / od) * (min - od) * .25;
          e.y += (oy / od) * (min - od) * .25;
        }
      }
      const pd = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (pd < e.r + 12) {
        // bounce off the infinite-health blue friend
        const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
        e.x = this.player.x + Math.cos(ang) * (e.r + 16);
        e.y = this.player.y + Math.sin(ang) * (e.r + 16);
        e.flash = .15;
      }
    }

    // bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let hit = false;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.radius) {
          e.hp -= 1;
          e.flash = .12;
          hit = true;
          for (let k = 0; k < 4; k++) this.particles.push({ x: b.x, y: b.y, vx: rand(-70, 70), vy: rand(-70, 70), life: .25, max: .25, color: '#ffd779', size: rand(1.2, 3), gravity: 100 });
          if (e.hp <= 0) this.defeat(e);
          break;
        }
      }
      if (hit || b.life <= 0 || b.x < -30 || b.x > this.w + 30 || b.y < -30 || b.y > this.h + 30) this.bullets.splice(i, 1);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= dt * 35;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  ageFactor() { return clamp((40 - this.timeLeft) / 40, 0, 1); }

  draw() {
    const ctx = this.ctx;
    const { w, h } = this;
    ctx.clearRect(0, 0, w, h);
    // background
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#101a20');
    grd.addColorStop(1, '#1a211d');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    // grid
    ctx.strokeStyle = 'rgba(129,167,140,.08)';
    ctx.lineWidth = 1;
    const grid = 26;
    const offset = (this.player.bob * 4) % grid;
    for (let x = -grid + offset; x < w; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = -grid + offset; y < h; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // vignette
    const v = ctx.createRadialGradient(w / 2, h / 2, h * .1, w / 2, h / 2, h * .68);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(3,8,8,.45)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    // rings
    ctx.strokeStyle = 'rgba(103,184,255,.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, 26 + i * 14 + Math.sin(this.player.bob * 2) * 2, 0, TAU);
      ctx.stroke();
    }
    // bullets
    for (const b of this.bullets) {
      ctx.strokeStyle = 'rgba(255,226,125,.35)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * .018, b.y - b.vy * .018); ctx.stroke();
      ctx.fillStyle = '#ffe48d'; ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, TAU); ctx.fill();
    }
    // enemies
    for (const e of this.enemies) this.drawEnemy(e);
    // player
    this.drawPlayer();
    // particles
    for (const p of this.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.coin) {
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * .65, 0, 0, TAU); ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
    // texts
    for (const t of this.texts) {
      const a = clamp(t.life / t.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = t.color;
      ctx.font = `900 ${t.size || 12}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.text, t.center ? w / 2 : t.x, t.y);
    }
    ctx.globalAlpha = 1;
    // HUD
    ctx.fillStyle = 'rgba(7,12,10,.52)';
    roundRect(ctx, 9, 8, w - 18, 32, 8); ctx.fill();
    ctx.fillStyle = '#f4d64e';
    ctx.font = '900 15px "SF Mono", "Menlo", monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.ceil(this.timeLeft)).padStart(2, '0'), 20, 25);
    ctx.fillStyle = 'rgba(246,242,227,.6)';
    ctx.font = '600 9px "PingFang SC", sans-serif';
    ctx.fillText('SECONDS', 47, 25);
    ctx.fillStyle = '#f6f2e3';
    ctx.textAlign = 'center';
    ctx.font = '900 14px "SF Mono", monospace';
    ctx.fillText(`${this.score} PTS`, w / 2, 25);
    ctx.textAlign = 'right';
    ctx.fillStyle = this.combo > 1 ? '#ffb06b' : 'rgba(246,242,227,.45)';
    ctx.font = '900 12px "SF Mono", monospace';
    ctx.fillText(this.combo > 1 ? `x${this.combo} COMBO` : 'INFINITE HP', w - 20, 25);
    // bottom hint
    ctx.fillStyle = 'rgba(246,242,227,.24)';
    ctx.font = '400 7px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD 移动 · 蓝色小人会自动瞄准', w / 2, h - 7);
  }

  drawPlayer() {
    const ctx = this.ctx;
    const { x, y } = this.player;
    const bob = Math.sin(this.player.bob * 8) * 1.2;
    ctx.save();
    ctx.translate(x, y + bob);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 13, 12, 4, 0, 0, TAU); ctx.fill();
    // legs
    ctx.fillStyle = '#1b5c83';
    roundRect(ctx, -7, 3, 5, 11, 2.5); ctx.fill();
    roundRect(ctx, 2, 3, 5, 11, 2.5); ctx.fill();
    // body
    const grd = ctx.createLinearGradient(0, -10, 0, 8);
    grd.addColorStop(0, '#8fd8ff'); grd.addColorStop(1, '#58aee6');
    ctx.fillStyle = grd;
    roundRect(ctx, -10, -8, 20, 18, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(-3, -3, 3, 0, TAU); ctx.fill();
    // head
    ctx.fillStyle = '#f3c7a3';
    ctx.beginPath(); ctx.arc(0, -16, 9, 0, TAU); ctx.fill();
    // hat/hair blue
    ctx.fillStyle = '#2d79a8';
    ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI, TAU); ctx.fill();
    ctx.fillRect(-11, -18, 22, 3);
    // face
    ctx.fillStyle = '#1c3038';
    ctx.beginPath(); ctx.arc(3, -16, 1.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-3, -16, 1.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#1c3038'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, -13, 3, .15, Math.PI - .15); ctx.stroke();
    // gun arm aimed at nearest
    const ang = this.player.aim;
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#86c6e8';
    // arm
    ctx.fillRect(7, -3, 11, 5);
    ctx.fillStyle = '#353f45';
    ctx.fillRect(16, -4, 10, 5);
    ctx.fillStyle = '#f4d64e';
    ctx.fillRect(24, -4, 3, 3);
    ctx.restore();
    ctx.restore();
  }

  drawEnemy(e) {
    const ctx = this.ctx;
    const bob = Math.sin(e.phase * 2 + e.wobble) * 1.4;
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath(); ctx.ellipse(0, e.r * .75 + 7, e.r * .8, 3, 0, 0, TAU); ctx.fill();
    // legs
    ctx.fillStyle = '#7a2e31';
    roundRect(ctx, -e.r * .42, e.r * .3, e.r * .3, e.r * .6, 2); ctx.fill();
    roundRect(ctx, e.r * .1, e.r * .3, e.r * .3, e.r * .6, 2); ctx.fill();
    // body
    ctx.fillStyle = e.flash > 0 ? '#fff3d2' : e.color;
    roundRect(ctx, -e.r * .7, -e.r * .5, e.r * 1.4, e.r * 1.2, e.r * .45); ctx.fill();
    // head
    ctx.fillStyle = e.flash > 0 ? '#fff7e8' : '#f2c09b';
    ctx.beginPath(); ctx.arc(0, -e.r * .9, e.r * .62, 0, TAU); ctx.fill();
    // hair red
    ctx.fillStyle = e.type === 'boss' ? '#47353a' : '#7a3d3b';
    ctx.beginPath(); ctx.arc(0, -e.r * .97, e.r * .62, Math.PI, TAU); ctx.fill();
    // eyes
    ctx.fillStyle = '#482221';
    ctx.beginPath(); ctx.arc(-e.r * .22, -e.r * .9, 1.4, 0, TAU); ctx.arc(e.r * .22, -e.r * .9, 1.4, 0, TAU); ctx.fill();
    // mouth
    ctx.strokeStyle = '#5b2b2b'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, -e.r * .65, e.r * .18, 0, Math.PI); ctx.stroke();
    // arms
    ctx.strokeStyle = '#f2c09b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-e.r * .7, -e.r * .1); ctx.lineTo(-e.r * .95, e.r * .4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(e.r * .7, -e.r * .1); ctx.lineTo(e.r * .95, e.r * .4); ctx.stroke();
    if (e.type === 'boss') {
      ctx.fillStyle = '#f4d64e';
      ctx.font = '900 9px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOSS', 0, -e.r * 1.8);
    }
    if (e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(20,20,18,.45)';
      roundRect(ctx, -e.r, -e.r * 2.1, e.r * 2, 3, 2); ctx.fill();
      ctx.fillStyle = '#ffde72';
      roundRect(ctx, -e.r, -e.r * 2.1, e.r * 2 * (e.hp / e.maxHp), 3, 2); ctx.fill();
    }
    ctx.restore();
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(.05, (now - this.last) / 1000 || 0);
    this.last = now;
    this.player.bob += dt;
    this.update(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  }
}

function ePointerActive(p) { return p.down; }
