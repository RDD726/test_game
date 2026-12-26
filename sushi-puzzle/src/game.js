/**
 * 回転寿司パズル - フルスペック版（2Dドット絵エディション）
 * - 2Dドット絵（ピクセルアート）による寿司・板前・お客さん・木目カウンター＆回転レーン
 * - 放物線ジャンプアニメーション＆着地バウンド＆パーティクル演出
 * - お客さんの入退店アニメーション＆8bitレトロ効果音
 * - 全5ステージ制（進行状況の自動保存）＋お助けアイテム3種（お片付け・シャッフル・即配膳）
 */
(function (global) {
  const SushiGame = global.SushiGame;
  const {
    STAGES,
    Sound,
    drawSushi,
    drawChef,
    drawCustomer,
    drawEffectSprite,
  } = SushiGame;

  // ====== 定数 ======
  const CONFIG = {
    LANE_CAPACITY: 40,
    STOCK_COLS: 6,
    STOCK_VISIBLE_ROWS: 7,
    SPAWN_INTERVAL: 0.07,
    FLY_DURATION: 0.3, // 放物線ジャンプの時間（秒）
    DELIVER_DURATION: 0.24, // お客さんへ届く時間（秒）
    CUSTOMER_LEAVE_TIME: 0.45,
    CUSTOMER_ENTER_TIME: 0.3,
    STORAGE_KEY: "pixel_sushi_puzzle_cleared_v1",
  };

  // ====== DOM要素 ======
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const elGoalCurrent = document.getElementById("goal-current");
  const elGoalTarget = document.getElementById("goal-target");
  const elStageLabel = document.getElementById("stage-label");
  const elStageSelectBtn = document.getElementById("btn-stage-select");
  const elSoundBtn = document.getElementById("btn-sound");
  const elRestartBtn = document.getElementById("btn-restart");

  const elModalOverlay = document.getElementById("modal-overlay");
  const elModalEmoji = document.getElementById("modal-emoji");
  const elModalTitle = document.getElementById("modal-title");
  const elModalMessage = document.getElementById("modal-message");
  const elModalPrimary = document.getElementById("btn-modal-primary");
  const elModalSecondary = document.getElementById("btn-modal-secondary");

  const elStageModal = document.getElementById("stage-modal");
  const elStageList = document.getElementById("stage-list");
  const elStageCloseBtn = document.getElementById("btn-stage-close");

  const elItemClear = document.getElementById("item-clear");
  const elItemShuffle = document.getElementById("item-shuffle");
  const elItemMagnet = document.getElementById("item-magnet");
  const elCountClear = document.getElementById("count-clear");
  const elCountShuffle = document.getElementById("count-shuffle");
  const elCountMagnet = document.getElementById("count-magnet");

  // ====== セーブデータ ======
  let clearedStages = loadClearedStages();
  let currentStageIndex = 0;

  function loadClearedStages() {
    try {
      const raw = global.localStorage.getItem(CONFIG.STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveClearedStage(stageId) {
    if (!clearedStages.includes(stageId)) {
      clearedStages.push(stageId);
      try {
        global.localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(clearedStages));
      } catch (e) {
        // ストレージ無効時は無視
      }
    }
  }

  // ====== レイアウト ======
  let layout = {
    width: 400,
    height: 700,
    topAreaH: 310,
    gaugeY: 316,
    gaugeH: 32,
    stockY: 358,
    stockH: 320,
    lane: { cx: 200, cy: 155, w: 290, h: 120, r: 60, straightLen: 170, trackWidth: 40, perimeter: 700 },
    stockCols: [],
    rowStep: 42,
    sushiRadius: 19,
    laneSushiRadius: 15,
  };

  // ====== ゲーム状態 ======
  let state = null;
  let lastTimestamp = 0;

  function createStageState(stageIndex) {
    const stage = STAGES[stageIndex] || STAGES[0];
    const slots = new Array(CONFIG.LANE_CAPACITY).fill(null);

    // 6列ストック生成（2〜3個まとまりやすくして爽快なパズルに）
    const columns = [];
    for (let c = 0; c < CONFIG.STOCK_COLS; c++) {
      const col = [];
      while (col.length < stage.stockDepth) {
        const typeId = randomPick(stage.sushiIds);
        const r = Math.random();
        const runLen = Math.min(stage.stockDepth - col.length, r < 0.45 ? 2 : r < 0.65 ? 3 : 1);
        for (let k = 0; k < runLen; k++) {
          col.push(typeId);
        }
      }
      columns.push(col);
    }

    const seatDefs = [
      { id: 0, row: "top", side: "left" },
      { id: 1, row: "top", side: "right" },
      { id: 2, row: "bottom", side: "right" },
      { id: 3, row: "bottom", side: "left" },
    ];

    const newState = {
      stage: stage,
      status: "playing", // "playing" | "cleared" | "gameover"
      servedCustomers: 0,
      laneOffset: 0,
      slots: slots, // null | { typeId, state: 'reserved'|'onLane', bounce }
      columns: columns,
      customers: [],
      spawnQueue: [], // 連続供給キュー
      spawnTimer: 0,
      flyingSushi: [], // 放物線ジャンプ中（ストック→レーン）
      deliveringSushi: [], // 配膳アニメ中（レーン→お客さん）
      particles: [], // ドット星・ハート・煙・リング
      floatingTexts: [],
      colFlash: new Array(CONFIG.STOCK_COLS).fill(0),
      chefActionTimer: 0,
      gameoverGraceTimer: 0,
      themeCounter: 0,
      items: {
        clearTrash: stage.items.clearTrash,
        shuffle: stage.items.shuffle,
        magnet: stage.items.magnet,
      },
      stageBannerTimer: 2.2, // ステージ開始時の案内表示
    };

    seatDefs.forEach((def) => {
      newState.customers.push(createCustomer(newState, def));
    });

    return newState;
  }

  function createCustomer(gameState, seatDef) {
    const stage = gameState.stage;
    const available = getAvailableSushiTypes(gameState);
    const activeWants = gameState.customers
      .filter((c) => c && c.phase !== "leaving" && c.id !== seatDef.id)
      .map((c) => c.wantType);

    let candidates = available.filter((t) => !activeWants.includes(t));
    if (candidates.length === 0) {
      candidates = available.length > 0 ? available : stage.sushiIds;
    }

    const wantType = randomPick(candidates);
    const totalAvail = countSushiOfType(gameState, wantType);
    const maxOrder = Math.max(1, Math.min(stage.orderMax, totalAvail));
    const minOrder = Math.min(stage.orderMin, maxOrder);
    const count = minOrder + Math.floor(Math.random() * (maxOrder - minOrder + 1));

    const themeIndex = gameState.themeCounter++;

    return {
      id: seatDef.id,
      row: seatDef.row,
      side: seatDef.side,
      wantType: wantType,
      remaining: count,
      maxOrder: count,
      phase: "entering", // "entering" | "seated" | "leaving"
      phaseTimer: CONFIG.CUSTOMER_ENTER_TIME,
      eatBounce: 0,
      happyFlash: 0,
      themeIndex: themeIndex,
    };
  }

  function getAvailableSushiTypes(gameState) {
    const counts = {};
    gameState.columns.forEach((col) => {
      col.forEach((id) => (counts[id] = (counts[id] || 0) + 1));
    });
    gameState.slots.forEach((slot) => {
      if (slot) counts[slot.typeId] = (counts[slot.typeId] || 0) + 1;
    });
    return Object.keys(counts).filter((k) => counts[k] > 0);
  }

  function countSushiOfType(gameState, typeId) {
    let total = 0;
    gameState.columns.forEach((col) => {
      col.forEach((id) => {
        if (id === typeId) total++;
      });
    });
    gameState.slots.forEach((slot) => {
      if (slot && slot.typeId === typeId) total++;
    });
    return total;
  }

  function getLaneUsedCount(gameState) {
    let count = 0;
    for (let i = 0; i < gameState.slots.length; i++) {
      if (gameState.slots[i]) count++;
    }
    return count;
  }

  // ====== レスポンシブレイアウト計算 ======
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const w = rect.width;
    const h = rect.height;

    const topAreaH = Math.floor(h * 0.45);
    const gaugeH = 30;
    const gaugeY = topAreaH + 6;
    const stockY = gaugeY + gaugeH + 10;
    const stockH = h - stockY - 10;

    const laneW = Math.min(w - 56, 330);
    const laneH = Math.min(topAreaH * 0.44, 128);
    const laneR = laneH / 2;
    const straightLen = Math.max(20, laneW - laneR * 2);
    const perimeter = straightLen * 2 + 2 * Math.PI * laneR;

    const lane = {
      cx: w / 2,
      cy: topAreaH * 0.51,
      w: laneW,
      h: laneH,
      r: laneR,
      straightLen,
      trackWidth: Math.max(34, Math.min(44, laneH * 0.35)),
      perimeter,
    };

    const sidePad = 12;
    const colGap = 6;
    const usableW = w - sidePad * 2 - colGap * (CONFIG.STOCK_COLS - 1);
    const colW = usableW / CONFIG.STOCK_COLS;
    const stockCols = [];
    for (let c = 0; c < CONFIG.STOCK_COLS; c++) {
      const x = sidePad + c * (colW + colGap);
      stockCols.push({
        index: c,
        x,
        y: stockY,
        w: colW,
        h: stockH,
        cx: x + colW / 2,
      });
    }

    const rowStep = (stockH - 16) / CONFIG.STOCK_VISIBLE_ROWS;
    const sushiRadius = Math.min(colW * 0.41, rowStep * 0.43, 22);
    const laneSushiRadius = Math.max(12, Math.min(16, lane.trackWidth * 0.39));

    layout = {
      width: w,
      height: h,
      topAreaH,
      gaugeY,
      gaugeH,
      stockY,
      stockH,
      lane,
      stockCols,
      rowStep,
      sushiRadius,
      laneSushiRadius,
    };
  }

  function getPointOnLane(t) {
    const { cx, cy, r, straightLen, perimeter } = layout.lane;
    const normT = ((t % 1) + 1) % 1;
    let d = normT * perimeter;
    const halfStraight = straightLen / 2;
    const arcLen = Math.PI * r;

    if (d <= straightLen) {
      return { x: cx - halfStraight + d, y: cy - r };
    }
    d -= straightLen;

    if (d <= arcLen) {
      const angle = -Math.PI / 2 + (d / arcLen) * Math.PI;
      return { x: cx + halfStraight + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    }
    d -= arcLen;

    if (d <= straightLen) {
      return { x: cx + halfStraight - d, y: cy + r };
    }
    d -= straightLen;

    const angle = Math.PI / 2 + (d / arcLen) * Math.PI;
    return { x: cx - halfStraight + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  }

  function getSlotPosition(slotIdx) {
    const t = (state.laneOffset + slotIdx / CONFIG.LANE_CAPACITY) % 1;
    return getPointOnLane(t);
  }

  function getCustomerPickupT(cust) {
    const { straightLen, r, perimeter } = layout.lane;
    const arcLen = Math.PI * r;
    if (cust.row === "top") {
      const d = cust.side === "left" ? straightLen * 0.25 : straightLen * 0.75;
      return d / perimeter;
    }
    const d = straightLen + arcLen + (cust.side === "right" ? straightLen * 0.25 : straightLen * 0.75);
    return d / perimeter;
  }

  function getLaneEntryT() {
    const { straightLen, r, perimeter } = layout.lane;
    const arcLen = Math.PI * r;
    return (straightLen + arcLen + straightLen * 0.5) / perimeter;
  }

  function getCustomerPosition(cust) {
    const { cx, cy, h, trackWidth, straightLen } = layout.lane;
    const xOffset = Math.max(54, straightLen * 0.25);
    const x = cust.side === "left" ? cx - xOffset : cx + xOffset;
    const yDist = Math.min(h / 2 + trackWidth / 2 + 30, layout.topAreaH * 0.42);
    const y = cust.row === "top" ? cy - yDist : cy + yDist;
    return { x, y };
  }

  function findNearestEmptySlot(targetT) {
    const N = CONFIG.LANE_CAPACITY;
    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < N; i++) {
      if (state.slots[i] !== null) continue;
      const slotT = (state.laneOffset + i / N) % 1;
      let diff = Math.abs(slotT - targetT);
      if (diff > 0.5) diff = 1 - diff;
      if (diff < bestDist) {
        bestDist = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // ====== プレイヤー操作 ======
  function handleTap(clientX, clientY) {
    if (!state || state.status !== "playing") return;

    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (y < layout.stockY - 8) return;

    for (let c = 0; c < layout.stockCols.length; c++) {
      const colRect = layout.stockCols[c];
      if (x >= colRect.x - 4 && x <= colRect.x + colRect.w + 4) {
        onColumnTap(c);
        return;
      }
    }
  }

  function onColumnTap(colIndex) {
    const col = state.columns[colIndex];
    if (!col || col.length === 0) return;

    const used = getLaneUsedCount(state) + state.spawnQueue.length;
    const freeSpace = CONFIG.LANE_CAPACITY - used;

    if (freeSpace <= 0) {
      Sound.error();
      addFloatingText("満タン！", layout.width / 2, layout.gaugeY - 6, "#e63946");
      return;
    }

    const topType = col[0];
    let runCount = 0;
    while (runCount < col.length && col[runCount] === topType) {
      runCount++;
    }

    const sendCount = Math.min(runCount, freeSpace);
    col.splice(0, sendCount);

    for (let i = 0; i < sendCount; i++) {
      state.spawnQueue.push({
        typeId: topType,
        fromCol: colIndex,
        comboIndex: i,
      });
    }

    state.colFlash[colIndex] = 1.0;
    refillStockIfNeeded();
  }

  function refillStockIfNeeded() {
    let totalStock = 0;
    state.columns.forEach((col) => (totalStock += col.length));
    if (totalStock >= 26) return;

    for (let c = 0; c < CONFIG.STOCK_COLS; c++) {
      if (state.columns[c].length < 5) {
        const typeId = randomPick(state.stage.sushiIds);
        state.columns[c].push(typeId, typeId);
      }
    }
  }

  // ====== お助けアイテム ======
  function useItemClearTrash() {
    if (!state || state.status !== "playing" || state.items.clearTrash <= 0) return;

    const wantedSet = new Set(
      state.customers.filter((c) => c.phase !== "leaving").map((c) => c.wantType)
    );

    let removed = 0;
    for (let i = 0; i < state.slots.length; i++) {
      const slot = state.slots[i];
      if (slot && slot.state === "onLane" && !wantedSet.has(slot.typeId)) {
        const pos = getSlotPosition(i);
        spawnBurst(pos.x, pos.y, "smoke", 4);
        state.slots[i] = null;
        removed++;
      }
    }

    if (removed === 0) {
      Sound.error();
      addFloatingText("片付ける皿がないよ！", layout.width / 2, layout.lane.cy, "#e67e22");
      return;
    }

    state.items.clearTrash--;
    Sound.item();
    addFloatingText(`${removed}皿お片付け！`, layout.width / 2, layout.lane.cy - 20, "#27ae60");
    updateItemUI();
  }

  function useItemShuffle() {
    if (!state || state.status !== "playing" || state.items.shuffle <= 0) return;

    // 全列の寿司を集めてシャッフルし、元の長さで戻す
    const lengths = state.columns.map((c) => c.length);
    const pool = [];
    state.columns.forEach((c) => pool.push(...c));
    if (pool.length <= 1) return;

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    let idx = 0;
    for (let c = 0; c < CONFIG.STOCK_COLS; c++) {
      state.columns[c] = pool.slice(idx, idx + lengths[c]);
      idx += lengths[c];
      state.colFlash[c] = 1.0;
      const colRect = layout.stockCols[c];
      spawnBurst(colRect.cx, colRect.y + 30, "star", 3);
    }

    state.items.shuffle--;
    Sound.item();
    addFloatingText("シャッフル！", layout.width / 2, layout.stockY + 24, "#4ea8de");
    updateItemUI();
  }

  function useItemMagnet() {
    if (!state || state.status !== "playing" || state.items.magnet <= 0) return;

    let delivered = 0;
    for (let c = 0; c < state.customers.length; c++) {
      const cust = state.customers[c];
      if (cust.phase !== "seated") continue;

      for (let i = 0; i < state.slots.length; i++) {
        if (cust.remaining <= 0) break;
        const slot = state.slots[i];
        if (!slot || slot.state !== "onLane" || slot.typeId !== cust.wantType) continue;

        const fromPos = getSlotPosition(i);
        state.slots[i] = null;
        startDeliverToCustomer(cust, slot.typeId, fromPos.x, fromPos.y);
        delivered++;
      }
    }

    if (delivered === 0) {
      Sound.error();
      addFloatingText("対象の寿司がレーンにないよ！", layout.width / 2, layout.lane.cy, "#e67e22");
      return;
    }

    state.items.magnet--;
    Sound.item();
    addFloatingText(`⚡ ${delivered}皿を即配膳！`, layout.width / 2, layout.lane.cy - 20, "#f39c12");
    updateItemUI();
  }

  // ====== エフェクト生成 ======
  function addFloatingText(text, x, y, color) {
    state.floatingTexts.push({
      text,
      x,
      y,
      color: color || "#27ae60",
      life: 0.95,
      maxLife: 0.95,
    });
  }

  function spawnBurst(x, y, kind, count) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const speed = 35 + Math.random() * 55;
      state.particles.push({
        kind, // "star" | "heart" | "smoke" | "ring"
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === "heart" ? 30 : 15),
        size: kind === "smoke" ? 8 : 14,
        life: 0.55 + Math.random() * 0.2,
        maxLife: 0.75,
      });
    }
  }

  function spawnLandingRing(x, y) {
    state.particles.push({
      kind: "ring",
      x,
      y,
      vx: 0,
      vy: 0,
      size: 10,
      life: 0.25,
      maxLife: 0.25,
    });
  }

  function startDeliverToCustomer(cust, typeId, fromX, fromY) {
    cust.remaining--;
    const targetPos = getCustomerPosition(cust);

    state.deliveringSushi.push({
      typeId,
      fromX,
      fromY,
      toX: targetPos.x,
      toY: targetPos.y,
      t: 0,
      duration: CONFIG.DELIVER_DURATION,
      customerId: cust.id,
      completesCustomer: cust.remaining === 0,
    });
  }

  // ====== 更新処理 ======
  function update(dt) {
    if (!state) return;

    if (state.stageBannerTimer > 0) {
      state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
    }

    // パーティクルとテキストは終了後も綺麗に消えるように更新
    updateEffects(dt);

    if (state.status !== "playing") return;

    // 1. レーン回転
    const prevOffset = state.laneOffset;
    state.laneOffset = (state.laneOffset + state.stage.laneSpeed * dt) % 1;

    if (state.chefActionTimer > 0) {
      state.chefActionTimer = Math.max(0, state.chefActionTimer - dt);
    }

    // 2. 投入キュー → 放物線ジャンプ開始
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const item = state.spawnQueue.shift();
        const slotIdx = findNearestEmptySlot(getLaneEntryT());
        if (slotIdx !== -1) {
          // スロットを予約状態にする（着地まで重なり防止＆容量カウント反映）
          state.slots[slotIdx] = {
            typeId: item.typeId,
            state: "reserved",
            bounce: 0,
          };

          const colRect = layout.stockCols[item.fromCol];
          const startX = colRect.cx;
          const startY = colRect.y + 10 + layout.rowStep * 0.5;

          state.flyingSushi.push({
            typeId: item.typeId,
            slotIdx: slotIdx,
            startX,
            startY,
            t: 0,
            duration: CONFIG.FLY_DURATION,
          });

          state.chefActionTimer = 0.22;
          Sound.tap(item.comboIndex);
        }
        state.spawnTimer = CONFIG.SPAWN_INTERVAL;
      }
    }

    // 3. 放物線ジャンプ中の寿司を更新
    for (let i = state.flyingSushi.length - 1; i >= 0; i--) {
      const f = state.flyingSushi[i];
      f.t += dt / f.duration;
      if (f.t >= 1) {
        const slot = state.slots[f.slotIdx];
        if (slot) {
          slot.state = "onLane";
          slot.bounce = 1.0;
          const pos = getSlotPosition(f.slotIdx);
          spawnLandingRing(pos.x, pos.y);
          Sound.land();
        }
        state.flyingSushi.splice(i, 1);
      }
    }

    // スロットの着地バウンド減衰
    for (let i = 0; i < state.slots.length; i++) {
      const s = state.slots[i];
      if (s && s.bounce > 0) {
        s.bounce = Math.max(0, s.bounce - dt * 6);
      }
    }

    // 4. 配膳アニメ（レーン→お客さん）を更新
    for (let i = state.deliveringSushi.length - 1; i >= 0; i--) {
      const d = state.deliveringSushi[i];
      d.t += dt / d.duration;
      if (d.t >= 1) {
        const cust = state.customers.find((c) => c.id === d.customerId);
        if (cust) {
          cust.eatBounce = 1.0;
          cust.happyFlash = 0.35;
          const pos = getCustomerPosition(cust);
          spawnBurst(pos.x, pos.y - 10, "star", 4);

          if (d.completesCustomer && cust.phase === "seated") {
            cust.phase = "leaving";
            cust.phaseTimer = CONFIG.CUSTOMER_LEAVE_TIME;
            state.servedCustomers++;
            updateHeaderUI();
            Sound.customerHappy();
            spawnBurst(pos.x, pos.y - 16, "heart", 5);
            addFloatingText("ありがとう！", pos.x, pos.y - 38, "#27ae60");

            if (state.servedCustomers >= state.stage.goalCustomers) {
              triggerGameEnd("cleared");
              return;
            }
          } else {
            Sound.eat();
          }
        }
        state.deliveringSushi.splice(i, 1);
      }
    }

    // 5. お客さんの状態更新＆自動配膳チェック
    const N = CONFIG.LANE_CAPACITY;
    for (let c = 0; c < state.customers.length; c++) {
      const cust = state.customers[c];

      if (cust.eatBounce > 0) cust.eatBounce = Math.max(0, cust.eatBounce - dt * 5);
      if (cust.happyFlash > 0) cust.happyFlash = Math.max(0, cust.happyFlash - dt);

      if (cust.phase === "entering") {
        cust.phaseTimer -= dt;
        if (cust.phaseTimer <= 0) {
          cust.phase = "seated";
          cust.phaseTimer = 0;
        }
        continue;
      }

      if (cust.phase === "leaving") {
        cust.phaseTimer -= dt;
        if (cust.phaseTimer <= 0) {
          state.customers[c] = createCustomer(state, {
            id: cust.id,
            row: cust.row,
            side: cust.side,
          });
        }
        continue;
      }

      // 着席中：注文残りがあれば自動配膳チェック
      if (cust.remaining <= 0) continue;

      const pickupT = getCustomerPickupT(cust);
      for (let i = 0; i < N; i++) {
        const slot = state.slots[i];
        if (!slot || slot.state !== "onLane" || slot.typeId !== cust.wantType) continue;

        const prevT = (prevOffset + i / N) % 1;
        const currT = (state.laneOffset + i / N) % 1;

        if (didPassPosition(prevT, currT, pickupT)) {
          const pos = getSlotPosition(i);
          state.slots[i] = null;
          startDeliverToCustomer(cust, slot.typeId, pos.x, pos.y);
          break;
        }
      }
    }

    // 6. ゲームオーバー判定（満タンかつ回収見込みゼロ）
    const laneCount = getLaneUsedCount(state);
    if (
      laneCount >= CONFIG.LANE_CAPACITY &&
      state.spawnQueue.length === 0 &&
      state.flyingSushi.length === 0 &&
      state.deliveringSushi.length === 0
    ) {
      const anyTransition = state.customers.some((c) => c.phase !== "seated");
      if (!anyTransition) {
        const wantedSet = new Set(state.customers.map((c) => c.wantType));
        const hasMatch = state.slots.some((s) => s && wantedSet.has(s.typeId));
        if (!hasMatch) {
          state.gameoverGraceTimer += dt;
          if (state.gameoverGraceTimer >= 0.8) {
            triggerGameEnd("gameover");
          }
        } else {
          state.gameoverGraceTimer = 0;
        }
      }
    } else {
      state.gameoverGraceTimer = 0;
    }
  }

  function updateEffects(dt) {
    for (let c = 0; c < state.colFlash.length; c++) {
      if (state.colFlash[c] > 0) {
        state.colFlash[c] = Math.max(0, state.colFlash[c] - dt * 5);
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.kind === "ring") {
        p.size += 60 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
      }
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 28 * dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }
  }

  function didPassPosition(prevT, currT, targetT) {
    if (prevT <= currT) {
      return targetT >= prevT && targetT <= currT;
    }
    return targetT >= prevT || targetT <= currT;
  }

  function triggerGameEnd(result) {
    state.status = result;

    if (result === "cleared") {
      saveClearedStage(state.stage.id);
      Sound.stageClear();

      const hasNext = currentStageIndex < STAGES.length - 1;
      elModalEmoji.textContent = hasNext ? "🍣🎉" : "🏆🍣";
      elModalTitle.textContent = hasNext
        ? `STAGE ${state.stage.id} クリア！`
        : "全ステージ制覇！！";
      elModalMessage.textContent = hasNext
        ? `${state.stage.goalCustomers}人のお客さんを笑顔にしました！次のステージに挑戦しよう！`
        : "伝説の寿司職人の誕生です！お好きなステージでもう一度遊べます。";

      if (hasNext) {
        elModalPrimary.textContent = `STAGE ${state.stage.id + 1} へすすむ`;
        elModalPrimary.classList.remove("hidden");
        elModalPrimary.onclick = () => startStage(currentStageIndex + 1);
      } else {
        elModalPrimary.textContent = "STAGE 1 からもういちど";
        elModalPrimary.classList.remove("hidden");
        elModalPrimary.onclick = () => startStage(0);
      }

      elModalSecondary.textContent = "このステージをもういちど";
      elModalSecondary.onclick = () => startStage(currentStageIndex);
    } else {
      Sound.gameOver();
      elModalEmoji.textContent = "💦";
      elModalTitle.textContent = "レーンが満タン！";
      elModalMessage.textContent =
        "40皿でいっぱいになりました。下の「🧹お片付け」や「⚡即配膳」も使ってみてね！";
      elModalPrimary.textContent = "リトライする";
      elModalPrimary.classList.remove("hidden");
      elModalPrimary.onclick = () => startStage(currentStageIndex);

      elModalSecondary.textContent = "ステージをえらぶ";
      elModalSecondary.onclick = () => {
        elModalOverlay.classList.add("hidden");
        openStageModal();
      };
    }

    elModalOverlay.classList.remove("hidden");
  }

  // ====== 描画処理 ======
  function render() {
    if (!state) return;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, layout.width, layout.height);

    // 1. 木目ドット背景
    drawWoodCounterBackground();

    // 2. 回転レーン＆ドット絵の板前さん
    drawConveyorBelt();
    drawChef(ctx, layout.lane.cx, layout.lane.cy - 2, 46, state.chefActionTimer > 0);

    // 3. レーン上の寿司
    drawLaneSushi();

    // 4. 4人のお客さん＆注文吹き出し
    drawCustomers();

    // 5. 中央ゲージ（レーン容量バー 0/40）
    drawCapacityGauge();

    // 6. 下部6列ストック
    drawStockArea();

    // 7. 放物線ジャンプ中＆配膳中の寿司（最前面）
    drawFlyingAndDeliveringSushi();

    // 8. パーティクル＆テキスト
    drawParticles();
    drawFloatingTexts();

    // 9. ステージ開始バナー
    if (state.stageBannerTimer > 0) {
      drawStageBanner();
    }
  }

  function drawWoodCounterBackground() {
    // 畳・木目調のドット風背景
    ctx.fillStyle = "#f2d8b1";
    ctx.fillRect(0, 0, layout.width, layout.topAreaH + 10);

    // 横の木板ストライプ
    ctx.fillStyle = "#ebd0a4";
    for (let y = 0; y < layout.topAreaH; y += 24) {
      ctx.fillRect(0, y, layout.width, 10);
    }

    // 木目のドット線
    ctx.fillStyle = "rgba(138, 86, 40, 0.14)";
    for (let y = 10; y < layout.topAreaH; y += 24) {
      ctx.fillRect(0, y, layout.width, 2);
    }

    // 下部エリアの背景
    ctx.fillStyle = "#f8ecd5";
    ctx.fillRect(0, layout.topAreaH + 10, layout.width, layout.height - layout.topAreaH);
  }

  function drawConveyorBelt() {
    const { cx, cy, w, h, r, trackWidth } = layout.lane;
    const x = cx - w / 2;
    const y = cy - h / 2;

    ctx.save();
    // 濃いアウトライン（ドット絵風くっきり縁取り）
    ctx.strokeStyle = "#2b1d17";
    ctx.lineWidth = trackWidth + 14;
    traceStadiumPath(x, y + 3, w, h, r);
    ctx.stroke();

    // 木枠カウンター
    ctx.strokeStyle = "#c88645";
    ctx.lineWidth = trackWidth + 8;
    traceStadiumPath(x, y, w, h, r);
    ctx.stroke();

    // ベルト本体（ダークスレート）
    ctx.strokeStyle = "#4c5664";
    ctx.lineWidth = trackWidth;
    traceStadiumPath(x, y, w, h, r);
    ctx.stroke();

    // 動くドット風スラット
    ctx.strokeStyle = "#6c7a8c";
    ctx.lineWidth = trackWidth - 10;
    ctx.setLineDash([5, 13]);
    ctx.lineDashOffset = -state.laneOffset * layout.lane.perimeter;
    traceStadiumPath(x, y, w, h, r);
    ctx.stroke();
    ctx.setLineDash([]);

    // 内側キッチン（板前さんの立ち位置）
    const innerPad = trackWidth / 2 + 4;
    const iw = Math.max(10, w - innerPad * 2);
    const ih = Math.max(10, h - innerPad * 2);
    const ir = Math.max(4, r - innerPad);

    ctx.fillStyle = "#fff6e5";
    ctx.strokeStyle = "#2b1d17";
    ctx.lineWidth = 3;
    traceStadiumPath(x + innerPad, y + innerPad, iw, ih, ir);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function traceStadiumPath(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function drawLaneSushi() {
    const N = CONFIG.LANE_CAPACITY;
    for (let i = 0; i < N; i++) {
      const slot = state.slots[i];
      if (!slot || slot.state !== "onLane") continue;
      const pos = getSlotPosition(i);
      const bounceScale = 1 + Math.sin(slot.bounce * Math.PI) * 0.25;
      drawSushi(ctx, slot.typeId, pos.x, pos.y, layout.laneSushiRadius * bounceScale);
    }
  }

  function drawCustomers() {
    state.customers.forEach((cust) => {
      const pos = getCustomerPosition(cust);
      let offsetY = Math.sin(cust.eatBounce * Math.PI) * -7;
      let alpha = 1;
      let scale = 1;

      if (cust.phase === "entering") {
        const p = 1 - cust.phaseTimer / CONFIG.CUSTOMER_ENTER_TIME;
        scale = 0.5 + 0.5 * easeOutBack(p);
        alpha = Math.min(1, p * 1.5);
      } else if (cust.phase === "leaving") {
        const p = 1 - cust.phaseTimer / CONFIG.CUSTOMER_LEAVE_TIME;
        offsetY -= p * 18;
        alpha = Math.max(0, 1 - p);
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pos.x, pos.y + offsetY);
      ctx.scale(scale, scale);

      // ドット絵のお客さん本体
      const isHappy = cust.phase === "leaving" || cust.happyFlash > 0;
      drawCustomer(ctx, cust.themeIndex, 0, 0, 44, isHappy);

      // 注文吹き出し（退店時は非表示）
      if (cust.phase !== "leaving") {
        const dir = cust.side === "left" ? -1 : 1;
        const bx = dir * 48;
        const by = -2;

        // ドット風吹き出し枠
        ctx.fillStyle = "#2b1d17";
        ctx.fillRect(Math.round(bx - 28), Math.round(by - 20), 56, 40);
        ctx.fillStyle = "#fffdf7";
        ctx.fillRect(Math.round(bx - 25), Math.round(by - 17), 50, 34);

        // 欲しい寿司（ドット絵）
        drawSushi(ctx, cust.wantType, bx - 10, by, 13, { showPlate: true });

        // 残り数
        ctx.fillStyle = "#2b1d17";
        ctx.font = "900 15px monospace, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`×${cust.remaining}`, bx + 13, by + 1);
      }

      ctx.restore();
    });
  }

  function drawCapacityGauge() {
    const padX = 16;
    const x = padX;
    const y = layout.gaugeY;
    const w = layout.width - padX * 2;
    const h = layout.gaugeH;

    const count = getLaneUsedCount(state);
    const ratio = Math.min(1, count / CONFIG.LANE_CAPACITY);

    ctx.save();
    // ドット風外枠
    ctx.fillStyle = "#2b1d17";
    ctx.fillRect(x, y, w, h);

    // 内側背景
    ctx.fillStyle = "#e5d4ba";
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

    // バーの色
    let barColor = "#2ecc71";
    let barTop = "#6bf0a3";
    if (ratio >= 0.85) {
      barColor = "#e63946";
      barTop = "#ff7b85";
    } else if (ratio >= 0.65) {
      barColor = "#f39c12";
      barTop = "#ffd166";
    }

    if (ratio > 0) {
      const fillW = Math.max(8, Math.round((w - 6) * ratio));
      ctx.fillStyle = barColor;
      ctx.fillRect(x + 3, y + 3, fillW, h - 6);
      ctx.fillStyle = barTop;
      ctx.fillRect(x + 3, y + 3, fillW, 5);
    }

    // テキスト（ドット縁取り風）
    ctx.font = "900 14px monospace, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "#fffdf7";
    ctx.lineWidth = 4;
    const label = `レーン容量  ${count} / ${CONFIG.LANE_CAPACITY}`;
    ctx.strokeText(label, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = "#2b1d17";
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function drawStockArea() {
    const { stockCols, rowStep, sushiRadius } = layout;

    for (let c = 0; c < CONFIG.STOCK_COLS; c++) {
      const colRect = stockCols[c];
      const colData = state.columns[c];
      const flash = state.colFlash[c];

      ctx.save();
      // 列のドット枠
      ctx.fillStyle = "#2b1d17";
      ctx.fillRect(Math.round(colRect.x), Math.round(colRect.y), Math.round(colRect.w), Math.round(colRect.h));

      ctx.fillStyle = flash > 0 ? "#fff0c2" : "#efe0c4";
      ctx.fillRect(
        Math.round(colRect.x + 3),
        Math.round(colRect.y + 3),
        Math.round(colRect.w - 6),
        Math.round(colRect.h - 6)
      );

      if (colData.length > 0) {
        // 先頭エリアの明るい台座
        ctx.fillStyle = "#fffdf7";
        ctx.fillRect(
          Math.round(colRect.x + 5),
          Math.round(colRect.y + 5),
          Math.round(colRect.w - 10),
          Math.round(rowStep + 4)
        );

        let runCount = 1;
        while (runCount < colData.length && colData[runCount] === colData[0]) {
          runCount++;
        }

        const visibleCount = Math.min(colData.length, CONFIG.STOCK_VISIBLE_ROWS);
        for (let r = visibleCount - 1; r >= 0; r--) {
          const sy = colRect.y + 8 + (r + 0.5) * rowStep;
          const isTop = r === 0;
          const isLinked = r < runCount;
          const scale = isTop ? 1.04 : isLinked ? 0.94 : 0.86;
          drawSushi(ctx, colData[r], colRect.cx, sy, sushiRadius * scale, {
            showPlate: true,
            highlight: isTop,
          });
        }

        // 連続個数バッジ
        if (runCount >= 2) {
          const bx = Math.round(colRect.cx + 2);
          const by = Math.round(colRect.y + 4);
          ctx.fillStyle = "#2b1d17";
          ctx.fillRect(bx, by, 24, 17);
          ctx.fillStyle = "#ff6b35";
          ctx.fillRect(bx + 2, by + 2, 20, 13);
          ctx.fillStyle = "#fffdf7";
          ctx.font = "900 11px monospace, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`×${runCount}`, bx + 12, by + 9);
        }
      } else {
        ctx.fillStyle = "#a89074";
        ctx.font = "900 12px monospace, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("カラ", colRect.cx, colRect.y + colRect.h / 2);
      }

      ctx.restore();
    }
  }

  function drawFlyingAndDeliveringSushi() {
    // 1. ストック → レーンの放物線ジャンプ
    state.flyingSushi.forEach((f) => {
      const p = Math.min(1, f.t);
      const target = getSlotPosition(f.slotIdx);
      const x = lerp(f.startX, target.x, p);
      const baseY = lerp(f.startY, target.y, p);
      const arcHeight = 85;
      const y = baseY - Math.sin(p * Math.PI) * arcHeight;
      const scale = 1 + Math.sin(p * Math.PI) * 0.45;
      drawSushi(ctx, f.typeId, x, y, layout.laneSushiRadius * scale);
    });

    // 2. レーン → お客さんへの配膳ジャンプ
    state.deliveringSushi.forEach((d) => {
      const p = Math.min(1, d.t);
      const x = lerp(d.fromX, d.toX, p);
      const y = lerp(d.fromY, d.toY, p) - Math.sin(p * Math.PI) * 32;
      const scale = 1 - p * 0.25;
      drawSushi(ctx, d.typeId, x, y, layout.laneSushiRadius * scale);
    });
  }

  function drawParticles() {
    state.particles.forEach((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === "ring") {
        ctx.strokeStyle = "#fffdf7";
        ctx.lineWidth = 3;
        ctx.strokeRect(
          Math.round(p.x - p.size / 2),
          Math.round(p.y - p.size / 2),
          Math.round(p.size),
          Math.round(p.size)
        );
      } else if (p.kind === "smoke") {
        ctx.fillStyle = "#fffdf7";
        ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
      } else {
        drawEffectSprite(ctx, p.kind, p.x, p.y, p.size);
      }
      ctx.restore();
    });
  }

  function drawFloatingTexts() {
    ctx.save();
    state.floatingTexts.forEach((ft) => {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = "900 15px monospace, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "#2b1d17";
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, Math.round(ft.x), Math.round(ft.y));
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    });
    ctx.restore();
  }

  function drawStageBanner() {
    const alpha = Math.min(1, state.stageBannerTimer * 2);
    const cx = layout.width / 2;
    const cy = layout.lane.cy;
    const bw = Math.min(layout.width - 36, 290);
    const bh = 58;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#2b1d17";
    ctx.fillRect(Math.round(cx - bw / 2), Math.round(cy - bh / 2), bw, bh);
    ctx.fillStyle = "#fffdf7";
    ctx.fillRect(Math.round(cx - bw / 2 + 4), Math.round(cy - bh / 2 + 4), bw - 8, bh - 8);

    ctx.fillStyle = "#e67e22";
    ctx.font = "900 15px monospace, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.stage.name, cx, cy - 9);

    ctx.fillStyle = "#2b1d17";
    ctx.font = "700 12px monospace, sans-serif";
    ctx.fillText(state.stage.subtitle, cx, cy + 12);
    ctx.restore();
  }

  // ====== UI更新・ステージ管理 ======
  function updateHeaderUI() {
    elGoalCurrent.textContent = String(state.servedCustomers);
    elGoalTarget.textContent = String(state.stage.goalCustomers);
    elStageLabel.textContent = `STAGE ${state.stage.id}`;
  }

  function updateItemUI() {
    elCountClear.textContent = String(state.items.clearTrash);
    elCountShuffle.textContent = String(state.items.shuffle);
    elCountMagnet.textContent = String(state.items.magnet);

    elItemClear.disabled = state.items.clearTrash <= 0;
    elItemShuffle.disabled = state.items.shuffle <= 0;
    elItemMagnet.disabled = state.items.magnet <= 0;
  }

  function openStageModal() {
    elStageList.innerHTML = "";
    STAGES.forEach((st, idx) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "stage-row" + (idx === currentStageIndex ? " active" : "");

      const isCleared = clearedStages.includes(st.id);
      row.innerHTML = `
        <div>
          <div class="stage-row-title">${st.name}</div>
          <div class="stage-row-sub">目標 ${st.goalCustomers}人 ／ ネタ ${st.sushiIds.length}種</div>
        </div>
        ${isCleared ? '<span class="stage-badge-clear">CLEAR</span>' : ""}
      `;
      row.addEventListener("click", () => {
        elStageModal.classList.add("hidden");
        startStage(idx);
      });
      elStageList.appendChild(row);
    });

    elStageModal.classList.remove("hidden");
  }

  function startStage(stageIndex) {
    currentStageIndex = Math.max(0, Math.min(STAGES.length - 1, stageIndex));
    state = createStageState(currentStageIndex);
    elModalOverlay.classList.add("hidden");
    elStageModal.classList.add("hidden");
    updateHeaderUI();
    updateItemUI();
  }

  // ====== ユーティリティ ======
  function randomPick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  // ====== メインループ ======
  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // ====== イベント登録 ======
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    handleTap(e.clientX, e.clientY);
  });

  elRestartBtn.addEventListener("click", () => startStage(currentStageIndex));
  elStageSelectBtn.addEventListener("click", openStageModal);
  elStageCloseBtn.addEventListener("click", () => elStageModal.classList.add("hidden"));

  elSoundBtn.addEventListener("click", () => {
    const isMuted = Sound.toggleMute();
    elSoundBtn.textContent = isMuted ? "🔇" : "🔊";
  });

  elItemClear.addEventListener("click", useItemClearTrash);
  elItemShuffle.addEventListener("click", useItemShuffle);
  elItemMagnet.addEventListener("click", useItemMagnet);

  window.addEventListener("resize", resizeCanvas);

  // 初期化して開始
  resizeCanvas();
  startStage(0);
  requestAnimationFrame(loop);
})(window);
