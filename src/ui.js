import { WEAPONS, MAPS, MAP_ORDER, TASK_DEFS, STARTING_ITEMS } from './config.js';
import { clamp, formatMoney, formatClock, projectToScreen, makeCanvas } from './utils.js';
import { PhoneUI } from './phone.js';

const HAZARD_COLORS = {
  lava: '#ff7b32', acid: '#b7e55b', quicksand: '#d3af72', fire: '#ff9e42',
  deepwater: '#4b9fbd', pool: '#6bd8da', cement: '#b7b2a4', pit: '#5a534a',
  snake: '#8ab85c', puddle: '#718b80',
};
const TOOL_HINTS = {
  gun: '左键射击 · R 换弹 · 右键瞄准',
  shotgun: '左键射击 · 一喷一大片 · 右键瞄准',
  sniper: '左键射击 · 右键开镜 · R 换弹',
  throwable: '左键投掷 · 抛物线 · 无限次',
  cuffs: '左键铐住小人 · 靠近按 E 拖走',
  rope: '左键捆住小人 · 靠近按 E 拖走',
  rod: '左键钓起 · 滚轮升降 · 右键放生',
};

export class UI {
  constructor(game) {
    this.game = game;
    this.els = {};
    const ids = [
      'start-screen', 'hud', 'money-value', 'wallet-pill', 'map-chip', 'minimap-map', 'minimap-weather',
      'minimap', 'npc-counter', 'quest-card', 'quest-list', 'quest-total', 'target-card', 'target-name',
      'target-job', 'target-state', 'target-phone', 'target-hp', 'center-reticle', 'hitmarker', 'interact-prompt',
      'interact-text', 'interact-sub', 'toast-layer', 'combo-card', 'combo-num', 'kill-feed', 'weapon-name',
      'weapon-kicker', 'ammo-value', 'ammo-max', 'tool-tip', 'hotbar', 'npc-respawn-label', 'respawn-btn',
      'pause-screen', 'shop-screen', 'help-screen', 'pause-hud', 'help-hud', 'mute-hud', 'phone-btn', 'shop-btn',
      'resume-btn', 'pause-shop-btn', 'pause-phone-btn', 'back-menu-btn', 'pause-stats', 'pause-map-btns',
      'shop-money', 'shop-grid', 'shop-filters', 'phone-screen', 'loading-screen', 'start-map-grid',
      'map-selected-desc', 'start-btn', 'start-help-btn', 'reset-menu-btn', 'phone-content', 'transition-wipe', 'scope-vignette',
    ];
    for (const id of ids) this.els[id] = document.getElementById(id);
    this.phone = new PhoneUI(game);
    this.selectedMap = game.menuMapId || 'meadow';
    this.shopFilter = 'all';
    this.lastMoney = -1;
    this.moneyPopTimer = 0;
    this.lastHotbarKey = '';
    this.lastWeaponKey = '';
    this.lastTargetId = null;
    this.lastPromptKey = '';
    this.feedItems = [];
    this.muted = false;
    this.menuHelp = false;
    this.lastMinimap = 0;
    this.lastUiUpdate = 0;
    this.shownTarget = null;
    this.hitTimer = 0;
    this.comboFade = 0;
    this.aimState = null;
    this.buildStartMaps();
    this.buildPauseMaps();
    this.buildHotbar();
    this.bind();
    this.refreshMoney(true);
    this.updateTasks();
    this.syncMenuSelection();
    this.resizeMinimap();
    this.onResize = () => this.resizeMinimap();
    window.addEventListener('resize', this.onResize);
  }

  // ---------------------------------------------------- setup & bindings
  bind() {
    const g = this.game;
    this.els['start-btn'].addEventListener('click', () => this.startGame());
    this.els['start-help-btn'].addEventListener('click', () => this.openHelp(true));
    this.els['help-hud'].addEventListener('click', () => this.openHelp(false));
    this.els['pause-hud'].addEventListener('click', () => this.openPause());
    this.els['mute-hud'].addEventListener('click', () => this.toggleMute());
    this.els['reset-menu-btn'].addEventListener('click', () => {
      const ids = MAP_ORDER;
      this.selectedMap = ids[(ids.indexOf(this.selectedMap) + 1 + Math.floor(Math.random() * 3)) % ids.length];
      this.syncMenuSelection();
      g.audio.click();
    });
    this.els['phone-btn'].addEventListener('click', () => this.openPhone());
    this.els['shop-btn'].addEventListener('click', () => this.openShop());
    this.els['respawn-btn'].addEventListener('click', () => g.requestRespawn());
    this.els['resume-btn'].addEventListener('click', () => this.resume());
    this.els['pause-shop-btn'].addEventListener('click', () => this.openShop());
    this.els['pause-phone-btn'].addEventListener('click', () => this.openPhone());
    this.els['back-menu-btn'].addEventListener('click', () => this.backToMenu());
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
      const name = b.dataset.close;
      if (name === 'shop') this.closeShop();
      if (name === 'help') this.closeHelp();
    }));
    for (const id of ['shop-screen', 'help-screen']) {
      this.els[id].addEventListener('pointerdown', (e) => {
        if (e.target === this.els[id]) {
          if (id === 'shop-screen') this.closeShop();
          else this.closeHelp();
        }
      });
    }
    this.els['shop-filters'].addEventListener('click', (e) => {
      const f = e.target.closest('[data-filter]');
      if (!f) return;
      this.shopFilter = f.dataset.filter;
      this.els['shop-filters'].querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b === f));
      this.renderShop();
    });
    this.els['shop-grid'].addEventListener('click', (e) => {
      const b = e.target.closest('[data-buy]');
      if (!b) return;
      const id = b.dataset.buy;
      if (g.owned.has(id)) {
        g.equip(id);
        this.renderShop();
        this.buildHotbar();
        g.audio.click();
        if (g.overlay === 'shop') {
          this.toast(`已装备「${WEAPONS[id].name}」`, 'good', '✦');
        }
      } else {
        const result = g.buyItem(id);
        if (result.ok) {
          this.renderShop();
          this.buildHotbar();
          g.equip(id);
          this.renderShop();
          this.toast(`买到了「${WEAPONS[id].name}」 · 已装备`, 'good', '✦');
        } else {
          g.audio.error();
          this.shakeElement(this.els['shop-screen'].querySelector('.shop-wallet'));
          this.toast(result.reason || '钱不够，去放倒几个小人。', 'bad', '¥');
        }
      }
    });
    this.els['hotbar'].addEventListener('click', (e) => {
      const s = e.target.closest('[data-slot]');
      if (s) g.equip(s.dataset.slot);
    });
    // hide overlays on Escape when open; Game handles keyboard too, UI buttons direct.
    this.onKey = (e) => {}; // keyboard owned by Game
    window.addEventListener('resize', () => this.resizeMinimap());
  }

  bindMapCards() {}

  buildStartMaps() {
    const grid = this.els['start-map-grid'];
    grid.innerHTML = MAP_ORDER.map((id, i) => {
      const m = MAPS[id];
      return `<button class="map-card map-preview-${m.preview}" data-map="${id}" aria-label="选择${m.name}">
        <div class="map-art"></div>
        <div class="map-overlay"></div>
        <span class="map-number">0${i + 1} · ${m.weather.split(' · ')[0]}</span>
        <span class="map-check">✓</span>
        <div class="map-card-copy"><strong>${m.name}</strong><small>${m.en}</small><p>${m.tagline}</p></div>
      </button>`;
    }).join('');
    grid.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => {
      this.selectedMap = b.dataset.map;
      this.syncMenuSelection();
      this.game.audio.click();
    }));
  }

  syncMenuSelection() {
    const grid = this.els['start-map-grid'];
    grid.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('selected', b.dataset.map === this.selectedMap));
    this.els['map-selected-desc'].textContent = MAPS[this.selectedMap].desc;
    this.game.menuMapId = this.selectedMap;
  }

  buildPauseMaps() {
    const wrap = this.els['pause-map-btns'];
    wrap.innerHTML = MAP_ORDER.map((id) => `<button class="pause-map-btn" data-pmap="${id}">${MAPS[id].name}</button>`).join('');
    wrap.querySelectorAll('[data-pmap]').forEach((b) => b.addEventListener('click', () => {
      this.closeOverlays();
      this.game.switchMap(b.dataset.pmap, true);
    }));
  }

  buildHotbar() {
    const g = this.game;
    const owned = [...g.owned].map((id) => WEAPONS[id]).filter(Boolean).sort((a, b) => a.slot - b.slot);
    const key = owned.map((w) => w.id + (g.equipped === w.id ? '*' : '')).join(',');
    if (key === this.lastHotbarKey) return;
    this.lastHotbarKey = key;
    this.els.hotbar.innerHTML = owned.map((w) => `
      <button class="hot-slot ${g.equipped === w.id ? 'active' : ''}" data-slot="${w.id}" title="${w.name}">
        <span class="slot-key">${w.slot}</span>
        <span class="slot-icon" style="${g.equipped === w.id ? '' : `color:${w.color}`}">${w.icon}</span>
        <span class="slot-name">${w.name.replace('制式', '').replace('双管', '').replace('玩具', '')}</span>
      </button>`).join('');
  }

  // ---------------------------------------------------- start / menu
  startGame() {
    if (this.game.state !== 'menu') return;
    this.game.audio.ensure();
    this.game.audio.click();
    this.game.startGame(this.selectedMap);
    this.els['start-screen'].classList.add('out');
    setTimeout(() => { this.els['start-screen'].style.display = 'none'; }, 520);
    this.els.hud.classList.remove('hidden');
    this.buildHotbar();
  }

  backToMenu() {
    this.closeOverlays();
    this.game.backToMenu();
    this.els['start-screen'].style.display = '';
    this.els['start-screen'].classList.remove('out');
    this.els.hud.classList.add('hidden');
    this.selectedMap = this.game.world.mapId;
    this.syncMenuSelection();
  }

  showLoading(show) {
    const el = this.els['loading-screen'];
    if (!el) return;
    if (show) { el.classList.remove('gone'); }
    else el.classList.add('gone');
  }

  // ---------------------------------------------------- overlays
  openShop() {
    if (this.game.state === 'menu') return;
    if (this.phone.visible) this.phone.close();
    this.closeOverlays(false);
    this.els['shop-screen'].classList.add('open');
    this.game.enterOverlay('shop');
    this.renderShop();
    this.els['shop-money'].textContent = formatMoney(this.game.money);
  }

  closeShop() {
    this.els['shop-screen'].classList.remove('open');
    this.game.exitOverlay('shop');
    this.game.audio.click();
  }

  openHelp(fromMenu = false) {
    if (!fromMenu) {
      if (this.phone.visible) this.phone.close();
      this.closeOverlays(false);
      this.game.enterOverlay('help');
    }
    this.menuHelp = fromMenu;
    this.els['help-screen'].classList.add('open');
    this.game.audio.click();
  }

  closeHelp() {
    this.els['help-screen'].classList.remove('open');
    if (!this.menuHelp) this.game.exitOverlay('help');
    this.menuHelp = false;
    this.game.audio.click();
  }

  openPhone() {
    if (this.game.state === 'menu') return;
    if (this.game.overlay === 'shop' || this.game.overlay === 'help' || this.game.overlay === 'pause') {
      this.closeOverlays(false);
    }
    if (!this.phone.visible) this.phone.open();
  }

  closePhone() {
    if (this.phone.visible) this.phone.close();
  }

  openPause() {
    if (this.game.overlay) return;
    this.phone.close?.();
    this.els['pause-screen'].classList.add('open');
    this.game.enterOverlay('pause');
    this.updatePauseInfo();
  }

  closePause() {
    this.els['pause-screen'].classList.remove('open');
    this.game.exitOverlay('pause');
  }

  resume() {
    this.els['pause-screen'].classList.remove('open');
    this.game.exitOverlay('pause');
    this.game.audio.click();
  }

  closeOverlays(requestResume = true) {
    const had = this.game.overlay;
    if (this.phone.visible) this.phone.close();
    this.els['pause-screen'].classList.remove('open');
    this.els['shop-screen'].classList.remove('open');
    this.els['help-screen'].classList.remove('open');
    if (had) this.game.leaveOverlays();
    if (requestResume) this.game.requestPointer();
  }

  isOverlayOpen() {
    return !!(this.phone.visible || this.els['pause-screen'].classList.contains('open') || this.els['shop-screen'].classList.contains('open') || this.els['help-screen'].classList.contains('open'));
  }

  updatePauseInfo() {
    const s = this.game.stats;
    this.els['pause-stats'].textContent = `本局已放倒 ${s.kills} 个小人 · 赚了 ${formatMoney(this.game.runEarned || 0)}`;
    this.els['pause-map-btns'].querySelectorAll('[data-pmap]').forEach((b) => b.classList.toggle('active', b.dataset.pmap === this.game.world.mapId));
  }

  // ---------------------------------------------------- shop
  renderShop() {
    const g = this.game;
    const items = Object.values(WEAPONS).filter((w) => this.shopFilter === 'all' || w.kind === this.shopFilter);
    this.els['shop-money'].textContent = formatMoney(g.money);
    this.els['shop-grid'].innerHTML = items.map((w) => {
      const owned = g.owned.has(w.id);
      const equipped = g.equipped === w.id;
      const affordable = g.money >= w.price;
      const tag = equipped ? '已装备' : owned ? '已拥有' : w.price === 0 ? '初始' : w.id === 'ak47' ? '热卖' : '在售';
      return `<article class="shop-item ${owned ? 'owned' : ''}" style="--item-color:${w.color}">
        <div class="item-top">
          <div class="item-icon">${w.icon}</div>
          <div class="item-pill ${equipped || tag === '热卖' ? 'hot' : ''}">${tag}</div>
        </div>
        <h3>${w.name}</h3>
        <div class="item-en">${w.en} · ${w.kind === 'gun' ? '永久解锁 / 无限弹药' : w.kind === 'tool' ? '整活道具 / 可反复使用' : '投掷道具 / 无限次'}</div>
        <p class="item-desc">${w.desc}</p>
        <div class="item-bottom">
          <span class="item-price ${w.price === 0 ? 'free' : ''}">${owned ? '已解锁' : w.price === 0 ? '免费' : formatMoney(w.price)}</span>
          <button class="buy-btn ${equipped ? 'owned-btn' : ''} ${!owned && !affordable ? 'locked' : ''}" data-buy="${w.id}">${equipped ? '已装备' : owned ? '装备' : '买下'}</button>
        </div>
      </article>`;
    }).join('');
    document.querySelectorAll('#shop-grid .buy-btn').forEach((b) => {
      if (b.textContent === '买下' && b.classList.contains('locked')) b.textContent = '钱不够';
    });
  }

  // ---------------------------------------------------- toast & feedback
  toast(text, type = '', icon = '') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = icon ? `<span class="t-ico">${icon}</span><span>${text}</span>` : `<span>${text}</span>`;
    this.els['toast-layer'].appendChild(t);
    while (this.els['toast-layer'].children.length > 4) this.els['toast-layer'].firstChild.remove();
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 350);
    }, 2400);
  }

  showHitmarker() {
    this.els.hitmarker.classList.add('show');
    clearTimeout(this._hitTimer);
    this._hitTimer = setTimeout(() => this.els.hitmarker.classList.remove('show'), 120);
  }

  showKillfeed(name, cause, money) {
    const causeLabel = {
      gun: '被一发入魂', headshot: '脑袋挨了一下，全是星星', shotgun: '被霰弹枪请客', rod: '从空中掉了下去',
      lava: '在岩浆里跳舞', acid: '被硫酸池退货', quicksand: '被流沙收了', shark: '被鲨鱼签收',
      guillotine: '被咔嚓了', snake: '被蛇咬了一口', fire: '着火了', cement: '被水泥封印',
      pit: '掉进了钢筋井', forklift: '被叉车送走', crane: '被铁球教做人', explosion: '被炸成了星星',
      fall: '摔了个大屁股墩',
    }[cause] || '被放倒了';
    const div = document.createElement('div');
    div.className = 'feed-item';
    div.innerHTML = `<span class="feed-icon">✦</span><span><b>${name}</b> ${causeLabel}</span><em>+${formatMoney(money)}</em>`;
    this.els['kill-feed'].prepend(div);
    while (this.els['kill-feed'].children.length > 5) this.els['kill-feed'].lastChild.remove();
    setTimeout(() => { div.style.opacity = '0'; div.style.transition = 'opacity .4s'; setTimeout(() => div.remove(), 420); }, 4300);
  }

  flashDamage() {
    const flash = document.getElementById('damage-flash');
    if (!flash) return;
    flash.style.opacity = '.6';
    setTimeout(() => { flash.style.opacity = '0'; }, 160);
  }

  shakeElement(el) {
    if (!el) return;
    el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 250, iterations: 1 });
  }

  // ---------------------------------------------------- money/tasks
  refreshMoney(force = false) {
    const m = Math.floor(this.game.money);
    if (!force && m === this.lastMoney) return;
    this.lastMoney = m;
    const txt = formatMoney(m);
    this.els['money-value'].textContent = txt;
    const shopMoney = this.els['shop-money'];
    if (shopMoney) shopMoney.textContent = txt;
    if (!force) {
      this.els['wallet-pill'].animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }],
        { duration: 240, easing: 'ease-out' },
      );
    }
  }

  updateTasks() {
    const tasks = this.game.tasks || [];
    this.els['quest-list'].innerHTML = tasks.map((t) => {
      const done = t.progress >= t.target;
      return `<div class="quest-row ${done ? 'done' : ''}">
        <span class="qmark">${done ? '✓' : ''}</span>
        <span class="qtext">${t.label}${done ? '' : ` · ${Math.min(t.progress, t.target)}/${t.target}`}</span>
        <span class="qreward">+${formatMoney(t.reward)}</span>
      </div>`;
    }).join('');
    this.els['quest-total'].textContent = `${tasks.filter((t) => t.progress >= t.target).length}/${tasks.length}`;
  }

  // ---------------------------------------------------- prompt / target
  setPrompt(prompt) {
    const el = this.els['interact-prompt'];
    if (!prompt) {
      if (this.lastPromptKey !== '') { el.classList.add('hidden'); this.lastPromptKey = ''; }
      return;
    }
    const key = `${prompt.key}|${prompt.text}|${prompt.sub || ''}`;
    if (key === this.lastPromptKey) return;
    this.lastPromptKey = key;
    el.classList.remove('hidden');
    el.querySelector('kbd').textContent = prompt.key;
    this.els['interact-text'].textContent = prompt.text;
    this.els['interact-sub'].textContent = prompt.sub || '';
  }

  setAim(valid, hot = false) {
    const el = this.els['center-reticle'];
    if (!el) return;
    const state = valid ? (hot ? 'hot' : 'valid') : '';
    if (state === this.aimState) return;
    this.aimState = state;
    el.classList.toggle('valid', !!valid);
    el.classList.toggle('hot', !!hot);
  }

  showTarget(npc) {
    const card = this.els['target-card'];
    if (!npc || npc.dead) {
      if (this.lastTargetId !== null) { card.classList.add('hidden'); this.lastTargetId = null; }
      return;
    }
    card.classList.remove('hidden');
    if (this.els['target-name'].textContent !== npc.name) this.els['target-name'].textContent = npc.name;
    if (this.els['target-job'].textContent !== npc.job) this.els['target-job'].textContent = npc.job;
    this.els['target-hp'].style.width = `${clamp(npc.health / npc.maxHealth * 100, 0, 100)}%`;
    const st = npc.getStateLabel();
    if (this.els['target-state'].textContent !== st) this.els['target-state'].textContent = st;
    const phoneText = npc.hasPhone && !npc.phoneTaken ? '▣ 有手机' : '▣ 无手机';
    if (this.els['target-phone'].textContent !== phoneText) this.els['target-phone'].textContent = phoneText;
    this.lastTargetId = npc.id;
  }

  // ---------------------------------------------------- frame update
  update(dt) {
    const g = this.game;
    this.refreshMoney();
    this.lastUiUpdate += dt;
    if (this.lastUiUpdate > .06) {
      this.lastUiUpdate = 0;
      // weapon & ammo
      const w = WEAPONS[g.equipped];
      if (w) {
        const wk = `${w.id}|${g.equipped}`;
        if (wk !== this.lastWeaponKey) {
          this.lastWeaponKey = wk;
          this.els['weapon-name'].textContent = w.name;
          this.els['weapon-kicker'].textContent = w.kind === 'gun' ? '当前装备 · 无限弹药' : w.kind === 'tool' ? '整活道具 · 无限使用' : '投掷道具 · 无限投掷';
          this.els['ammo-max'].textContent = w.kind === 'gun' ? w.mag : '∞';
          this.els['tool-tip'].textContent = TOOL_HINTS[w.kind] || TOOL_HINTS[w.id] || '';
          this.els.ammo = [];
        }
        const ammo = g.getAmmoDisplay ? g.getAmmoDisplay() : { current: '∞', max: '∞', reloading: false };
        const av = String(ammo.current);
        if (this.els['ammo-value'].textContent !== av) this.els['ammo-value'].textContent = av;
        if (this.els['ammo-max'].textContent !== String(ammo.max)) this.els['ammo-max'].textContent = ammo.max;
        // hotbar active state
        const active = this.els.hotbar.querySelector('.hot-slot.active')?.dataset.slot;
        if (active !== g.equipped) this.buildHotbar();
      }
      // target & prompt (throttled)
      const target = g.getAimTarget ? g.getAimTarget() : null;
      this.showTarget(target);
      this.setPrompt(g.getInteractionPrompt ? g.getInteractionPrompt() : null);
      this.els['npc-counter'].textContent = `${g.npcs.filter(n => !n.dead).length} 位在场`;
      const respawn = this.els['respawn-btn'];
      const cd = g.respawnCooldown || 0;
      respawn.disabled = cd > 0;
      respawn.textContent = cd > 0 ? `补充小人 ${Math.ceil(cd)}s` : '补充小人';
      this.els['npc-respawn-label'].textContent = g.npcs.filter(n => !n.dead).length < 4 ? '有点冷清，叫点人？' : '小人会自动补货';
      // combo
      const combo = g.combo || 0;
      if (combo > 1 && g.comboTimer > 0) {
        this.els['combo-card'].classList.remove('hidden');
        this.els['combo-num'].textContent = `x${combo}`;
      } else {
        this.els['combo-card'].classList.add('hidden');
      }
      this.els['scope-vignette'].parentElement.classList.toggle('scoped', !!g.isScoped);
      if (g.overlay) this.els['target-card'].classList.add('hidden');
      // minimap
      this.lastMinimap += .06;
      this.drawMinimap();
    }
  }

  updateHudMap() {
    const map = this.game.world?.map;
    if (!map) return;
    this.els['minimap-map'].textContent = map.name;
    this.els['minimap-weather'].textContent = map.weather;
    if (document.getElementById('map-name')) document.getElementById('map-name').textContent = map.name;
  }

  updateClock() {
    const map = this.game.world?.map;
  }

  // ---------------------------------------------------- minimap
  resizeMinimap() {
    const c = this.els.minimap;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = c.getBoundingClientRect();
    c.width = Math.max(200, Math.round((rect.width || 212) * dpr));
    c.height = Math.max(140, Math.round((rect.height || 128) * dpr));
    this.miniDpr = dpr;
  }

  drawMinimap() {
    const c = this.els.minimap;
    const g = this.game;
    if (!c || !g.world) return;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    const b = g.world.bounds;
    const pad = 10 * (this.miniDpr || 1);
    const mapW = W - pad * 2;
    const mapH = H - pad * 2;
    const worldW = b.maxX - b.minX;
    const worldH = b.maxZ - b.minZ;
    const scale = Math.min(mapW / worldW, mapH / worldH);
    const offX = pad + (mapW - worldW * scale) / 2;
    const offY = pad + (mapH - worldH * scale) / 2;
    const toX = (x) => offX + (x - b.minX) * scale;
    const toY = (z) => offY + (z - b.minZ) * scale;
    ctx.clearRect(0, 0, W, H);
    // background
    ctx.fillStyle = '#1a271a';
    ctx.fillRect(0, 0, W, H);
    // terrain base
    ctx.fillStyle = g.world.mapId === 'beach' ? '#bda46e' : g.world.mapId === 'backrooms' ? '#7c6f3f' : g.world.mapId === 'construction' ? '#8c7c62' : '#49643f';
    ctx.beginPath();
    ctx.roundRect(offX - 3, offY - 3, worldW * scale + 6, worldH * scale + 6, 7);
    ctx.fill();
    if (g.world.mapId === 'beach') {
      ctx.fillStyle = '#2e778e';
      ctx.fillRect(offX, toY(-17), worldW * scale, offY + worldH * scale - toY(-17));
      ctx.fillStyle = 'rgba(255,255,255,.24)';
      ctx.fillRect(offX, toY(-17), worldW * scale, 1.5);
    }
    if (g.world.mapId === 'backrooms') {
      ctx.strokeStyle = 'rgba(230,209,126,.16)';
      ctx.lineWidth = 1;
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(toX(i * 5.6 - 25.2), offY); ctx.lineTo(toX(i * 5.6 - 25.2), offY + worldH * scale); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(offX, toY(i * 5.6 - 25.2)); ctx.lineTo(offX + worldW * scale, toY(i * 5.6 - 25.2)); ctx.stroke();
      }
    }
    if (g.world.mapId === 'meadow') {
      // pond
      ctx.fillStyle = 'rgba(73,128,120,.7)';
      ctx.beginPath(); ctx.arc(toX(-19), toY(-1), 6.8 * scale, 0, Math.PI * 2); ctx.fill();
      // paths
      ctx.strokeStyle = 'rgba(201,178,126,.26)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(toX(0), toY(41)); ctx.quadraticCurveTo(toX(4), toY(24), toX(0), toY(4)); ctx.stroke();
    }
    if (g.world.mapId === 'construction') {
      ctx.strokeStyle = 'rgba(230,183,56,.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(toX(-14), toY(-23), 28 * scale, 22 * scale);
    }
    // hazards
    for (const h of g.world.hazards) {
      if (!h.radius || h.type === 'smoke' || h.type === 'puddle') continue;
      ctx.fillStyle = HAZARD_COLORS[h.type] || '#e2995b';
      ctx.globalAlpha = .8;
      ctx.beginPath();
      const r = Math.max(2, Math.min(7, h.radius * scale));
      ctx.arc(toX(h.x), toY(h.z), r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // npcs (alive)
    for (const npc of g.npcs) {
      if (npc.dead) continue;
      ctx.fillStyle = npc.state === 'scared' || npc.state === 'flee' ? '#ffb07a' : '#f27663';
      ctx.beginPath();
      ctx.arc(toX(npc.position.x), toY(npc.position.z), 2.1 * (this.miniDpr || 1), 0, Math.PI * 2);
      ctx.fill();
    }
    // player FOV
    const px = toX(g.player.position.x), py = toY(g.player.position.z);
    const yaw = g.player.yaw || 0;
    ctx.fillStyle = 'rgba(244,214,78,.09)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 26 * (this.miniDpr || 1), yaw - Math.PI / 2 - .5, yaw - Math.PI / 2 + .5);
    ctx.closePath();
    ctx.fill();
    // player arrow
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#f4d64e';
    ctx.beginPath();
    ctx.moveTo(0, -7 * (this.miniDpr || 1));
    ctx.lineTo(4.5 * (this.miniDpr || 1), 5 * (this.miniDpr || 1));
    ctx.lineTo(0, 2.6 * (this.miniDpr || 1));
    ctx.lineTo(-4.5 * (this.miniDpr || 1), 5 * (this.miniDpr || 1));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
