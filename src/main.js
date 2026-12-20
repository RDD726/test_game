import * as THREE from 'three';
import { FloatingJoystick } from './input.js';
import { buildSnowWorld } from './world.js';
import { Player } from './player.js';
import { FlyingItemManager, ParticleManager } from './items.js';
import { CookingPotStation, UnlockPad, UpgradePad, SalesCounter, ConveyorBelt } from './stations.js';
import { ForestGatherStation, RawMeatGatherStation, ProcessingStation, TrashCanStation } from './craftStations.js';
import { MeatSupplyStation, MeatPackerStation, TruckDockStation } from './meatArea.js';
import { CustomerManager } from './customers.js';
import { SoundManager } from './audio.js';

const container = document.getElementById('game-container');
const canvas = document.getElementById('game-canvas');
const moneyTextEl = document.getElementById('money-text');
const moneyPillEl = document.getElementById('money-pill');
const levelTextEl = document.getElementById('level-text');
const levelPillEl = document.getElementById('level-pill');
const xpBarFillEl = document.getElementById('xp-bar-fill');
const bagTextEl = document.getElementById('bag-text');
const worldUiLayer = document.getElementById('world-ui-layer');
const unlockBannerEl = document.getElementById('unlock-banner');
const muteBtnEl = document.getElementById('mute-btn');
const levelupModalEl = document.getElementById('levelup-modal');
const levelupTitleEl = document.getElementById('levelup-title');
const skillCardsEl = document.getElementById('skill-cards');

const sound = new SoundManager();
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('keydown', () => sound.unlock(), { once: true });
muteBtnEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  const muted = sound.toggleMute();
  muteBtnEl.textContent = muted ? '🔇' : '🔊';
});

// Three.js セットアップ
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);

// ワールドと主要システム
const world = buildSnowWorld(scene);
const joystick = new FloatingJoystick(container);
const flyingItems = new FlyingItemManager(scene);
const particles = new ParticleManager(scene);
const player = new Player(scene);

// ステージ設備の配置（上・中・下の4レーンでコンベアもレジも一切被らない設計）
const forestGather = new ForestGatherStation(scene, -11.8, 4.8);
const rawMeatGather = new RawMeatGatherStation(scene, -11.8, -4.8);

const woodProcessor = new ProcessingStation(scene, {
  x: -5.4,
  z: 4.8,
  inputType: 'log',
  outputType: 'firewood',
  inIcon: '🪵',
  outIcon: '🪓',
  accentColor: 0xf59e0b,
  duration: 1.35,
  workerColor: 0xf59e0b,
});

const meatGrill = new ProcessingStation(scene, {
  x: -5.4,
  z: -4.8,
  inputType: 'meat',
  outputType: 'grilledMeat',
  inIcon: '🍖',
  outIcon: '🔥🥩',
  accentColor: 0xef4444,
  duration: 1.5,
  workerColor: 0xef4444,
});

// スープ鍋は中央上下（z=+1.6 / -1.6）、薪割り＆肉焼きスタッフを両方雇うと解放枠が出現！
const pot1 = new CookingPotStation(scene, 1.6, 1.6, false);
const pot2 = new CookingPotStation(scene, 1.6, -1.6, false);
const counter = new SalesCounter(scene, 9.6, 0.0);
const trashCan = new TrashCanStation(scene, 1.6, 6.8);
const customers = new CustomerManager(scene, counter, worldUiLayer);

// エリア2：精肉・トラック出荷エリア（+$500で北側を開放）
const meatSupply = new MeatSupplyStation(scene, -9.2, -13.2);
const meatPacker = new MeatPackerStation(scene, -1.8, -13.2);
const truckDock = new TruckDockStation(scene, 6.8, -13.2, worldUiLayer);

// 1) 採取自動化ベルトコンベア（森→薪割り台、生肉→肉焼きグリル：真っ直ぐ水平）
const gatherWoodConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-10.2, 0, 4.8),
  endPos: new THREE.Vector3(-7.3, 0, 4.8),
  itemType: 'log',
  speed: 2.4,
  interval: 1.0,
  tryTakeSource: () => forestGather.position.clone().add(new THREE.Vector3(0, 0.9, 0)),
  canAcceptDest: () => woodProcessor.needsInput(),
  deliverDest: (pos, fl) => {
    woodProcessor.acceptInputFromConveyor(pos, fl);
  },
});

const gatherMeatConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-10.2, 0, -4.8),
  endPos: new THREE.Vector3(-7.3, 0, -4.8),
  itemType: 'meat',
  speed: 2.4,
  interval: 1.0,
  tryTakeSource: () => rawMeatGather.position.clone().add(new THREE.Vector3(0, 0.9, 0)),
  canAcceptDest: () => meatGrill.needsInput(),
  deliverDest: (pos, fl) => {
    meatGrill.acceptInputFromConveyor(pos, fl);
  },
});

// 2) 薪・焼き肉のレジ直通ベルトコンベア（鍋供給コンベアと交互にバランス分配！）
let woodRouteToggle = false;
let meatRouteToggle = false;

const woodToCounterConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-3.3, 0, 4.8),
  endPos: new THREE.Vector3(8.9, 0, 3.1),
  itemType: 'firewood',
  speed: 2.8,
  interval: 0.9,
  tryTakeSource: () => {
    // カウンターの薪が3個未満なら品切れ防止のため最優先でレジへ運ぶ！
    if (counter.getItemCountByType('firewood') < 3) {
      return woodProcessor.takeReadyOutputForConveyor();
    }
    if (woodToPotConveyor.unlocked) {
      const potLow = (pot1.unlocked && pot1.woodCount < 3) || (pot2.unlocked && pot2.woodCount < 3);
      if (potLow || woodRouteToggle) {
        woodRouteToggle = false;
        return null;
      }
      woodRouteToggle = true;
    }
    return woodProcessor.takeReadyOutputForConveyor();
  },
  canAcceptDest: () => counter.canAcceptItem(),
  deliverDest: (pos, fl) => {
    counter.acceptItemFromConveyor('firewood', pos, fl);
  },
});

const meatToCounterConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-3.3, 0, -4.8),
  endPos: new THREE.Vector3(8.9, 0, -3.1),
  itemType: 'grilledMeat',
  speed: 2.8,
  interval: 0.9,
  tryTakeSource: () => {
    // カウンターの焼き肉が3個未満なら品切れ防止のため最優先でレジへ運ぶ！
    if (counter.getItemCountByType('grilledMeat') < 3) {
      return meatGrill.takeReadyOutputForConveyor();
    }
    if (meatToPotConveyor.unlocked) {
      const potLow = (pot1.unlocked && pot1.meatCount < 3) || (pot2.unlocked && pot2.meatCount < 3);
      if (potLow || meatRouteToggle) {
        meatRouteToggle = false;
        return null;
      }
      meatRouteToggle = true;
    }
    return meatGrill.takeReadyOutputForConveyor();
  },
  canAcceptDest: () => counter.canAcceptItem(),
  deliverDest: (pos, fl) => {
    counter.acceptItemFromConveyor('grilledMeat', pos, fl);
  },
});

// 3) スープ販売運搬ベルトコンベア（鍋1・鍋2のOUT → 真っ直ぐ水平にカウンターへ！レジ中央を避ける）
const sellConveyor1 = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(3.6, 0, 1.6),
  endPos: new THREE.Vector3(8.9, 0, 1.6),
  itemType: 'soup',
  speed: 2.6,
  interval: 0.75,
  tryTakeSource: () => {
    const s1 = pot1.takeReadySoupForConveyor();
    if (s1) return { pos: s1, type: 'soup' };
    return null;
  },
  canAcceptDest: () => counter.canAcceptItem(),
  deliverDest: (pos, fl, _pt, type) => {
    counter.acceptItemFromConveyor(type, pos, fl);
  },
});

const sellConveyor2 = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(3.6, 0, -1.6),
  endPos: new THREE.Vector3(8.9, 0, -1.6),
  itemType: 'soup',
  speed: 2.6,
  interval: 0.75,
  tryTakeSource: () => {
    const s2 = pot2.takeReadySoupForConveyor();
    if (s2) return { pos: s2, type: 'soup' };
    return null;
  },
  canAcceptDest: () => counter.canAcceptItem(),
  deliverDest: (pos, fl, _pt, type) => {
    counter.acceptItemFromConveyor(type, pos, fl);
  },
});

// 4) 鍋への材料供給ベルトコンベア（カウンター品切れ時はレジ優先、それ以外は鍋へ供給）
const woodToPotConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-3.3, 0, 4.1),
  endPos: new THREE.Vector3(-0.3, 0, 1.6),
  itemType: 'firewood',
  speed: 2.6,
  interval: 0.75,
  tryTakeSource: () => {
    if (woodToCounterConveyor.unlocked && counter.getItemCountByType('firewood') < 3) return null;
    return woodProcessor.takeReadyOutputForConveyor();
  },
  canAcceptDest: () => pot1.needsWood() || pot2.needsWood(),
  deliverDest: (pos, fl, pt) => {
    if (pot1.needsWood() && (!pot2.needsWood() || pot1.woodCount <= pot2.woodCount)) {
      pot1.acceptWoodFromConveyor(pos, fl, pt);
    } else if (pot2.needsWood()) {
      pot2.acceptWoodFromConveyor(pos, fl, pt);
    }
  },
});

const meatToPotConveyor = new ConveyorBelt(scene, {
  startPos: new THREE.Vector3(-3.3, 0, -4.1),
  endPos: new THREE.Vector3(-0.3, 0, -1.6),
  itemType: 'grilledMeat',
  speed: 2.6,
  interval: 0.75,
  tryTakeSource: () => {
    if (meatToCounterConveyor.unlocked && counter.getItemCountByType('grilledMeat') < 3) return null;
    return meatGrill.takeReadyOutputForConveyor();
  },
  canAcceptDest: () => pot1.needsMeat() || pot2.needsMeat(),
  deliverDest: (pos, fl, pt) => {
    if (pot2.needsMeat() && (!pot1.needsMeat() || pot2.meatCount <= pot1.meatCount)) {
      pot2.acceptMeatFromConveyor(pos, fl, pt);
    } else if (pot1.needsMeat()) {
      pot1.acceptMeatFromConveyor(pos, fl, pt);
    }
  },
});

let shakeTime = 0;
function triggerUnlockCelebration(icon = '🍲✨') {
  sound.playUnlockFanfare();
  shakeTime = 0.28;
  showUnlockBanner(icon);
}

// --- 解放枠（コストの階段を大きく＆コンベアを1本ずつ個別解放！） ---
const gatherWoodPad = new UnlockPad(
  scene,
  -8.8,
  2.8,
  900,
  () => {
    gatherWoodConveyor.unlockWithBounce(particles);
    triggerUnlockCelebration('🌲⚙️✨');
  },
  '🌲⚙️',
  false
);

const gatherMeatPad = new UnlockPad(
  scene,
  -8.8,
  -2.8,
  1100,
  () => {
    gatherMeatConveyor.unlockWithBounce(particles);
    triggerUnlockCelebration('🍖⚙️✨');
  },
  '🍖⚙️',
  false
);

const directWoodPad = new UnlockPad(
  scene,
  -2.0,
  4.8,
  1400,
  () => {
    woodToCounterConveyor.unlockWithBounce(particles);
    triggerUnlockCelebration('🪵🛒✨');
  },
  '🪵🛒',
  false
);

const directMeatPad = new UnlockPad(
  scene,
  -2.0,
  -4.8,
  1600,
  () => {
    meatToCounterConveyor.unlockWithBounce(particles);
    triggerUnlockCelebration('🥩🛒✨');
  },
  '🥩🛒',
  false
);

const woodToPotPad = new UnlockPad(
  scene,
  -2.0,
  2.0,
  2400,
  () => {
    woodToPotConveyor.unlockWithBounce(particles);
    pot1.setAutoStatus({ inAuto: true });
    if (pot2.unlocked) pot2.setAutoStatus({ inAuto: true });
    potSpeedUpgradePad.setVisible(true);
    triggerUnlockCelebration('🪵🍲✨');
  },
  '🪵🍲',
  false
);

const meatToPotPad = new UnlockPad(
  scene,
  -2.0,
  -2.0,
  2600,
  () => {
    meatToPotConveyor.unlockWithBounce(particles);
    pot1.setAutoStatus({ inAuto: true });
    if (pot2.unlocked) pot2.setAutoStatus({ inAuto: true });
    potSpeedUpgradePad.setVisible(true);
    triggerUnlockCelebration('🥩🍲✨');
  },
  '🥩🍲',
  false
);

const sellSoup1Pad = new UnlockPad(
  scene,
  5.6,
  1.6,
  3000,
  () => {
    sellConveyor1.unlockWithBounce(particles);
    pot1.setAutoStatus({ outAuto: true });
    potSpeedUpgradePad.setVisible(true);
    triggerUnlockCelebration('🍲🛒✨');
  },
  '🍲🛒',
  false
);

const sellSoup2Pad = new UnlockPad(
  scene,
  5.6,
  -1.6,
  3800,
  () => {
    sellConveyor2.unlockWithBounce(particles);
    pot2.setAutoStatus({ outAuto: true });
    triggerUnlockCelebration('🍲🛒✨');
  },
  '🍲🛒',
  false
);

const pot2WorkerPad = new UnlockPad(
  scene,
  1.6,
  -4.0,
  2200,
  () => {
    pot2.hireWorker(particles);
    sellSoup2Pad.setVisible(true);
    triggerUnlockCelebration('👷🍲✨');
  },
  '👷🍲',
  false
);

const pot1WorkerPad = new UnlockPad(
  scene,
  1.6,
  4.0,
  750,
  () => {
    pot1.hireWorker(particles);
    // 鍋1にスタッフを雇ったあとに鍋用コンベア（1本ずつ）と鍋2が出現！
    pot2UnlockPad.setVisible(true);
    woodToPotPad.setVisible(true);
    meatToPotPad.setVisible(true);
    sellSoup1Pad.setVisible(true);
    triggerUnlockCelebration('👷🍲✨');
  },
  '👷🍲',
  false
);

const pot2UnlockPad = new UnlockPad(
  scene,
  1.6,
  -1.6,
  1800,
  () => {
    pot2.unlockWithBounce(particles);
    pot2WorkerPad.setVisible(true);
    if (woodToPotPad.unlocked || meatToPotPad.unlocked) pot2.setAutoStatus({ inAuto: true });
    triggerUnlockCelebration('🍲🍲✨');
  },
  '🍲',
  false
);

const pot1UnlockPad = new UnlockPad(
  scene,
  1.6,
  1.6,
  500,
  () => {
    pot1.unlockWithBounce(particles);
    customers.enableSoupOrders();
    pot1WorkerPad.setVisible(true);
    triggerUnlockCelebration('🍲✨');
  },
  '🍲',
  false
);

function checkBothWorkersHired() {
  if (woodProcessor.hasWorker && meatGrill.hasWorker) {
    pot1UnlockPad.setVisible(true);
    gatherWoodPad.setVisible(true);
    gatherMeatPad.setVisible(true);
    directWoodPad.setVisible(true);
    directMeatPad.setVisible(true);
  }
}

const woodWorkerPad = new UnlockPad(
  scene,
  -5.4,
  2.2,
  120,
  () => {
    woodProcessor.hireWorker(particles);
    triggerUnlockCelebration('👷🪵✨');
    checkBothWorkersHired();
  },
  '👷🪵',
  true
);

const meatWorkerPad = new UnlockPad(
  scene,
  -5.4,
  -7.2,
  180,
  () => {
    meatGrill.hireWorker(particles);
    triggerUnlockCelebration('👷🔥✨');
    checkBothWorkersHired();
  },
  '👷🔥',
  true
);

const cashierWorkerPad = new UnlockPad(
  scene,
  7.6,
  -5.6,
  300,
  () => {
    counter.hireCashier(particles);
    triggerUnlockCelebration('🧑‍💼💵✨');
  },
  '🧑‍💼💵',
  true
);

const meatAreaPad = new UnlockPad(
  scene,
  1.6,
  -7.2,
  6000,
  () => {
    world.unlockNorthArea();
    meatSupply.unlock(particles);
    meatPacker.unlock(particles);
    truckDock.unlock(particles);
    triggerUnlockCelebration('🥩🚚✨');
  },
  '🥩🚚',
  true
);

// --- 速度アップグレード枠（木材・肉・鍋・来店速度） ---
const woodSpeedUpgradePad = new UpgradePad(scene, {
  x: -8.6,
  z: 7.0,
  icon: '⚡🪵',
  baseCost: 150,
  costScale: 1.85,
  maxLevel: 5,
  onUpgrade: (lv) => {
    const mult = 1 + (lv - 1) * 0.45;
    woodProcessor.duration = Math.max(0.32, 1.35 / mult);
    gatherWoodConveyor.speed = 2.4 * mult;
    gatherWoodConveyor.interval = Math.max(0.3, 1.0 / mult);
    woodToCounterConveyor.speed = 2.8 * mult;
    woodToCounterConveyor.interval = Math.max(0.35, 0.9 / mult);
    woodToPotConveyor.speed = 2.6 * mult;
    woodToPotConveyor.interval = Math.max(0.3, 0.75 / mult);
    particles.spawnBurst(woodProcessor.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x38bdf8, 22, 6);
    triggerUnlockCelebration(`⚡🪵 Lv.${lv}`);
  },
});

const meatSpeedUpgradePad = new UpgradePad(scene, {
  x: -8.6,
  z: -7.2,
  icon: '⚡🥩',
  baseCost: 150,
  costScale: 1.85,
  maxLevel: 5,
  onUpgrade: (lv) => {
    const mult = 1 + (lv - 1) * 0.45;
    meatGrill.duration = Math.max(0.35, 1.5 / mult);
    gatherMeatConveyor.speed = 2.4 * mult;
    gatherMeatConveyor.interval = Math.max(0.3, 1.0 / mult);
    meatToCounterConveyor.speed = 2.8 * mult;
    meatToCounterConveyor.interval = Math.max(0.35, 0.9 / mult);
    meatToPotConveyor.speed = 2.6 * mult;
    meatToPotConveyor.interval = Math.max(0.3, 0.75 / mult);
    particles.spawnBurst(meatGrill.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xf87171, 22, 6);
    triggerUnlockCelebration(`⚡🥩 Lv.${lv}`);
  },
});

const potSpeedUpgradePad = new UpgradePad(scene, {
  x: 4.5,
  z: 5.6,
  icon: '⚡🍲',
  baseCost: 400,
  costScale: 1.9,
  maxLevel: 5,
  initiallyVisible: false,
  onUpgrade: (lv) => {
    const mult = 1 + (lv - 1) * 0.5;
    pot1.cookDuration = Math.max(0.55, 2.6 / mult);
    pot2.cookDuration = Math.max(0.55, 2.6 / mult);
    sellConveyor1.speed = 2.6 * mult;
    sellConveyor1.interval = Math.max(0.3, 0.75 / mult);
    sellConveyor2.speed = 2.6 * mult;
    sellConveyor2.interval = Math.max(0.3, 0.75 / mult);
    particles.spawnBurst(pot1.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xfacc15, 24, 6);
    triggerUnlockCelebration(`⚡🍲 Lv.${lv}`);
  },
});

const customerSpeedUpgradePad = new UpgradePad(scene, {
  x: 4.5,
  z: -5.6,
  icon: '📣👥',
  baseCost: 200,
  costScale: 1.85,
  maxLevel: 5,
  initiallyVisible: true,
  onUpgrade: (lv) => {
    customers.upgradeArrivalSpeed(lv);
    particles.spawnBurst(counter.position.clone().add(new THREE.Vector3(1.5, 1.2, 0)), 0x38bdf8, 22, 6);
    triggerUnlockCelebration(`📣👥 Lv.${lv}`);
  },
});

// --- ローグライク3択スキル定義 ---
let isPausedForSkill = false;
let pendingLevelUps = 0;

const ROGUELIKE_SKILLS = [
  {
    id: 'moveSpeed',
    icon: '👟',
    name: '移動速度',
    val: '+15%',
    apply: () => {
      player.speed = Math.min(16, player.speed * 1.15);
    },
  },
  {
    id: 'capacity',
    icon: '🎒',
    name: '持てる量',
    val: '+4',
    apply: () => {
      player.setMaxItems(player.maxItems + 4);
    },
  },
  {
    id: 'gatherSpeed',
    icon: '🌲',
    name: '収穫速度',
    val: '+25%',
    apply: () => {
      forestGather.gatherInterval = Math.max(0.06, forestGather.gatherInterval * 0.8);
      rawMeatGather.gatherInterval = Math.max(0.06, rawMeatGather.gatherInterval * 0.8);
    },
  },
  {
    id: 'craftSpeed',
    icon: '🔥',
    name: '作業速度',
    val: '+25%',
    apply: () => {
      woodProcessor.duration = Math.max(0.22, woodProcessor.duration * 0.8);
      meatGrill.duration = Math.max(0.22, meatGrill.duration * 0.8);
      meatPacker.duration = Math.max(0.22, meatPacker.duration * 0.8);
    },
  },
  {
    id: 'cookSpeed',
    icon: '🍲',
    name: '調理速度',
    val: '+25%',
    apply: () => {
      pot1.cookDuration = Math.max(0.45, pot1.cookDuration * 0.8);
      pot2.cookDuration = Math.max(0.45, pot2.cookDuration * 0.8);
    },
  },
  {
    id: 'priceUp',
    icon: '💵',
    name: '売値アップ',
    val: '+20%',
    apply: () => {
      customers.priceMultiplier = +(customers.priceMultiplier * 1.2).toFixed(2);
      truckDock.payout = Math.round(truckDock.payout * 1.2);
    },
  },
];

function openLevelUpChoices() {
  isPausedForSkill = true;
  levelupTitleEl.textContent = `⭐ Lv.${gameState.level} UP!`;
  skillCardsEl.innerHTML = '';

  // 6種類からランダムに3枚を抽選
  const shuffled = [...ROGUELIKE_SKILLS].sort(() => Math.random() - 0.5).slice(0, 3);
  for (const sk of shuffled) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'skill-card';
    card.innerHTML = `
      <div class="skill-icon">${sk.icon}</div>
      <div class="skill-name">${sk.name}</div>
      <div class="skill-val">${sk.val}</div>
    `;
    card.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sk.apply();
      sound.playUnlockFanfare();
      particles.spawnBurst(player.getPosition().clone().add(new THREE.Vector3(0, 1.5, 0)), 0xfde047, 24, 6);
      particles.spawnRing(player.getPosition(), 0x38bdf8);
      showUnlockBanner(`${sk.icon} ${sk.val}`);

      pendingLevelUps = Math.max(0, pendingLevelUps - 1);
      if (pendingLevelUps > 0) {
        openLevelUpChoices();
      } else {
        levelupModalEl.classList.add('hidden');
        isPausedForSkill = false;
      }
    });
    skillCardsEl.appendChild(card);
  }
  levelupModalEl.classList.remove('hidden');
}

// 所持金・レベル・積載量とフローティング表示の管理
let moneyPopTimeout = null;
let levelPopTimeout = null;
const gameState = {
  money: 0,
  level: 1,
  xp: 0,
  xpToNext: 220,
  addMoney(amount, worldPos) {
    this.money += amount;
    updateMoneyUI(true);
    player.syncCashVisual(this.money);
    this.addXp(amount);
    if (worldPos) {
      spawnFloatingMoney(`+$${amount}`, worldPos);
    }
  },
  spendMoney(amount) {
    this.money = Math.max(0, this.money - amount);
    updateMoneyUI(false);
    player.syncCashVisual(this.money);
  },
  addXp(amount) {
    this.xp += amount;
    let gainedLevels = 0;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(this.xpToNext * 1.55);
      // 基本ボーナスとして持てる量も+2ずつアップ！
      player.setMaxItems(player.maxItems + 2);
      gainedLevels++;
    }
    updateLevelUI(gainedLevels > 0);
    if (gainedLevels > 0) {
      sound.playLevelUp();
      pendingLevelUps += gainedLevels;
      if (!isPausedForSkill) {
        openLevelUpChoices();
      }
    }
  },
};

function updateLevelUI(pop) {
  levelTextEl.textContent = `Lv.${gameState.level}`;
  const pct = Math.min(100, (gameState.xp / gameState.xpToNext) * 100);
  xpBarFillEl.style.width = `${pct}%`;
  if (pop) {
    levelPillEl.classList.add('pop');
    clearTimeout(levelPopTimeout);
    levelPopTimeout = setTimeout(() => levelPillEl.classList.remove('pop'), 360);
  }
}

function updateMoneyUI(pop) {
  moneyTextEl.textContent = `$${gameState.money}`;
  if (pop) {
    moneyPillEl.classList.add('pop');
    clearTimeout(moneyPopTimeout);
    moneyPopTimeout = setTimeout(() => moneyPillEl.classList.remove('pop'), 130);
  }
}

function showUnlockBanner(iconText = '🍲✨') {
  const iconEl = unlockBannerEl.querySelector('.banner-icon');
  if (iconEl) iconEl.textContent = iconText;
  unlockBannerEl.classList.remove('hidden');
  requestAnimationFrame(() => unlockBannerEl.classList.add('show'));
  setTimeout(() => {
    unlockBannerEl.classList.remove('show');
    setTimeout(() => unlockBannerEl.classList.add('hidden'), 350);
  }, 2200);
}

function spawnFloatingMoney(text, worldPos) {
  const proj = worldPos.clone();
  proj.y += 2.1;
  proj.project(camera);
  const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;

  const el = document.createElement('div');
  el.className = 'float-pop';
  el.textContent = text;
  el.style.left = `${sx + (Math.random() - 0.5) * 26}px`;
  el.style.top = `${sy}px`;
  worldUiLayer.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

// 画面サイズに応じたカメラ設定（広げたステージを見渡しやすく）
let cameraOffset = new THREE.Vector3(0, 16.5, 13.0);
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;

  const isPortrait = h > w;
  camera.fov = isPortrait ? 50 : 42;
  cameraOffset.set(0, isPortrait ? 19.0 : 16.2, isPortrait ? 14.0 : 12.6);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
onResize();

// プレイヤー足元の自動ガイド矢印（文字なしで直感的に次の行動を示す）
function updateGuideTarget() {
  const activePads = [
    woodWorkerPad,
    meatWorkerPad,
    cashierWorkerPad,
    pot1UnlockPad,
    pot1WorkerPad,
    gatherWoodPad,
    gatherMeatPad,
    directWoodPad,
    directMeatPad,
    woodToPotPad,
    meatToPotPad,
    sellSoup1Pad,
    pot2UnlockPad,
    pot2WorkerPad,
    sellSoup2Pad,
    meatAreaPad,
  ];
  for (const pad of activePads) {
    if (pad.visible && !pad.unlocked && gameState.money >= pad.remaining) {
      player.setGuideTarget(pad.position);
      return;
    }
  }
  if (truckDock.unlocked && truckDock.hasCash()) {
    player.setGuideTarget(truckDock.cashAreaPos);
    return;
  }
  if (counter.hasCash()) {
    player.setGuideTarget(counter.cashAreaPos);
    return;
  }
  if (!counter.hasCashier && customers.hasWaitingCustomer() && counter.counterItems.length > 0) {
    player.setGuideTarget(counter.servePadPos);
    return;
  }
  if (player.getItemCount('meatBox') > 0 && truckDock.unlocked) {
    player.setGuideTarget(truckDock.loadPadPos);
    return;
  }
  if (player.getItemCount('soup') > 0) {
    player.setGuideTarget(counter.servePadPos);
    return;
  }
  if (player.getItemCount('firewood') > 0 || player.getItemCount('grilledMeat') > 0) {
    if (pot1.unlocked && ((player.getItemCount('firewood') > 0 && pot1.woodCount < 2) || (player.getItemCount('grilledMeat') > 0 && pot1.meatCount < 2))) {
      player.setGuideTarget(pot1.inPadPos);
    } else {
      player.setGuideTarget(counter.servePadPos);
    }
    return;
  }
  if (!pot1.hasWorker && pot1.hasCookableIngredients()) {
    player.setGuideTarget(pot1.workPadPos);
    return;
  }
  if (!pot2.hasWorker && pot2.hasCookableIngredients()) {
    player.setGuideTarget(pot2.workPadPos);
    return;
  }
  if (pot1.hasReadySoup()) {
    player.setGuideTarget(pot1.outPadPos);
    return;
  }
  if (!woodProcessor.hasWorker && woodProcessor.hasPendingInput()) {
    player.setGuideTarget(woodProcessor.workPadPos);
    return;
  }
  if (!meatGrill.hasWorker && meatGrill.hasPendingInput()) {
    player.setGuideTarget(meatGrill.workPadPos);
    return;
  }
  if (woodProcessor.hasReadyOutput()) {
    player.setGuideTarget(woodProcessor.outPadPos);
    return;
  }
  if (meatGrill.hasReadyOutput()) {
    player.setGuideTarget(meatGrill.outPadPos);
    return;
  }
  if (player.getItemCount('log') > 0) {
    player.setGuideTarget(woodProcessor.inPadPos);
    return;
  }
  if (player.getItemCount('meat') > 0) {
    player.setGuideTarget(meatGrill.inPadPos);
    return;
  }
  if (!gatherWoodConveyor.unlocked) {
    player.setGuideTarget(forestGather.padPos);
  } else {
    player.setGuideTarget(null);
  }
}

// メインループ
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();

// 初期カメラ位置を主人公に合わせる
camTarget.copy(player.getPosition()).add(cameraOffset);
camera.position.copy(camTarget);
camLook.copy(player.getPosition());
camera.lookAt(camLook);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // ローグライク3択選択中はゲームを一時停止（描画のみ維持）
  if (isPausedForSkill) {
    renderer.render(scene, camera);
    return;
  }

  const moveVec = joystick.getMoveVector();
  const obstacles = [
    forestGather.getObstacle(),
    rawMeatGather.getObstacle(),
    woodProcessor.getObstacle(),
    meatGrill.getObstacle(),
    pot1.getObstacle(),
    pot2.getObstacle(),
    counter.getObstacle(),
    trashCan.getObstacle(),
    meatSupply.getObstacle(),
    meatPacker.getObstacle(),
    truckDock.getObstacle(),
  ].filter(Boolean);

  player.update(dt, moveVec, world.bounds, obstacles);
  bagTextEl.textContent = `${player.getItemCount()}/${player.maxItems}`;
  world.update(dt);

  forestGather.update(dt, player, flyingItems, particles, sound);
  rawMeatGather.update(dt, player, flyingItems, particles, sound);
  woodProcessor.update(dt, player, flyingItems, particles, sound);
  meatGrill.update(dt, player, flyingItems, particles, sound);
  pot1.update(dt, player, flyingItems, particles, sound);
  pot2.update(dt, player, flyingItems, particles, sound);
  trashCan.update(dt, player, flyingItems, particles, sound);

  woodWorkerPad.update(dt, player, gameState, flyingItems, sound);
  meatWorkerPad.update(dt, player, gameState, flyingItems, sound);
  cashierWorkerPad.update(dt, player, gameState, flyingItems, sound);
  pot1UnlockPad.update(dt, player, gameState, flyingItems, sound);
  pot1WorkerPad.update(dt, player, gameState, flyingItems, sound);
  pot2UnlockPad.update(dt, player, gameState, flyingItems, sound);
  pot2WorkerPad.update(dt, player, gameState, flyingItems, sound);
  gatherWoodPad.update(dt, player, gameState, flyingItems, sound);
  gatherMeatPad.update(dt, player, gameState, flyingItems, sound);
  directWoodPad.update(dt, player, gameState, flyingItems, sound);
  directMeatPad.update(dt, player, gameState, flyingItems, sound);
  woodToPotPad.update(dt, player, gameState, flyingItems, sound);
  meatToPotPad.update(dt, player, gameState, flyingItems, sound);
  sellSoup1Pad.update(dt, player, gameState, flyingItems, sound);
  sellSoup2Pad.update(dt, player, gameState, flyingItems, sound);
  meatAreaPad.update(dt, player, gameState, flyingItems, sound);
  woodSpeedUpgradePad.update(dt, player, gameState, flyingItems, sound);
  meatSpeedUpgradePad.update(dt, player, gameState, flyingItems, sound);
  potSpeedUpgradePad.update(dt, player, gameState, flyingItems, sound);
  customerSpeedUpgradePad.update(dt, player, gameState, flyingItems, sound);

  gatherWoodConveyor.update(dt, flyingItems, particles);
  gatherMeatConveyor.update(dt, flyingItems, particles);
  // 鍋供給コンベアを先に更新し、残りをレジ直通へバランスよく流す
  woodToPotConveyor.update(dt, flyingItems, particles);
  meatToPotConveyor.update(dt, flyingItems, particles);
  woodToCounterConveyor.update(dt, flyingItems, particles);
  meatToCounterConveyor.update(dt, flyingItems, particles);
  sellConveyor1.update(dt, flyingItems, particles);
  sellConveyor2.update(dt, flyingItems, particles);

  counter.update(dt, player, gameState, flyingItems, particles, sound);
  customers.update(dt, player, flyingItems, particles, camera, window.innerWidth, window.innerHeight);

  // エリア2（精肉・トラック出荷エリア）
  meatSupply.update(dt, player, flyingItems, sound);
  meatPacker.update(dt, player, flyingItems, particles, sound);
  truckDock.update(dt, player, gameState, flyingItems, particles, sound, camera, window.innerWidth, window.innerHeight);

  flyingItems.update(dt);
  particles.update(dt);
  updateGuideTarget();

  // カメラの滑らかな追従＋解放時の軽い画面シェイク
  const p = player.getPosition();
  camTarget.set(p.x * 0.72, 0, p.z * 0.72).add(cameraOffset);
  camera.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
  if (shakeTime > 0) {
    shakeTime = Math.max(0, shakeTime - dt);
    const amp = (shakeTime / 0.28) * 0.28;
    camera.position.x += (Math.random() - 0.5) * amp;
    camera.position.y += (Math.random() - 0.5) * amp;
  }
  camLook.lerp(new THREE.Vector3(p.x * 0.72, 0.5, p.z * 0.72 - 0.6), 1 - Math.exp(-7 * dt));
  camera.lookAt(camLook);

  renderer.render(scene, camera);
}

animate();
