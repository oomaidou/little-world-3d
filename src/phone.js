import { MAPS, MAP_ORDER } from './config.js';
import { formatMoney, formatClock, choose, clamp } from './utils.js';
import { MiniGame } from './minigame.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const APPS = [
  { id: 'douyin', name: '抖音', icon: '抖', cls: 'app-douyin', sub: '刷两分钟' },
  { id: 'doubao', name: '豆包', icon: '豆', cls: 'app-doubao', sub: '聊点简单天' },
  { id: 'baidu', name: '百度', icon: '百', cls: 'app-baidu', sub: '查点没用的' },
  { id: 'game', name: '打小人', icon: '玩', cls: 'app-game', sub: '蓝色小人' },
  { id: 'surf', name: '冲浪', icon: '浪', cls: 'app-surf', sub: '外网小视频' },
  { id: 'map', name: '地图', icon: '图', cls: 'app-map', sub: '换个地方' },
];

const CLIPS = [
  { emoji: '🌅', author: '@海风不加糖', caption: '下班后骑车去海边，风把烦恼都吹跑了。#治愈 #日落', music: '♪ 落日飞车 - My Jinji', bg: 'linear-gradient(165deg,#283f65,#9c7a86 48%,#efb978 100%)', likes: '12.8w' },
  { emoji: '🐈', author: '@猫猫办事处', caption: '老板说今天必须上班，猫说：meow。#打工人 #猫', music: '♪ 猫咪踩奶进行曲', bg: 'linear-gradient(145deg,#3b2f31,#a66f5e 55%,#e9bea0 100%)', likes: '36.5w' },
  { emoji: '🛹', author: '@滑板不摔跤', caption: '这个动作练了三个月，摔了二百次。值。#滑板日常', music: '♪ Skate or Cry - Lemon', bg: 'linear-gradient(155deg,#1b2c33,#48706f 55%,#c0b47a 100%)', likes: '8.2w' },
  { emoji: '🍜', author: '@深夜食堂研究所', caption: '凌晨两点的一碗红烧牛肉面，有被治愈到。#夜宵 #碳水快乐', music: '♪ 泉水叮咚 - 小馆', bg: 'linear-gradient(150deg,#352520,#8c5139 55%,#e3a558 100%)', likes: '22.1w' },
  { emoji: '🦈', author: '@海边观察员', caption: '今天的鲨鱼看起来心情不错。它刚刚朝我眨了眨眼。#海洋', music: '♪ Jaws but cute - SFX', bg: 'linear-gradient(160deg,#102d42,#1c7081 55%,#80d3d0 100%)', likes: '5.7w' },
  { emoji: '🎮', author: '@小人乐园日报', caption: '听说最近有一个很缺德的沙盒游戏？#打小人 #今日份快乐', music: '♪ 整活进行时 - LITTLE WORLD', bg: 'linear-gradient(140deg,#24301e,#6d8b4c 55%,#f0c85b 100%)', likes: '99.9w' },
  { emoji: '🌧️', author: '@城市漫游指南', caption: '下雨天的便利店，暖光照得关东煮特别好吃。#城市散步', music: '♪ Rainy Convenience Store', bg: 'linear-gradient(150deg,#151b2a,#3b5b70 52%,#a08778 100%)', likes: '4.4w' },
  { emoji: '🪩', author: '@后室派对房间', caption: '如果你刷到这条视频，说明你已经切出世界了。#后室 #别回头', music: '♪ fluorescent hum 24/7', bg: 'linear-gradient(160deg,#48411f,#b4a14f 55%,#e1d27a 100%)', likes: '???' },
];

const SURF_VIDEOS = [
  { emoji: '🌊', title: '在世界的尽头冲浪 4K', source: 'wave.tv', bg: 'linear-gradient(150deg,#1a4d64,#4f9fb1 55%,#e3d6a4)' },
  { emoji: '🐋', title: '跟着鲸鱼游了一整天', source: 'ocean.cam', bg: 'linear-gradient(150deg,#112e45,#2a728c 55%,#79c8ce)' },
  { emoji: '🏔️', title: '无人区徒步，偶遇一场雪', source: 'nomad.ch', bg: 'linear-gradient(150deg,#596872,#a6b2ba 55%,#eef0e9)' },
  { emoji: '🚂', title: '坐慢火车穿过整个国家', source: 'slowrail.org', bg: 'linear-gradient(150deg,#543c2d,#9d6e4a 55%,#ddbd8d)' },
  { emoji: '🌌', title: '延时摄影：银河升起的一小时', source: 'nightsky.io', bg: 'linear-gradient(150deg,#111832,#384377 55%,#7a6ca7)' },
  { emoji: '🥐', title: '巴黎街角面包店的一天', source: 'bonjour.fr', bg: 'linear-gradient(150deg,#7d5a3d,#caa574 55%,#f0e0bc)' },
];

export class PhoneUI {
  constructor(game) {
    this.game = game;
    this.screen = document.getElementById('phone-screen');
    this.content = document.getElementById('phone-content');
    this.clockEl = document.getElementById('phone-clock');
    this.captionEl = document.getElementById('phone-caption');
    this.batteryEl = document.getElementById('phone-battery');
    this.homeBtn = document.getElementById('phone-home-btn');
    this.closeBtn = document.getElementById('phone-close-btn');
    this.visible = false;
    this.currentApp = 'home';
    this.clipIndex = 0;
    this.liked = new Set();
    this.chatMessages = [
      { role: 'bot', text: '嗨，我是豆包。今天想聊点什么？可以问我游戏攻略，也可以单纯吐个槽。' },
    ];
    this.searchQuery = '';
    this.searchDone = false;
    this.miniGame = null;
    this.timers = [];
    this.clockTimer = 0;
    this.surfWatch = null;
    this.homeBtn.addEventListener('click', () => this.goHome());
    this.closeBtn.addEventListener('click', () => this.close());
    this.screen.addEventListener('pointerdown', (e) => {
      if (e.target === this.screen) this.close();
    });
    this.updateClock();
    this.clockTimer = setInterval(() => this.updateClock(), 30000);
  }

  updateClock() {
    const d = new Date();
    if (this.clockEl) this.clockEl.textContent = formatClock(d.getHours() * 60 + d.getMinutes());
    if (this.game.mapTime) {
      const mins = this.game.mapTime;
      this.captionEl.textContent = `${this.game.world?.map.name || '小人乐园'} · 下班后的快乐老家`;
    }
  }

  open(app = 'home') {
    if (this.visible) return;
    this.visible = true;
    this.screen.classList.add('open');
    this.game.enterOverlay('phone');
    this.game.audio.phoneOpen?.();
    this.game.audio.click();
    this.updateClock();
    if (app === 'home') this.goHome();
    else this.openApp(app);
  }

  close() {
    if (!this.visible) return;
    this.visible = false;
    this.screen.classList.remove('open');
    this.stopMini();
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    this.surfWatch = null;
    this.chatMessages = this.chatMessages.filter((m) => !m.thinking);
    this.game.exitOverlay('phone');
    this.game.audio.click();
  }

  goHome() {
    this.stopMini();
    this.surfWatch = null;
    this.currentApp = 'home';
    this.renderHome();
  }

  renderHome() {
    const d = new Date();
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const time = formatClock(d.getHours() * 60 + d.getMinutes());
    const date = `${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
    const money = formatMoney(this.game.money);
    const battery = 82;
    this.content.innerHTML = `
      <div class="phone-home">
        <div class="home-widget">
          <div><div class="home-date">${date}</div><div class="home-time">${time}</div></div>
          <div class="home-location">小人乐园<br><span style="opacity:.7">晴 · 24°C</span></div>
        </div>
        <div class="home-pet">
          <div class="pet-copy">今日份心情<small>一只不想上班的猫</small></div>
          <div class="pet-figure"></div>
        </div>
        <div class="app-grid">
          ${APPS.map((a) => `
            <button class="phone-app-icon" data-app="${a.id}" aria-label="打开${a.name}">
              <span class="app-square ${a.cls}">${a.icon}</span>
              <small>${a.name}</small>
            </button>`).join('')}
        </div>
        <div class="home-dock">
          <div class="dock-app" style="background:#f5d858;color:#1b1b17">¥</div>
          <div class="dock-app" style="background:#dfeeff;color:#3b83da">豆</div>
          <div class="dock-app" style="background:#171a1b;color:#f5f5ed">抖</div>
          <div class="dock-app" style="background:#b9e3cb;color:#286e50">图</div>
        </div>
        <div class="home-caption">LITTLE WORLD PHONE · 小游戏金币可直接用于黑市</div>
      </div>`;
    this.content.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => this.openApp(b.dataset.app)));
    this.captionEl.textContent = '下班后的快乐老家';
    this.batteryEl.textContent = battery + '%';
  }

  appHeader(title, sub = '') {
    return `<div class="app-head"><button class="app-back" data-back aria-label="返回">‹</button><strong>${title}</strong><small>${sub}</small></div>`;
  }

  bindBack(root = this.content) {
    root.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => this.goHome()));
  }

  openApp(id) {
    this.stopMini();
    this.currentApp = id;
    if (id === 'douyin') this.renderDouyin();
    else if (id === 'doubao') this.renderDoubao();
    else if (id === 'baidu') this.renderBaidu();
    else if (id === 'game') this.renderGame();
    else if (id === 'surf') this.renderSurf();
    else if (id === 'map') this.renderMap();
    else this.renderHome();
    this.game.audio.click();
  }

  // ------------------------------------------------------- Douyin
  renderDouyin() {
    const clip = CLIPS[this.clipIndex % CLIPS.length];
    const likeCount = this.liked.has(this.clipIndex) ? '已喜欢' : clip.likes;
    this.content.innerHTML = `
      <div class="phone-app">
        <div class="app-head dark-head" style="background:#15191a;color:#f7f1e3;border-color:rgba(255,255,255,.08)">
          <button class="app-back" data-back style="background:rgba(255,255,255,.1);color:#fff" aria-label="返回">‹</button>
          <strong>抖音</strong><small style="color:rgba(255,255,255,.36)">OFFLINE FEED · 没有网也能刷</small>
        </div>
        <div class="douyin-stage">
          <div class="video-bg" style="background:${clip.bg}"></div>
          <div class="video-emoji">${clip.emoji}</div>
          <div class="douyin-top"><span>推荐</span><span>${this.clipIndex + 1} / ${CLIPS.length} · 本地视频</span></div>
          <div class="video-copy">
            <div class="video-author">${clip.author}</div>
            <div class="video-caption">${esc(clip.caption)}</div>
            <div class="video-music">${esc(clip.music)}</div>
          </div>
          <div class="video-actions">
            <button class="video-action ${this.liked.has(this.clipIndex) ? 'liked' : ''}" id="like-btn"><span class="vicon">♥</span><small>${likeCount}</small></button>
            <div class="video-action"><span class="vicon">💬</span><small>${randomCount(this.clipIndex * 37 + 12)}</small></div>
            <div class="video-action"><span class="vicon">↗</span><small>分享</small></div>
          </div>
          <div class="douyin-swipe"><span>下滑切换</span><button id="next-clip">下一个 ↓</button></div>
          <div class="douyin-progress"><i></i></div>
        </div>
      </div>`;
    this.bindBack();
    this.captionEl.textContent = '抖音 · 离线视频推荐';
    this.content.querySelector('#like-btn').addEventListener('click', () => {
      if (this.liked.has(this.clipIndex)) this.liked.delete(this.clipIndex); else this.liked.add(this.clipIndex);
      this.game.audio.click();
      this.renderDouyin();
    });
    this.content.querySelector('#next-clip').addEventListener('click', () => this.nextClip());
    const stage = this.content.querySelector('.douyin-stage');
    let sx = 0, sy = 0;
    stage.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointerup', (e) => {
      if (e.clientY - sy < -30 || e.clientX - sx < -45) this.nextClip();
    });
    let wheelLock = false;
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (wheelLock || Math.abs(e.deltaY) < 8) return;
      wheelLock = true;
      setTimeout(() => { wheelLock = false; }, 380);
      this.nextClip();
    }, { passive: false });
  }

  nextClip() {
    this.clipIndex = (this.clipIndex + 1) % CLIPS.length;
    this.game.audio.click();
    this.renderDouyin();
  }

  // ------------------------------------------------------- Doubao
  renderDoubao() {
    this.content.innerHTML = `
      <div class="phone-app">
        ${this.appHeader('豆包', '离线演示 · 不会真的联网')}
        <div class="chat-wrap">
          <div class="chat-head">
            <div class="chat-avatar">豆</div>
            <div class="chat-title">豆包<small>你的赛博搭子</small></div>
            <span class="chat-online"></span>
          </div>
          <div class="chat-log" id="chat-log">
            ${this.chatMessages.map((m) => `<div class="chat-bubble ${m.role === 'user' ? 'user' : ''} ${m.thinking ? 'thinking' : ''}">${esc(m.text)}</div>`).join('')}
          </div>
          <div class="chat-suggestions">
            <button data-suggest="这个游戏怎么玩？">怎么玩？</button>
            <button data-suggest="钓竿怎么用？">钓竿怎么用</button>
            <button data-suggest="你怕鲨鱼吗？">怕鲨鱼吗</button>
            <button data-suggest="推荐一道夜宵">夜宵推荐</button>
          </div>
          <div class="chat-input">
            <input id="chat-input" placeholder="和豆包聊点简单的…" maxlength="80" autocomplete="off" />
            <button id="chat-send" aria-label="发送">↑</button>
          </div>
        </div>
      </div>`;
    this.bindBack();
    this.captionEl.textContent = '豆包 · 无聊可聊，别太当真';
    const log = this.content.querySelector('#chat-log');
    log.scrollTop = log.scrollHeight;
    const send = () => {
      const input = this.content.querySelector('#chat-input');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      this.sendChat(text);
    };
    this.content.querySelector('#chat-send').addEventListener('click', send);
    this.content.querySelector('#chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); send(); }
    });
    this.content.querySelectorAll('[data-suggest]').forEach((b) => b.addEventListener('click', () => {
      this.content.querySelector('#chat-input').value = b.dataset.suggest;
      this.sendChat(b.dataset.suggest);
    }));
    setTimeout(() => this.content.querySelector('#chat-input')?.focus(), 50);
  }

  sendChat(text) {
    this.chatMessages.push({ role: 'user', text });
    this.chatMessages.push({ role: 'bot', text: '让我想想…', thinking: true });
    this.renderDoubao();
    this.game.audio.click();
    const t = setTimeout(() => {
      this.chatMessages = this.chatMessages.filter((m) => !m.thinking);
      this.chatMessages.push({ role: 'bot', text: doubaoReply(text) });
      if (this.currentApp === 'doubao') this.renderDoubao();
    }, 520 + Math.random() * 400);
    this.timers.push(t);
  }

  // ------------------------------------------------------- Baidu
  renderBaidu() {
    this.content.innerHTML = `
      <div class="phone-app">
        ${this.appHeader('百度', '离线演示 · 不联网')}
        <div class="baidu-app">
          <div class="baidu-search">
            <span class="baidu-logo">百度</span>
            <input id="baidu-input" placeholder="搜点什么…（离线演示）" value="${esc(this.searchQuery)}" maxlength="50" />
            <button id="baidu-go">搜索</button>
          </div>
          <div class="baidu-content" id="baidu-content">
            ${this.renderBaiduResults()}
          </div>
        </div>
      </div>`;
    this.bindBack();
    this.captionEl.textContent = '百度 · 断网也能查百科';
    const go = () => {
      this.searchQuery = this.content.querySelector('#baidu-input').value.trim();
      this.searchDone = !!this.searchQuery;
      this.game.audio.click();
      this.renderBaidu();
    };
    this.content.querySelector('#baidu-go').addEventListener('click', go);
    this.content.querySelector('#baidu-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    this.content.querySelectorAll('[data-hot]').forEach((b) => b.addEventListener('click', () => {
      this.searchQuery = b.dataset.hot; this.searchDone = true; this.renderBaidu();
    }));
  }

  renderBaiduResults() {
    if (!this.searchDone) {
      return `
        <div class="baidu-welcome">
          <h3>今天想查点什么？</h3>
          <p>这是一个离线版百度。它知道很多没用的知识，但不知道今天的彩票号码。</p>
          <div class="baidu-hot"><span>热搜</span>小人乐园</div>
          <div class="baidu-tags">
            <button data-hot="小人为什么看见枪就举手">小人为什么举手</button>
            <button data-hot="鲨鱼会吃小人吗">鲨鱼会吃小人吗</button>
            <button data-hot="后室怎么出去">后室怎么出去</button>
            <button data-hot="整活的一百种方式">整活的一百种方式</button>
            <button data-hot="流沙自救指南">流沙自救指南</button>
          </div>
        </div>`;
    }
    const q = this.searchQuery;
    const results = baiduResults(q);
    return `
      <div class="baidu-hot" style="margin-bottom:8px"><span>结果</span>${esc(q)} · 约 ${randomCount(q.length * 913)} 条结果</div>
      ${results.map((r) => `
        <div class="baidu-result">
          <h4>${esc(r.title)}</h4>
          <p>${esc(r.snippet)}</p>
          <small>${esc(r.source)}</small>
        </div>`).join('')}
      <div style="font-size:7px;color:#9aa5ae;text-align:center;padding:13px 0 4px">—— 离线演示结果，不构成任何建议 ——</div>`;
  }

  // ------------------------------------------------------- Surf
  renderSurf() {
    if (this.surfWatch != null) {
      const v = SURF_VIDEOS[this.surfWatch];
      this.content.innerHTML = `
        <div class="phone-app">
          <div class="surf-app" style="position:relative">
            ${this.appHeader('冲浪', '外网小视频 · 离线模拟')}
            <div class="surf-watch">
              <div class="surf-video" style="background:${v.bg}">
                <button class="surf-back" data-surf-back>‹</button>
                <span class="big-emoji">${v.emoji}</span>
                <div class="scanlines"></div>
              </div>
              <div class="surf-watch-copy">${esc(v.title)}<small>${esc(v.source)} · 假装来自外网</small></div>
            </div>
          </div>
        </div>`;
      this.bindBack();
      this.captionEl.textContent = '冲浪 · 世界那么大，先看看视频';
      this.content.querySelector('[data-surf-back]').addEventListener('click', () => { this.surfWatch = null; this.renderSurf(); });
      return;
    }
    this.content.innerHTML = `
      <div class="phone-app">
        <div class="surf-app">
          ${this.appHeader('冲浪', '外网小视频 · 离线模拟')}
          <div class="surf-bar"><span class="surf-brand">WAVE</span><span class="surf-url">https://wave.tv/feed?offline=1</span></div>
          <div class="surf-grid">
            ${SURF_VIDEOS.map((v, i) => `
              <button class="surf-card" data-surf="${i}">
                <div class="surf-thumb" style="background:${v.bg}">${v.emoji}</div>
                <strong>${esc(v.title)}</strong>
                <small>${esc(v.source)}</small>
              </button>`).join('')}
          </div>
        </div>
      </div>`;
    this.bindBack();
    this.captionEl.textContent = '冲浪 · 世界那么大，先看看视频';
    this.content.querySelectorAll('[data-surf]').forEach((b) => b.addEventListener('click', () => {
      this.surfWatch = +b.dataset.surf;
      this.game.audio.click();
      this.renderSurf();
    }));
  }

  // ------------------------------------------------------- Map
  renderMap() {
    this.content.innerHTML = `
      <div class="phone-app">
        <div class="phone-map-app">
          ${this.appHeader('地图', '切换出生点 · 钱和道具会保留')}
          <div class="phone-map-list">
            ${MAP_ORDER.map((id) => {
              const m = MAPS[id];
              return `<button class="phone-map-item ${this.game.world.mapId === id ? 'selected' : ''}" data-mapid="${id}">
                <div class="phone-map-art" style="background:${m.preview === 'beach' ? 'linear-gradient(160deg,#ffd08b,#78c6c8)' : m.preview === 'site' ? 'linear-gradient(160deg,#c8c1ad,#9c8567)' : m.preview === 'backrooms' ? 'linear-gradient(160deg,#d6c877,#a9964d)' : 'linear-gradient(160deg,#b9df9b,#6a9f5a)'}">${m.icon}</div>
                <div class="phone-map-copy"><strong>${m.name}</strong><small>${m.desc.slice(0, 30)}…</small></div>
                <span class="map-go">${this.game.world.mapId === id ? '在这里' : '前往'}</span>
              </button>`;
            }).join('')}
          </div>
          <div style="font-size:7px;color:#8a988d;text-align:center;padding:10px 18px 12px;line-height:1.6">切换地图后，场上的小人会换一批。<br>但你的钱、武器和缺德值都会留下来。</div>
        </div>
      </div>`;
    this.bindBack();
    this.captionEl.textContent = '地图 · 换个地方继续整活';
    this.content.querySelectorAll('[data-mapid]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.mapid;
      if (id === this.game.world.mapId) { this.goHome(); return; }
      this.close();
      setTimeout(() => this.game.switchMap(id), 140);
    }));
  }

  // ------------------------------------------------------- Mini game
  renderGame() {
    this.content.innerHTML = `
      <div class="phone-app game-app">
        <div class="game-top">
          <button class="app-back" data-back style="background:rgba(255,255,255,.1);color:#fff;flex:none" aria-label="返回">‹</button>
          <div><strong>打小人 · 蓝色小人</strong><small style="display:block;margin-top:2px">INFINITE HP · 自动瞄准</small></div>
          <div class="game-score-row"><span>金币 <b id="mini-coins">${formatMoney(this.game.money)}</b></span></div>
        </div>
        <div class="game-canvas-wrap"><canvas id="mini-game-canvas"></canvas><div class="mini-overlay" id="mini-overlay"></div></div>
        <div class="game-bottom"><span>小游戏金币会进入整活钱包</span><div class="game-controls"><span class="pad-hint"><kbd>WASD</kbd> 移动</span></div></div>
      </div>`;
    this.bindBack();
    const canvas = this.content.querySelector('#mini-game-canvas');
    const overlay = this.content.querySelector('#mini-overlay');
    overlay.style.display = 'flex';
    this.miniGame = new MiniGame(canvas, overlay, {
      audio: this.game.audio,
      onPayout: (coins, info) => {
        this.game.addMoney(coins, '小游戏金币');
        this.game.toast(`小游戏结算 +${coins} 金币 · 打倒 ${info.kills} 个红色小人`, 'good', '🪙');
        this.captionEl.textContent = '打小人 · 金币到账';
        const el = this.content.querySelector('#mini-coins');
        if (el) el.textContent = formatMoney(this.game.money);
      },
    });
    this.captionEl.textContent = '打小人小游戏 · 金币通用于黑市';
    this.content.querySelector('[data-back]')?.addEventListener('click', () => { this.stopMini(); this.goHome(); });
    // Auto-start? leave start screen for clarity.
  }

  stopMini() {
    if (this.miniGame) { this.miniGame.stop(); this.miniGame = null; }
  }

  setMoneyDisplay() {
    const el = this.content.querySelector('#mini-coins');
    if (el) el.textContent = formatMoney(this.game.money);
  }
}

function randomCount(seed) {
  const n = (Math.sin(seed) * 43758.5453) % 1;
  const v = Math.abs(n) * 90000 + 1024;
  return v > 10000 ? (v / 10000).toFixed(1) + 'w' : Math.floor(v).toString();
}

function doubaoReply(text) {
  const t = text.toLowerCase();
  if (/你好|hi|hello|嗨/.test(t)) return '你好呀。我是豆包，一个只会聊天的豆包。今天想整点什么活？';
  if (/钓|钓竿|鱼/.test(t)) return '钓竿是这游戏里最快乐的道具：左键瞄准小人甩竿，滚轮收放高度，右键放生。挂久了真的有概率脱钩。温馨提示：鱼不会说话，小人会喊 HELP。';
  if (/小游戏|金币|赚钱/.test(t)) return '手机里的「打小人」小游戏可以赚金币。你是无限血的蓝色小人，自动瞄准红色小人。打完一把，金币会直接进钱包，可以拿去黑市买 AK。';
  if (/鲨鱼|海|沙滩/.test(t)) return '我不怕鲨鱼，因为我住在手机里。沙滩地图的深水区有一条很敬业的鲨鱼，如果小人不小心掉进去……嗯，它会给五星好评。';
  if (/后室|backroom|backrooms/i.test(t)) return '后室？如果你已经切出了现实，就沿着黄色墙走。不要相信荧光灯的嗡鸣，也不要在电梯井旁边发呆。那里的手机没有信号，只有小游戏能玩。';
  if (/武器|枪|ak|霰弹|狙/i.test(t)) return '新手推荐手枪 + 手铐 + 绳索 + 钓竿。想高效整活可以买霰弹枪贴脸，想优雅一点就 AK 全自动。所有武器永久解锁、无限弹药，不血腥，只掉星星。';
  if (/手铐|绳|捆/.test(t)) return '对着小人左键用手铐或绳索捆住，再走近按 E 就能拖走。你可以拖到流沙、硫酸、断头台旁边再放手，我不建议，但我不会拦你。';
  if (/流沙|岩浆|硫酸|危险/.test(t)) return '绿野营地的危险设施：东边流沙、西北岩浆、西边硫酸、南边断头台，还有蛇窝。小人进去会自动表演一段即兴舞蹈，然后冒星星退场。你本人不会受伤，放心。';
  if (/吃|夜宵|饿/.test(t)) return '推荐：楼下便利店的关东煮，加一个溏心蛋。认真建议：别在玩这个游戏的时候吃红色的东西。';
  if (/漂亮|美女|帅|喜欢/.test(t)) return '乐园里的小人都是随机生成的，有圆润的脸、会眨的眼睛和各式各样的发型。不过提醒一下，打人不如夸人，夸人不用花钱。';
  if (/警察|报警/.test(t)) return '这里没有警察。设置里也没有。地图上也没有。你再问一百遍也没有。';
  if (/你是谁|名字/.test(t)) return '我是豆包，住在小人乐园的手机里。严格来说是离线演示版豆包，只会聊点简单的天，不会联网，也不会告密。';
  return choose([
    '这个问题有点超纲，但我觉得可以。人生嘛，先整活再说。',
    '嗯……我认真思考了一秒。答案是：看你想怎么玩。',
    '虽然我只是一段离线的代码，但我支持你的每个决定（除了伤害现实中的小人）。',
    '你的问题很有想法。要不要先试试手机里的「打小人」小游戏？',
    '我懂，但我不说。毕竟手机里只有这么大点地方。',
  ]);
}

function baiduResults(query) {
  const q = query;
  const make = (title, snippet, source) => ({ title, snippet, source });
  if (/后室|backroom/i.test(q)) return [
    make('后室 Level 0 - 黄色房间生存指南', '保持冷静，沿着潮湿的地毯前进。不要进入没有荧光灯的黑暗走廊。如果听见有人喊 HELP，先确认他是不是在钓鱼。', 'backrooms-wiki.cn'),
    make('如果我不小心切出了现实世界怎么办？', '第一步：停止惊慌。第二步：找有光的地方。第三步：尽快回到本页面，这里至少还有 WiFi（假的）。', 'zhidao.example'),
    make('后室的手机为什么没有信号？', '因为后室是一个离线关卡。小游戏仍然可以运行，但电话打不出去，鲨鱼也进不来。', 'tech.note'),
  ];
  if (/鲨鱼|shark/i.test(q)) return [
    make('鲨鱼会吃小人吗？一篇不太严谨的观察', '当小人进入深水区并停止挣扎约 2 秒后，鲨鱼会靠近。注意：这不是血腥场景，而是卡通式的五星外卖演出。', 'ocean.cam'),
    make('落日海滩地图全攻略', '出生点向北是海，向东有浮潜点。不要被沙滩上的流沙骗了，它看起来只是颜色深一点的沙子。', 'littleworld.fan'),
    make('如何把小人弄进海里？', '钓鱼竿可以。据不愿透露姓名的玩家介绍：“滚轮往下放一点，再松开右键，效果很解压。”', 'bbs.example'),
  ];
  if (/小人为什么|举手|枪/.test(q)) return [
    make('为什么小人看见枪就举手？', '这是小人乐园的行为设定：当玩家手持任意武器进入 14 米范围内，且小人能看见玩家时，会触发「举手投降」状态。他们不会报警，因为这里没有警察。', 'littleworld.fan'),
    make('有没有小人会反抗？', '不会。他们会跑、会喊、会举手，还会在流沙里请求 HELP，但不会伤害你。沙盒模式里，你永远是安全的。', 'game-guide.example'),
    make('如何让小人放下戒心？', '理论上把枪收起来站远一点。不过他们很快就会忘记你刚才做了什么，因为内存只有这么多。', 'daily.note'),
  ];
  if (/流沙|岩浆|硫酸/.test(q)) return [
    make('流沙自救指南（动画版）', '不要剧烈挣扎，尽量让身体后仰，慢慢把腿拔出来。如果已经陷到脖子，建议喊 HELP，效果不一定有，但比较有仪式感。', 'wildsafe.org'),
    make('硫酸池是什么颜色的？', '在本作中是漂亮的荧光绿色，会冒小泡泡。现实中的酸非常危险，请只在游戏里远观。', 'safety.edu'),
    make('绿野营地危险设施地图', '西北：岩浆池 | 西：硫酸池 | 东南：流沙 | 南：断头台 | 东：蛇窝。每个设施都有牌子，字很大。', 'littleworld.fan'),
  ];
  return [
    make(`${q} - 百度百科`, `${q}是一个值得了解的话题。本页面由离线演示系统根据你的搜索生成了一个不存在的词条。但字是真的。`, 'baike.demo'),
    make(`关于“${q}”的 10 个冷知识`, `你可能不知道，${q}在互联网上被讨论了很多次。这个结果只是占位符，但排版很认真。`, 'zhidao.demo'),
    make(`${q} 最新相关信息`, `由于这是单机离线页面，没有真正的实时信息。不过小人乐园里的小人还在等你，他们暂时不会更新。`, 'news.demo'),
    make(`如何评价“${q}”？`, `谢邀。人在小人乐园，刚下钓竿。我的评价是：先别搜了，来玩一局小游戏。`, 'bbs.demo'),
  ];
}
