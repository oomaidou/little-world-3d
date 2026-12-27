export const STARTING_MONEY = 420;
export const STARTING_ITEMS = ['pistol', 'cuffs', 'rope', 'rod'];

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: '制式手枪', en: 'PISTOL', icon: '枪', slot: 1, kind: 'gun',
    price: 0, color: '#9ed8ff', accent: '#5eb8f0',
    desc: '轻巧、稳定、一发一个小朋友。按住可点射。',
    damage: 38, headshot: 2.2, rate: 0.28, mag: 12, reload: 1.08,
    spread: 0.006, pellets: 1, kick: 2.2, knock: 2.0, auto: false, sound: 'pistol',
    muzzle: 0.16,
  },
  shotgun: {
    id: 'shotgun', name: '双管霰弹枪', en: 'SHOTGUN', icon: '霰', slot: 2, kind: 'gun',
    price: 260, color: '#ffd27a', accent: '#e8a32e',
    desc: '贴脸无敌。一次喷出九颗丸子，专治嘴硬小人。',
    damage: 15, headshot: 1.9, rate: 0.82, mag: 6, reload: 1.7,
    spread: 0.075, pellets: 9, kick: 7.5, knock: 8.5, auto: false, sound: 'shotgun',
    muzzle: 0.24,
  },
  ak47: {
    id: 'ak47', name: 'AK-47', en: 'RIFLE', icon: 'AK', slot: 3, kind: 'gun',
    price: 620, color: '#ff9f83', accent: '#d95b3e',
    desc: '全自动快乐制造机。扳机一扣，小人们排队倒下。',
    damage: 27, headshot: 2.0, rate: 0.095, mag: 30, reload: 1.9,
    spread: 0.023, pellets: 1, kick: 2.8, knock: 2.8, auto: true, sound: 'rifle',
    muzzle: 0.2,
  },
  sniper: {
    id: 'sniper', name: '玩具狙击枪', en: 'SNIPER', icon: '狙', slot: 4, kind: 'gun',
    price: 980, color: '#c9b5ff', accent: '#8169d8',
    desc: '超远射程，右键开镜。命中头部有额外的星星特效。',
    damage: 150, headshot: 1.5, rate: 1.35, mag: 5, reload: 2.2,
    spread: 0.0015, pellets: 1, kick: 8, knock: 7, auto: false, sound: 'sniper',
    muzzle: 0.35, zoom: 28,
  },
  molotov: {
    id: 'molotov', name: '燃烧瓶', en: 'MOLOTOV', icon: '火', slot: 5, kind: 'throwable',
    price: 190, color: '#ffab6b', accent: '#e45d25',
    desc: '扔出去，砸出一片温暖的火海。小人会跳踢踏舞。',
    damage: 0, rate: 0.9, cooldown: 0.9, sound: 'throw', fireRadius: 4.2, fireTime: 9,
  },
  smoke: {
    id: 'smoke', name: '烟雾弹', en: 'SMOKE', icon: '烟', slot: 6, kind: 'throwable',
    price: 120, color: '#bcd5d1', accent: '#6e9994',
    desc: '一团浓郁的白烟。没有警察需要躲，但氛围感拉满。',
    damage: 0, rate: 1.0, cooldown: 1.0, sound: 'throw', smokeRadius: 6, smokeTime: 12,
  },
  cuffs: {
    id: 'cuffs', name: '亮银手铐', en: 'CUFFS', icon: '铐', slot: 7, kind: 'tool',
    price: 0, color: '#d9e3e8', accent: '#8498a2',
    desc: '咔哒。小手一背，只能乖乖看你在旁边整活。',
    range: 6.4, rate: 0.65, tool: 'cuffs',
  },
  rope: {
    id: 'rope', name: '户外绳', en: 'ROPE', icon: '绳', slot: 8, kind: 'tool',
    price: 60, color: '#e7c78f', accent: '#aa7d45',
    desc: '把小人捆成一只安静的小粽子，拖去任何地方。',
    range: 6.8, rate: 0.7, tool: 'rope',
  },
  rod: {
    id: 'rod', name: '强力钓竿', en: 'FISHING ROD', icon: '钓', slot: 9, kind: 'tool',
    price: 160, color: '#9de1bd', accent: '#3f9f73',
    desc: '瞄准小人甩竿。滚轮收放，挂太久会出人命。',
    range: 26, rate: 0.8, tool: 'rod',
  },
};

export const SHOP_ITEMS = Object.values(WEAPONS);

export const MAPS = {
  meadow: {
    id: 'meadow', name: '绿野营地', en: 'EMERALD CAMP', icon: '⛺',
    tagline: '风吹草低，适合放倒几个小人。',
    desc: '松林、湖泊与一大片软乎乎的草地。流沙、岩浆、硫酸池和断头台都替你准备好了。',
    population: 14, reward: 1.0, hour: 16 * 60 + 20,
    sky: ['#7fc8ff', '#d8efff', '#f7ecc6'], fog: '#cfe5c4', fogDensity: 0.0062,
    ground: '#77a854', accent: '#e8c35a', mapColor: '#7fbe6b',
    weather: '晴 · 24°C',
    spawn: { x: 0, z: 42, yaw: Math.PI },
    preview: 'green',
    hazards: ['熔岩池', '硫酸池', '流沙', '断头台', '蛇窝', '泳池'],
  },
  beach: {
    id: 'beach', name: '落日海滩', en: 'SUNSET COVE', icon: '🌊',
    tagline: '海风、椰树，和一条不太挑食的鲨鱼。',
    desc: '金色沙滩与玻璃海。把小人赶进深水区，海底的鲨鱼会给你一个满意的五星好评。',
    population: 13, reward: 1.1, hour: 18 * 60 + 42,
    sky: ['#8ec9ef', '#ffcf8d', '#ff9a73'], fog: '#ffd5aa', fogDensity: 0.0055,
    ground: '#e8c889', accent: '#ff9a61', mapColor: '#e3b86b',
    weather: '多云 · 27°C',
    spawn: { x: 0, z: 40, yaw: Math.PI },
    preview: 'beach',
    hazards: ['鲨鱼', '流沙', '深水区'],
  },
  construction: {
    id: 'construction', name: '疯狂工地', en: 'SITE 07', icon: '🏗️',
    tagline: '安全帽戴好，快乐施工。',
    desc: '没建完的楼、会动的叉车、可以荡起来的铁球。水泥坑和钢筋井都算工地福利。',
    population: 13, reward: 1.15, hour: 11 * 60 + 8,
    sky: ['#8ab7d7', '#d9e4e5', '#e8d4b4'], fog: '#c8bca8', fogDensity: 0.007,
    ground: '#b1a17e', accent: '#f2be3d', mapColor: '#c3a46a',
    weather: '晴 · 22°C',
    spawn: { x: 0, z: 40, yaw: Math.PI },
    preview: 'site',
    hazards: ['水泥坑', '钢筋井', '铁球', '叉车'],
  },
  backrooms: {
    id: 'backrooms', name: '后室 Level 0', en: 'THE BACKROOMS', icon: '🚪',
    tagline: '如果你不小心切出了现实。',
    desc: '无尽的黄墙、湿漉漉的地毯、荧光灯的嗡鸣。这里的小人也都迷路了，手机没有信号。',
    population: 10, reward: 1.35, hour: 0,
    sky: ['#d8c983', '#b7a65b', '#8f8348'], fog: '#cbbb75', fogDensity: 0.028,
    ground: '#9b8b52', accent: '#e5d477', mapColor: '#b8a75d',
    weather: '室内 · 荧光灯',
    spawn: { x: 0, z: 28, yaw: Math.PI },
    preview: 'backrooms',
    hazards: ['电梯井', '积水区'],
  },
};

export const MAP_ORDER = ['meadow', 'beach', 'construction', 'backrooms'];

export const FIRST_NAMES_F = ['林小满', '苏糖糖', '陈念念', '方知夏', '沈梨梨', '周可颂', '姜桃桃', '许星野', '白露', '唐蜜', '温小圆', '夏栀', '顾南乔', '叶可可'];
export const FIRST_NAMES_M = ['陆一鸣', '江小川', '陈子昂', '许野', '沈知遥', '周放', '林一木', '宋屿', '商陆', '顾言', '白敬亭', '唐小虎', '夏一舟', '叶时'];
export const JOBS_F = ['人气主播', '插画师', '咖啡师', '研究生', '女团练习生', '宠物医生', '旅行博主', '花店老板', '平面模特', '游戏策划'];
export const JOBS_M = ['程序员', '篮球教练', '男模', 'rapper', '健身教练', '摄影师', '建筑设计师', '咖啡师', '产品经理', '乐队主唱'];

export const SKIN_TONES = [0xffd9b8, 0xf7c8a3, 0xe9b38c, 0xd69a72, 0xbe7f5b, 0x9b6248, 0x7c4c38, 0xf3cfb4];
export const HAIR_COLORS = [0x241b16, 0x3a261b, 0x5d3d28, 0x865b38, 0xb88955, 0x2c2924, 0xcf9d64, 0x6a4335, 0x312a32, 0xa85f3f, 0xd3c0a3];
export const SHIRT_COLORS = [
  0xf6efe1, 0xef8b7e, 0x7fb9b0, 0x7c98d9, 0xf0c85e, 0xc8a2d8, 0x83bb81,
  0xefb1c8, 0x52616b, 0xe8e3d7, 0x9c6b52, 0x72a8d8, 0xd9775f, 0x6d8c68,
  0xb8d8cb, 0xf4d7a1, 0x8f80b7, 0x282b32,
];
export const PANTS_COLORS = [0x344150, 0x222b37, 0x5b5261, 0x7a6b57, 0x3f4f47, 0xc7bca8, 0x8b6e54];
export const SHOE_COLORS = [0xf2eee3, 0x2c2d30, 0xe7d6ba, 0x415f76, 0xc45e54, 0x7b8d67];

export const FEAR_LINES = [
  '别、别过来！我把午饭钱给你！',
  '好汉饶命！我什么都没看见！',
  '等等，这里不是没有警察吗？',
  '我上有老下有小，家里还有一只猫！',
  '枪放下，咱们好好说！',
  'Help! 我还年轻，别这样！',
  '我这就举手，别打我脸！',
  '兄弟，我只是来散步的！',
  '你要多少钱，我扫你！',
  '不是，哥们？',
];
export const HURT_LINES = ['哎哟！', '疼疼疼！', '别打脸别打脸！', '我错了还不行吗！', '这一下是真疼！', '嗷——', '我的新衣服！'];
export const IDLE_LINES = ['信号怎么又没了…', '家人们谁懂啊。', '这个视频也太好笑了。', '今晚吃什么好呢。', '好想下班。', '这个滤镜绝了。', '刷五分钟就睡…', '有人在拍我吗？'];
export const TIED_LINES = ['松开我！这不合规！', '我手都麻了…', '你这样是找不到对象的！', '救命啊！有没有人！', '我工资还没领呢…'];
export const HOOK_LINES = ['HELP! 放我下来！', '晕了晕了要晕了！', '钓我干嘛呀！我不是鱼！', '大哥我错了，真的错了！', '妈妈——'];
export const HAZARD_LINES = ['烫烫烫烫！', 'HELP! 我陷进去了！', '这水怎么是绿色的？！', '救命啊——', '我鞋！我的鞋还在里面！', '别拉我，我还能抢救一下！'];
export const PANIC_LINES = ['快跑啊！那个人有枪！', '报警！啊不对，这里没警察！', '别推我！', '太吓人了！', '我先走一步！'];

export const TASK_DEFS = [
  { id: 'knock', label: '放倒 5 个小人', target: 5, reward: 90, icon: '✦' },
  { id: 'hazard', label: '用危险设施淘汰 1 个小人', target: 1, reward: 140, icon: '☠' },
  { id: 'phone', label: '顺走 1 部小人手机', target: 1, reward: 80, icon: '▣' },
];

export const RARITY_LABEL = { common: '常规', rare: '稀有', epic: '传说' };
