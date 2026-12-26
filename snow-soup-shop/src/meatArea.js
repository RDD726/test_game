import * as THREE from 'three';
import { createMeatMesh, createMeatBoxMesh, createCashMesh } from './items.js';

function createPadMesh({ width = 2.0, depth = 2.0, icon = '', borderColor = '#ffffff', bgColor = 'rgba(255,255,255,0.24)' }) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 228, 36);
  ctx.fill();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 228, 36);
  ctx.stroke();

  if (icon) {
    ctx.font = 'bold 94px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, 128, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * 1. 精肉供給エリア（氷の保冷庫＋お肉の山）
 */
export class MeatSupplyStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.padPos = new THREE.Vector3(x + 1.65, 0, z);
    this.padRadius = 1.35;
    this.unlocked = false;
    this.timer = 0.16;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.group.visible = false;
    scene.add(this.group);

    // 氷の保冷台
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xbbe8ff, roughness: 0.35, metalness: 0.1 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.2), iceMat);
    base.position.y = 0.275;
    base.castShadow = true;
    base.receiveShadow = true;
    this.group.add(base);

    // お肉の山
    for (let i = 0; i < 6; i++) {
      const m = createMeatMesh();
      m.scale.setScalar(1.25);
      const col = i % 2;
      const row = Math.floor(i / 2);
      m.position.set((col - 0.5) * 0.52, 0.56 + (row % 2) * 0.18, (row - 1) * 0.52);
      m.rotation.y = (i * 0.7) % Math.PI;
      this.group.add(m);
    }

    const pad = createPadMesh({ width: 2.0, depth: 2.0, icon: '🥩', borderColor: '#f87171', bgColor: 'rgba(248, 113, 113, 0.22)' });
    pad.position.set(1.65, 0.025, 0);
    this.group.add(pad);
  }

  unlock(particles) {
    this.unlocked = true;
    this.group.visible = true;
    particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xf87171, 20, 5.5);
  }

  getObstacle() {
    if (!this.unlocked) return null;
    return { x: this.position.x, z: this.position.z, r: 1.1 };
  }

  update(dt, player, flyingItems, sound) {
    if (!this.unlocked) return;
    const pPos = player.getPosition();
    const dist = Math.hypot(pPos.x - this.padPos.x, pPos.z - this.padPos.z);
    if (dist < this.padRadius && player.canTakeItem('meat')) {
      this.timer += dt;
      if (this.timer >= 0.16) {
        this.timer = 0;
        const flyMesh = createMeatMesh();
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: this.position.clone().add(new THREE.Vector3(0, 0.9, 0)),
          getEndPos: () => player.getItemTopWorldPos(),
          duration: 0.24,
          arcHeight: 1.4,
          onArrive: () => {
            player.pushItem('meat');
            if (sound) sound.playPickup();
          },
        });
      }
    } else {
      this.timer = 0.16;
    }
  }
}

/**
 * 2. 精肉パッキング機（生肉 → 出荷用木箱パック）
 */
export class MeatPackerStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.inPadPos = new THREE.Vector3(x - 1.7, 0, z);
    this.outPadPos = new THREE.Vector3(x + 1.7, 0, z);
    this.padRadius = 1.3;
    this.unlocked = false;

    this.meatCount = 0;
    this.maxMeat = Infinity;
    this.progress = 0;
    this.duration = 1.2;
    this.boxes = [];
    this.maxBoxes = Infinity;
    this.inTimer = 0.16;
    this.outTimer = 0.16;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.group.visible = false;
    scene.add(this.group);

    // 加工台本体
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.4), steelMat);
    body.position.y = 0.475;
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 1.46), accentMat);
    arch.position.y = 1.22;
    arch.castShadow = true;
    this.group.add(arch);

    // 加工ゲージ
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.18), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    barBg.position.set(0, 1.9, 0);
    barBg.rotation.x = -0.5;
    this.group.add(barBg);

    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.12), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    this.barFill.position.set(0, 1.9, 0.02);
    this.barFill.rotation.x = -0.5;
    this.barFill.scale.x = 0.001;
    this.group.add(this.barFill);

    const inPad = createPadMesh({ width: 1.7, depth: 1.7, icon: '🥩', borderColor: '#ffffff', bgColor: 'rgba(255,255,255,0.22)' });
    inPad.position.set(-1.7, 0.025, 0);
    this.group.add(inPad);

    const outPad = createPadMesh({ width: 1.7, depth: 1.7, icon: '📦', borderColor: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.22)' });
    outPad.position.set(1.7, 0.025, 0);
    this.group.add(outPad);

    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.24, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 })
    );
    pallet.position.set(1.7, 0.12, 0);
    pallet.receiveShadow = true;
    this.group.add(pallet);

    // 頭上の在庫数パネル（現在/最大）
    this.stockCanvas = document.createElement('canvas');
    this.stockCanvas.width = 220;
    this.stockCanvas.height = 76;
    this.stockCtx = this.stockCanvas.getContext('2d');
    this.stockTex = new THREE.CanvasTexture(this.stockCanvas);
    this.stockTex.colorSpace = THREE.SRGBColorSpace;
    const stockPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.5),
      new THREE.MeshBasicMaterial({ map: this.stockTex, transparent: true, depthWrite: false })
    );
    stockPlane.position.set(0, 2.32, 0.05);
    stockPlane.rotation.x = -0.45;
    this.group.add(stockPlane);
    this._redrawStock();
  }

  _redrawStock() {
    const ctx = this.stockCtx;
    ctx.clearRect(0, 0, 220, 76);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.beginPath();
    ctx.roundRect(4, 4, 212, 68, 20);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, 212, 68, 20);
    ctx.stroke();

    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.meatCount > 0 ? '#fca5a5' : '#94a3b8';
    ctx.fillText(`🥩 ${this.meatCount}`, 110, 40);
    this.stockTex.needsUpdate = true;
  }

  unlock(particles) {
    this.unlocked = true;
    this.group.visible = true;
    particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 0x38bdf8, 22, 6);
  }

  getObstacle() {
    if (!this.unlocked) return null;
    return { x: this.position.x, z: this.position.z, r: 1.05 };
  }

  hasReadyBox() {
    return this.unlocked && this.boxes.some((b) => b.mesh !== null);
  }

  _getBoxSlotPos(idx) {
    const col = idx % 2;
    const layer = Math.floor(idx / 2);
    return new THREE.Vector3(
      this.outPadPos.x + (col === 0 ? -0.28 : 0.28),
      0.26 + layer * 0.35,
      this.outPadPos.z
    );
  }

  update(dt, player, flyingItems, particles, sound) {
    if (!this.unlocked) return;
    const pPos = player.getPosition();

    // 1) 生肉を投入
    const inDist = Math.hypot(pPos.x - this.inPadPos.x, pPos.z - this.inPadPos.z);
    if (inDist < this.padRadius && player.getItemCount('meat') > 0 && this.meatCount < this.maxMeat) {
      this.inTimer += dt;
      if (this.inTimer >= 0.15) {
        this.inTimer = 0;
        const popped = player.popItemOfType('meat');
        if (popped) {
          this.meatCount++;
          this._redrawStock();
          const flyMesh = createMeatMesh();
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: popped.worldPos,
            getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
            duration: 0.24,
            arcHeight: 1.3,
            onArrive: () => {
              if (sound) sound.playDrop();
            },
          });
        }
      }
    } else {
      this.inTimer = 0.15;
    }

    // 2) パッキング加工
    if (this.meatCount > 0 && this.boxes.length < this.maxBoxes) {
      this.progress += dt / this.duration;
      this.barFill.scale.x = Math.max(0.01, Math.min(1, this.progress));
      if (this.progress >= 1) {
        this.progress = 0;
        this.meatCount--;
        this._redrawStock();
        this.barFill.scale.x = 0.001;

        const slotIdx = this.boxes.length;
        const targetPos = this._getBoxSlotPos(slotIdx);
        const placeholder = { mesh: null };
        this.boxes.push(placeholder);

        const flyMesh = createMeatBoxMesh();
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: this.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
          getEndPos: () => targetPos,
          duration: 0.26,
          arcHeight: 1.2,
          spin: false,
          onArrive: () => {
            const placed = createMeatBoxMesh();
            placed.position.copy(targetPos);
            this.scene.add(placed);
            placeholder.mesh = placed;
            if (sound) sound.playSoupReady();
          },
        });
      }
    } else {
      this.barFill.scale.x = 0.001;
    }

    // 3) 出荷用パックを回収
    const outDist = Math.hypot(pPos.x - this.outPadPos.x, pPos.z - this.outPadPos.z);
    if (outDist < this.padRadius && this.hasReadyBox() && player.canTakeItem('meatBox')) {
      this.outTimer += dt;
      if (this.outTimer >= 0.15) {
        this.outTimer = 0;
        let topIdx = -1;
        for (let i = this.boxes.length - 1; i >= 0; i--) {
          if (this.boxes[i].mesh !== null) {
            topIdx = i;
            break;
          }
        }
        if (topIdx !== -1) {
          const entry = this.boxes.splice(topIdx, 1)[0];
          const startPos = entry.mesh.position.clone();
          this.scene.remove(entry.mesh);

          const flyMesh = createMeatBoxMesh();
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos,
            getEndPos: () => player.getItemTopWorldPos(),
            duration: 0.22,
            arcHeight: 1.3,
            spin: false,
            onArrive: () => {
              player.pushItem('meatBox');
              if (sound) sound.playPickup();
            },
          });
        }
      }
    } else {
      this.outTimer = 0.15;
    }
  }
}

/**
 * 3. 待機中のトラック＆出荷ドック（満タンで出発→大量の札束ドロップ！）
 */
export class TruckDockStation {
  constructor(scene, x, z, uiLayer) {
    this.scene = scene;
    this.uiLayer = uiLayer;
    this.dockPos = new THREE.Vector3(x, 0, z);
    this.loadPadPos = new THREE.Vector3(x - 2.6, 0, z);
    this.cashAreaPos = new THREE.Vector3(x - 2.6, 0, z + 2.8);
    this.padRadius = 1.65;
    this.unlocked = false;

    this.capacity = 6;
    this.loaded = 0;
    this.inFlight = 0;
    this.loadTimer = 0.18;
    this.state = 'waiting'; // 'waiting' | 'leaving' | 'arriving'
    this.stateTimer = 0;
    this.payout = 300; // 1回の出荷で $300（大量ドロップ！）

    this.cargoMeshes = [];
    this.cashPiles = [];
    this.jackpotTier = 0;

    // 固定のドック枠
    this.dockGroup = new THREE.Group();
    this.dockGroup.visible = false;
    scene.add(this.dockGroup);

    const loadPad = createPadMesh({ width: 2.2, depth: 2.2, icon: '📦', borderColor: '#f59e0b', bgColor: 'rgba(245, 158, 11, 0.22)' });
    loadPad.position.set(this.loadPadPos.x, 0.025, this.loadPadPos.z);
    this.dockGroup.add(loadPad);

    const cashPad = createPadMesh({ width: 2.4, depth: 2.2, icon: '💵', borderColor: '#4ade80', bgColor: 'rgba(74, 222, 128, 0.2)' });
    cashPad.position.set(this.cashAreaPos.x, 0.025, this.cashAreaPos.z);
    this.dockGroup.add(cashPad);

    // 待機中のローポリトラック
    this.truckGroup = this._buildTruckModel();
    this.truckGroup.position.copy(this.dockPos);
    this.truckGroup.visible = false;
    scene.add(this.truckGroup);

    // トラック頭上の積載吹き出し
    this.bubbleEl = document.createElement('div');
    this.bubbleEl.className = 'order-bubble hidden';
    this.uiLayer.appendChild(this.bubbleEl);
  }

  _buildTruckModel() {
    const group = new THREE.Group();
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.2, metalness: 0.3 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.85 });
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // シャーシ（車体向きは +X が前方）
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 1.8), chassisMat);
    chassis.position.y = 0.52;
    chassis.castShadow = true;
    group.add(chassis);

    // 運転席キャビン（右側 +X）
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.35, 1.82), cabMat);
    cab.position.set(1.42, 1.32, 0);
    cab.castShadow = true;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.54), glassMat);
    windshield.position.set(2.08, 1.5, 0);
    group.add(windshield);

    // ヘッドライト
    for (const lz of [-0.6, 0.6]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.26), lightMat);
      hl.position.set(2.1, 0.95, lz);
      group.add(hl);
    }

    // 荷台（左側 -X）
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.9), bedMat);
    bedFloor.position.set(-0.65, 0.76, 0);
    bedFloor.castShadow = true;
    bedFloor.receiveShadow = true;
    group.add(bedFloor);

    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.12), bedMat);
    wallBack.position.set(-0.65, 1.1, -0.9);
    const wallFront = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.12), bedMat);
    wallFront.position.set(-0.65, 1.1, 0.9);
    group.add(wallBack, wallFront);

    // タイヤ4本
    const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10);
    for (const [wx, wz] of [[-1.25, -0.95], [-1.25, 0.95], [1.35, -0.95], [1.35, 0.95]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.4, wz);
      w.castShadow = true;
      group.add(w);
    }

    return group;
  }

  unlock(particles) {
    this.unlocked = true;
    this.dockGroup.visible = true;
    this.truckGroup.visible = true;
    this.state = 'arriving';
    this.truckGroup.position.set(this.dockPos.x + 12, 0, this.dockPos.z);
    particles.spawnBurst(this.dockPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xfacc15, 28, 7);
  }

  getObstacle() {
    if (!this.unlocked) return null;
    return { x: this.dockPos.x, z: this.dockPos.z, r: 1.8 };
  }

  hasCash() {
    return this.cashPiles.some((c) => c.ready);
  }

  _dropShipmentCash(flyingItems) {
    // 1束 = $15 × 20束 = $300 をドサッと山積み！
    const billValue = 15;
    const count = Math.round(this.payout / billValue);

    for (let i = 0; i < count; i++) {
      const idx = this.cashPiles.length;
      const col = idx % 4;
      const row = Math.floor(idx / 4) % 3;
      const layer = Math.floor(idx / 12);

      const targetPos = new THREE.Vector3(
        this.cashAreaPos.x + (col - 1.5) * 0.5,
        0.07 + layer * 0.12,
        this.cashAreaPos.z + (row - 1) * 0.4
      );

      const entry = { mesh: null, pos: targetPos, value: billValue, ready: false };
      this.cashPiles.push(entry);

      const flyMesh = createCashMesh();
      flyingItems.spawnArc({
        mesh: flyMesh,
        startPos: this.dockPos.clone().add(new THREE.Vector3(-0.5, 1.4, 0)),
        getEndPos: () => targetPos,
        duration: 0.25 + i * 0.028,
        arcHeight: 2.0 + (i % 3) * 0.25,
        onArrive: () => {
          const placed = createCashMesh();
          placed.position.copy(targetPos);
          placed.rotation.y = (Math.random() - 0.5) * 0.3;
          this.scene.add(placed);
          entry.mesh = placed;
          entry.ready = true;
          const total = this.cashPiles.reduce((sum, c) => sum + (c.ready ? c.value : 0), 0);
          const tier = total >= 10000 ? 3 : total >= 1000 ? 2 : total >= 60 ? 1 : 0;
          if (tier > this.jackpotTier) this.jackpotTier = tier;
        },
      });
    }
  }

  update(dt, player, gameState, flyingItems, particles, sound, camera, viewportW, viewportH) {
    if (!this.unlocked) return;

    // 1) トラックの待機・出発・到着アニメーション
    if (this.state === 'arriving') {
      this.truckGroup.position.x = THREE.MathUtils.lerp(this.truckGroup.position.x, this.dockPos.x, 1 - Math.exp(-4.5 * dt));
      if (Math.abs(this.truckGroup.position.x - this.dockPos.x) < 0.06) {
        this.truckGroup.position.x = this.dockPos.x;
        this.state = 'waiting';
      }
      this.bubbleEl.classList.add('hidden');
    } else if (this.state === 'leaving') {
      this.stateTimer += dt;
      this.truckGroup.position.x += dt * 9.5;
      this.bubbleEl.classList.add('hidden');

      if (this.stateTimer >= 2.2) {
        // 荷台を空にして新しいトラックが到着
        for (const m of this.cargoMeshes) this.truckGroup.remove(m);
        this.cargoMeshes = [];
        this.loaded = 0;
        this.inFlight = 0;
        this.state = 'arriving';
        this.stateTimer = 0;
        this.truckGroup.position.set(this.dockPos.x + 12, 0, this.dockPos.z);
      }
    } else if (this.state === 'waiting') {
      // アイドリングの微振動
      this.truckGroup.position.y = Math.sin(performance.now() * 0.025) * 0.015;

      // 頭上の積載吹き出し表示
      this.bubbleEl.classList.remove('hidden');
      this.bubbleEl.innerHTML = `<span class="item-emoji">📦</span><span class="item-count">${this.loaded}/${this.capacity}</span>`;
      const proj = this.truckGroup.position.clone().add(new THREE.Vector3(-0.3, 2.55, 0));
      proj.project(camera);
      this.bubbleEl.style.left = `${(proj.x * 0.5 + 0.5) * viewportW}px`;
      this.bubbleEl.style.top = `${(-proj.y * 0.5 + 0.5) * viewportH}px`;

      // 主人公が精肉パックを持って積み込み枠にいる → 荷台へ積む
      const pPos = player.getPosition();
      const dist = Math.hypot(pPos.x - this.loadPadPos.x, pPos.z - this.loadPadPos.z);
      if (dist < this.padRadius && player.getItemCount('meatBox') > 0 && this.loaded + this.inFlight < this.capacity) {
        this.loadTimer += dt;
        if (this.loadTimer >= 0.16) {
          this.loadTimer = 0;
          const popped = player.popItemOfType('meatBox');
          if (popped) {
            this.inFlight++;
            const slotIdx = this.loaded + this.inFlight - 1;
            const col = slotIdx % 3;
            const row = Math.floor(slotIdx / 3);
            const localSlot = new THREE.Vector3(-1.35 + col * 0.65, 0.88 + row * 0.36, row % 2 === 0 ? -0.32 : 0.32);

            const flyMesh = createMeatBoxMesh();
            flyingItems.spawnArc({
              mesh: flyMesh,
              startPos: popped.worldPos,
              getEndPos: () => this.truckGroup.localToWorld(localSlot.clone()),
              duration: 0.25,
              arcHeight: 1.5,
              spin: false,
              onArrive: () => {
                this.inFlight--;
                this.loaded++;
                const placed = createMeatBoxMesh();
                placed.position.copy(localSlot);
                this.truckGroup.add(placed);
                this.cargoMeshes.push(placed);
                if (sound) sound.playDrop();

                // 満タンになったら出発＆大量のお金をドロップ！
                if (this.loaded >= this.capacity && this.state === 'waiting') {
                  this.state = 'leaving';
                  this.stateTimer = 0;
                  if (sound) sound.playTruckHorn();
                  particles.spawnBurst(this.dockPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xfef08a, 24, 6);
                  this._dropShipmentCash(flyingItems);
                }
              },
            });
          }
        }
      } else {
        this.loadTimer = 0.16;
      }
    }

    // 2) 出荷報酬のお金回収（大量に溜まっているので刺激音ジャックポット発動！）
    const pPos = player.getPosition();
    for (let i = this.cashPiles.length - 1; i >= 0; i--) {
      const pile = this.cashPiles[i];
      if (!pile.ready) continue;
      const dist = Math.hypot(pPos.x - pile.pos.x, pPos.z - pile.pos.z);
      if (dist < 1.8) {
        const startPos = pile.mesh.position.clone();
        const val = pile.value;
        const tier = this.jackpotTier;
        this.scene.remove(pile.mesh);
        this.cashPiles.splice(i, 1);

        const flyMesh = createCashMesh();
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos,
          getEndPos: () => player.getCashTopWorldPos(),
          duration: 0.2,
          arcHeight: 1.1,
          onArrive: () => {
            const combo = sound ? sound.playCashCollect(tier) : 0;
            gameState.addMoney(val, player.getPosition());
            const curPos = player.getPosition();
            const color = tier >= 3 ? 0xf472b6 : tier >= 2 ? 0xf59e0b : tier === 1 ? 0xfacc15 : 0x4ade80;
            const count = tier >= 3 ? 16 : tier >= 2 ? 12 : tier === 1 ? 9 : 5;
            particles.spawnBurst(curPos.clone().add(new THREE.Vector3(0, 1.1, 0)), color, count, tier >= 2 ? 4.2 : 3.0);
            if (tier >= 1 || combo % 2 === 0) {
              particles.spawnRing(curPos, color);
            }
          },
        });
      }
    }
    if (this.cashPiles.length === 0) {
      this.jackpotTier = 0;
    }
  }
}
