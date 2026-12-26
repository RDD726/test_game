import * as THREE from 'three';
import { createItemMesh, createLogMesh, createSoupMesh, createCashMesh } from './items.js';
import { createStaffMesh } from './craftStations.js';

/**
 * 床のアイコン枠（丸太、スープなど）を作るヘルパー
 */
function createFloorPad({ width = 2.0, depth = 2.0, icon = '', borderColor = '#ffffff', bgColor = 'rgba(255,255,255,0.28)' }) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = bgColor;
  roundRect(ctx, 14, 14, 228, 228, 36);
  ctx.fill();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 14;
  roundRect(ctx, 14, 14, 228, 228, 36);
  ctx.stroke();

  if (icon) {
    ctx.font = 'bold 96px sans-serif';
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

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * 1. 丸太の供給エリア（丸太の山）
 */
export class LogSupplyStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.padPos = new THREE.Vector3(x + 1.5, 0, z);
    this.padRadius = 1.35;
    this.timer = 0.16;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    // 丸太の山（ピラミッド状に積む）
    const rows = [
      { y: 0.16, count: 4 },
      { y: 0.44, count: 3 },
      { y: 0.72, count: 2 },
      { y: 1.0, count: 1 },
    ];
    for (const r of rows) {
      for (let i = 0; i < r.count; i++) {
        const log = createLogMesh();
        log.scale.setScalar(1.35);
        log.position.set(0, r.y, (i - (r.count - 1) / 2) * 0.44);
        this.group.add(log);
      }
    }

    // 横に切り株
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.48, 8),
      new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 })
    );
    stump.position.set(-0.2, 0.24, 1.35);
    stump.castShadow = true;
    this.group.add(stump);

    // 受け取り用の床枠
    this.pad = createFloorPad({ width: 2.1, depth: 2.1, icon: '🪵', borderColor: '#fbbf24', bgColor: 'rgba(251, 191, 36, 0.22)' });
    this.pad.position.set(1.5, 0.025, 0);
    this.group.add(this.pad);
  }

  getObstacle() {
    return { x: this.position.x, z: this.position.z, r: 1.05 };
  }

  update(dt, player, flyingItems, sound) {
    const pPos = player.getPosition();
    const distPad = Math.hypot(pPos.x - this.padPos.x, pPos.z - this.padPos.z);
    if (distPad < this.padRadius && player.canTakeItem('log')) {
      this.timer += dt;
      if (this.timer >= 0.16) {
        this.timer = 0;
        const start = this.position.clone().add(new THREE.Vector3(0, 0.9, 0));
        const flyMesh = createLogMesh();
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: start,
          getEndPos: () => player.getItemTopWorldPos(),
          duration: 0.24,
          arcHeight: 1.5,
          onArrive: () => {
            player.pushItem('log');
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
 * 2. 煮込み鍋ステーション（1台目・2台目共通）
 */
export class CookingPotStation {
  constructor(scene, x, z, initiallyUnlocked = true) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.unlocked = initiallyUnlocked;

    // 左側：丸太投入ゾーン、右側：スープ完成置き場、手前：作業枠
    this.inPadPos = new THREE.Vector3(x - 1.65, 0, z);
    this.outPadPos = new THREE.Vector3(x + 1.65, 0, z);
    this.workPadPos = new THREE.Vector3(x, 0, z + 1.25);
    this.padRadius = 1.25;
    this.workRadius = 1.45;
    this.hasWorker = false;

    this.woodCount = 0;
    this.meatCount = 0;
    this.maxWood = Infinity;
    this.maxMeat = Infinity;
    this.cookProgress = 0;
    this.cookDuration = 2.6;

    this.soupMeshes = [];
    this.maxSoups = Infinity;

    this.inTimer = 0.16;
    this.outTimer = 0.16;
    this.steamTimer = 0;
    this.appearTime = initiallyUnlocked ? 1 : 0;
    this.inAuto = false;
    this.outAuto = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.group.visible = initiallyUnlocked;
    scene.add(this.group);

    this._buildPotModel();
  }

  _buildPotModel() {
    // 石の囲炉裏
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), stoneMat);
      stone.position.set(Math.cos(a) * 0.78, 0.18, Math.sin(a) * 0.78);
      stone.castShadow = true;
      this.group.add(stone);
    }

    // 燃える炎
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.65, 6), flameMat);
    this.flame.position.y = 0.35;
    this.group.add(this.flame);

    // 大きな黒い鍋
    const potMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.3 });
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.62, 0.75, 10), potMat);
    pot.position.y = 0.88;
    pot.castShadow = true;
    this.group.add(pot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 6, 12), potMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.24;
    this.group.add(rim);

    // 中のオレンジシチュー
    this.stew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xff8c2b, emissive: 0x662500, emissiveIntensity: 0.35, roughness: 0.3 })
    );
    this.stew.position.y = 1.18;
    this.group.add(this.stew);

    // 調理ゲージ（鍋の上のリング）
    const barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    barBg.position.set(0, 1.95, 0);
    barBg.rotation.x = -0.5;
    this.group.add(barBg);

    this.barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    this.barFill.position.set(0, 1.95, 0.02);
    this.barFill.rotation.x = -0.5;
    this.barFill.scale.x = 0.001;
    this.group.add(this.barFill);

    // IN枠（薪＆カット肉投入）
    const inPad = createFloorPad({ width: 1.85, depth: 1.85, icon: '🪵🥩', borderColor: '#ffffff', bgColor: 'rgba(255,255,255,0.22)' });
    inPad.position.set(-1.65, 0.025, 0);
    this.group.add(inPad);

    // 頭上の材料在庫パネル（薪と肉の残数/最大数を一目で表示）
    this.stockCanvas = document.createElement('canvas');
    this.stockCanvas.width = 340;
    this.stockCanvas.height = 84;
    this.stockCtx = this.stockCanvas.getContext('2d');
    this.stockTex = new THREE.CanvasTexture(this.stockCanvas);
    this.stockTex.colorSpace = THREE.SRGBColorSpace;
    const stockPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.25, 0.56),
      new THREE.MeshBasicMaterial({ map: this.stockTex, transparent: true, depthWrite: false })
    );
    stockPlane.position.set(0, 2.38, 0.05);
    stockPlane.rotation.x = -0.45;
    this.group.add(stockPlane);
    this._redrawStock();

    // OUT枠（スープ受け取り）
    const outPad = createFloorPad({ width: 1.7, depth: 1.7, icon: '🍲', borderColor: '#ff9f43', bgColor: 'rgba(255, 159, 67, 0.22)' });
    outPad.position.set(1.65, 0.025, 0);
    this.group.add(outPad);

    // スープ置き台（木製テーブル）
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.35, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xb07241, roughness: 0.85 })
    );
    table.position.set(1.65, 0.175, 0);
    table.castShadow = true;
    table.receiveShadow = true;
    this.group.add(table);

    // 手前：作業枠（主人公か雇った鍋スタッフが居ないと調理が進まない）
    this.workPad = createFloorPad({ width: 1.5, depth: 1.35, icon: '👷', borderColor: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.22)' });
    this.workPad.position.set(0, 0.025, 1.25);
    this.group.add(this.workPad);

    // 雇った鍋シェフスタッフの3Dモデル
    this.workerMesh = createStaffMesh(0xf59e0b);
    this.workerMesh.position.set(0, 0, 1.15);
    this.workerMesh.rotation.y = Math.PI;
    this.workerMesh.visible = false;
    this.group.add(this.workerMesh);

    // 自動化インジケーター（自動化されると緑色に光ってクルクル回る歯車）
    this.autoGroup = new THREE.Group();
    this.autoGroup.position.set(0, 3.0, 0);
    this.autoGroup.visible = false;

    const gearMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const gearCore = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 6, 12), gearMat);
    this.autoGroup.add(gearCore);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), gearMat);
      tooth.position.set(Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0);
      tooth.rotation.z = a;
      this.autoGroup.add(tooth);
    }
    this.group.add(this.autoGroup);

    // IN / OUT それぞれの自動化ランプ
    const lampGeo = new THREE.SphereGeometry(0.13, 8, 8);
    this.inAutoLamp = new THREE.Mesh(
      lampGeo,
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    this.inAutoLamp.position.set(-0.92, 1.35, 0);
    this.inAutoLamp.visible = false;
    this.group.add(this.inAutoLamp);

    this.outAutoLamp = new THREE.Mesh(
      lampGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    this.outAutoLamp.position.set(0.92, 1.35, 0);
    this.outAutoLamp.visible = false;
    this.group.add(this.outAutoLamp);
  }

  setAutoStatus({ inAuto, outAuto }) {
    if (typeof inAuto === 'boolean') this.inAuto = inAuto;
    if (typeof outAuto === 'boolean') this.outAuto = outAuto;
    this.inAutoLamp.visible = this.inAuto;
    this.outAutoLamp.visible = this.outAuto;
    this.autoGroup.visible = this.inAuto || this.outAuto;
  }

  hireWorker(particles) {
    this.hasWorker = true;
    this.workerMesh.visible = true;
    this.workPad.visible = false;
    particles.spawnBurst(this.workPadPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xf59e0b, 22, 5.5);
  }

  hasCookableIngredients() {
    return this.unlocked && this.woodCount > 0 && this.meatCount > 0;
  }

  unlockWithBounce(particles) {
    this.unlocked = true;
    this.group.visible = true;
    this.appearTime = 0;
    this.group.scale.setScalar(0.01);
    particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffd700, 32, 7);
    particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 0x4ade80, 20, 5.5);
  }

  getObstacle() {
    if (!this.unlocked) return null;
    return { x: this.position.x, z: this.position.z, r: 0.95 };
  }

  _getSoupSlotPos(index) {
    const col = index % 2;
    const row = Math.floor(index / 2) % 2;
    const layer = Math.floor(index / 4);
    return new THREE.Vector3(
      this.outPadPos.x + (col === 0 ? -0.26 : 0.26),
      0.38 + layer * 0.25,
      this.outPadPos.z + (row === 0 ? -0.22 : 0.22)
    );
  }

  hasReadySoup() {
    return this.unlocked && this.soupMeshes.some((s) => s.mesh !== null);
  }

  _redrawStock() {
    const ctx = this.stockCtx;
    ctx.clearRect(0, 0, 340, 84);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    roundRect(ctx, 4, 4, 332, 76, 22);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    roundRect(ctx, 4, 4, 332, 76, 22);
    ctx.stroke();

    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.woodCount > 0 ? '#fde047' : '#94a3b8';
    ctx.fillText(`🪵 ${this.woodCount}`, 88, 44);
    ctx.fillStyle = this.meatCount > 0 ? '#fca5a5' : '#94a3b8';
    ctx.fillText(`🥩 ${this.meatCount}`, 250, 44);
    this.stockTex.needsUpdate = true;
  }

  needsWood() {
    return this.unlocked && this.woodCount < this.maxWood;
  }

  needsMeat() {
    return this.unlocked && this.meatCount < this.maxMeat;
  }

  acceptWoodFromConveyor(startPos, flyingItems, particles) {
    if (!this.needsWood()) return false;
    this.woodCount++;
    this._redrawStock();
    const flyMesh = createItemMesh('firewood');
    flyingItems.spawnArc({
      mesh: flyMesh,
      startPos,
      getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 1.15, 0)),
      duration: 0.24,
      arcHeight: 1.1,
      onArrive: () => {
        particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff9f43, 5, 2.2);
      },
    });
    return true;
  }

  acceptMeatFromConveyor(startPos, flyingItems, particles) {
    if (!this.needsMeat()) return false;
    this.meatCount++;
    this._redrawStock();
    const flyMesh = createItemMesh('grilledMeat');
    flyingItems.spawnArc({
      mesh: flyMesh,
      startPos,
      getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 1.15, 0)),
      duration: 0.24,
      arcHeight: 1.1,
      onArrive: () => {
        particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xf87171, 5, 2.2);
      },
    });
    return true;
  }

  takeReadySoupForConveyor() {
    for (let i = this.soupMeshes.length - 1; i >= 0; i--) {
      if (this.soupMeshes[i].mesh !== null) {
        const entry = this.soupMeshes.splice(i, 1)[0];
        const pos = entry.mesh.position.clone();
        this.scene.remove(entry.mesh);
        return pos;
      }
    }
    return null;
  }

  update(dt, player, flyingItems, particles, sound) {
    if (!this.unlocked) return;

    // 解放時のバウンス登場アニメ
    if (this.appearTime < 0.55) {
      this.appearTime += dt;
      const t = Math.min(this.appearTime / 0.55, 1);
      let s = 1;
      if (t < 0.55) {
        s = THREE.MathUtils.lerp(0.01, 1.2, t / 0.55);
      } else if (t < 0.8) {
        s = THREE.MathUtils.lerp(1.2, 0.93, (t - 0.55) / 0.25);
      } else {
        s = THREE.MathUtils.lerp(0.93, 1.0, (t - 0.8) / 0.2);
      }
      this.group.scale.setScalar(s);
    }

    // 炎の揺らめき
    const tNow = performance.now() * 0.012;
    this.flame.scale.set(1 + Math.sin(tNow) * 0.12, 1 + Math.cos(tNow * 1.4) * 0.18, 1 + Math.sin(tNow) * 0.12);

    // 自動化歯車インジケーターの回転
    if (this.autoGroup.visible) {
      this.autoGroup.rotation.z -= dt * (this.inAuto && this.outAuto ? 3.2 : 1.8);
      this.autoGroup.position.y = 3.0 + Math.sin(performance.now() * 0.005) * 0.08;
    }

    // 1) 主人公が加工済み薪または焼き肉を持ってIN枠にいる → 鍋へ放物線投入
    const pPos = player.getPosition();
    const inDist = Math.hypot(pPos.x - this.inPadPos.x, pPos.z - this.inPadPos.z);
    const canPutWood = player.getItemCount('firewood') > 0 && this.woodCount < this.maxWood;
    const canPutMeat = player.getItemCount('grilledMeat') > 0 && this.meatCount < this.maxMeat;
    if (inDist < this.padRadius && (canPutWood || canPutMeat)) {
      this.inTimer += dt;
      if (this.inTimer >= 0.15) {
        this.inTimer = 0;
        const chosenType = canPutWood && (!canPutMeat || this.woodCount <= this.meatCount) ? 'firewood' : 'grilledMeat';
        const popped = player.popItemOfType(chosenType);
        if (popped) {
          if (chosenType === 'firewood') this.woodCount++;
          else this.meatCount++;
          this._redrawStock();

          const flyMesh = createItemMesh(chosenType);
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: popped.worldPos,
            getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 1.15, 0)),
            duration: 0.26,
            arcHeight: 1.5,
            onArrive: () => {
              particles.spawnBurst(
                this.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
                chosenType === 'firewood' ? 0xff9f43 : 0xf87171,
                6,
                2.5
              );
              if (sound) sound.playDrop();
            },
          });
        }
      }
    } else {
      this.inTimer = 0.15;
    }

    // 2) 調理プロセス（主人公が作業枠にいる OR 雇った鍋スタッフがいる間だけ進む！）
    const workDist = Math.hypot(pPos.x - this.workPadPos.x, pPos.z - this.workPadPos.z);
    const hasOperator = this.hasWorker || workDist < this.workRadius;
    const canCook = this.woodCount > 0 && this.meatCount > 0 && this.soupMeshes.length < this.maxSoups;

    if (this.hasWorker) {
      this.workerMesh.position.y = canCook ? Math.abs(Math.sin(performance.now() * 0.015)) * 0.1 : 0;
    } else if (canCook) {
      const s = 1 + Math.sin(performance.now() * 0.008) * 0.06;
      this.workPad.scale.set(s, s, 1);
    } else {
      this.workPad.scale.set(1, 1, 1);
    }

    if (canCook && hasOperator) {
      this.cookProgress += dt / this.cookDuration;
      this.barFill.scale.x = Math.max(0.01, Math.min(1, this.cookProgress));

      this.steamTimer += dt;
      if (this.steamTimer >= 0.28) {
        this.steamTimer = 0;
        particles.spawnSteam(this.position.clone().add(new THREE.Vector3(0, 1.35, 0)));
      }

      if (this.cookProgress >= 1) {
        this.cookProgress = 0;
        this.woodCount--;
        this.meatCount--;
        this._redrawStock();
        this.barFill.scale.x = 0.001;

        const slotIdx = this.soupMeshes.length;
        const targetPos = this._getSoupSlotPos(slotIdx);
        const placeholder = { mesh: null };
        this.soupMeshes.push(placeholder);

        const flyMesh = createSoupMesh();
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: this.position.clone().add(new THREE.Vector3(0, 1.25, 0)),
          getEndPos: () => targetPos,
          duration: 0.28,
          arcHeight: 1.4,
          spin: false,
          onArrive: () => {
            const placed = createSoupMesh();
            placed.position.copy(targetPos);
            this.scene.add(placed);
            placeholder.mesh = placed;
            if (sound) sound.playSoupReady();
          },
        });
      }
    } else if (!canCook) {
      this.barFill.scale.x = 0.001;
    }

    // 3) 主人公がOUT枠の近くにいる → 完成スープを背中へ回収
    const outDist = Math.hypot(pPos.x - this.outPadPos.x, pPos.z - this.outPadPos.z);
    const readyIdx = this.soupMeshes.findIndex((s) => s.mesh !== null);
    if (outDist < this.padRadius && readyIdx !== -1 && player.canTakeItem('soup')) {
      this.outTimer += dt;
      if (this.outTimer >= 0.15) {
        this.outTimer = 0;
        // 一番上から取る
        let topIdx = -1;
        for (let i = this.soupMeshes.length - 1; i >= 0; i--) {
          if (this.soupMeshes[i].mesh !== null) {
            topIdx = i;
            break;
          }
        }
        if (topIdx !== -1) {
          const entry = this.soupMeshes.splice(topIdx, 1)[0];
          const startPos = entry.mesh.position.clone();
          this.scene.remove(entry.mesh);

          const flyMesh = createSoupMesh();
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos,
            getEndPos: () => player.getItemTopWorldPos(),
            duration: 0.22,
            arcHeight: 1.3,
            spin: false,
            onArrive: () => {
              player.pushItem('soup');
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
 * 3. 拡張枠（+$150 を踏んで2台目の鍋を解放）
 */
export class UnlockPad {
  constructor(scene, x, z, cost, onUnlock, icon = '🍲', initiallyVisible = true) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.totalCost = cost;
    this.remaining = cost;
    this.onUnlock = onUnlock;
    this.icon = icon;
    this.unlocked = false;
    this.visible = initiallyVisible;
    this.radius = 1.45;
    this.payTimer = 0;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.6),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false })
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(x, 0.03, z);
    this.mesh.visible = initiallyVisible;
    scene.add(this.mesh);

    this._redraw();
  }

  setVisible(val) {
    this.visible = val;
    this.mesh.visible = val && !this.unlocked;
  }

  _redraw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 外枠
    ctx.fillStyle = 'rgba(20, 40, 65, 0.45)';
    roundRect(ctx, 16, 16, w - 32, h - 32, 42);
    ctx.fill();

    // 進捗バー（左から緑に満ちる）
    const progress = 1 - this.remaining / this.totalCost;
    if (progress > 0) {
      ctx.save();
      roundRect(ctx, 22, 22, w - 44, h - 44, 36);
      ctx.clip();
      ctx.fillStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.fillRect(22, 22, (w - 44) * progress, h - 44);
      ctx.restore();
    }

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 16;
    roundRect(ctx, 16, 16, w - 32, h - 32, 42);
    ctx.stroke();

    // アイコンと残額
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.icon, w / 2, 118);

    ctx.font = '900 76px sans-serif';
    ctx.fillStyle = '#7dff8b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    const label = `+$${this.remaining}`;
    ctx.strokeText(label, w / 2, 232);
    ctx.fillText(label, w / 2, 232);

    this.texture.needsUpdate = true;
  }

  update(dt, player, gameState, flyingItems, sound) {
    if (this.unlocked || !this.visible) return;

    // ふわふわ光る演出
    const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.03;
    this.mesh.scale.set(pulse, pulse, 1);

    const dist = Math.hypot(player.getPosition().x - this.position.x, player.getPosition().z - this.position.z);
    if (dist < this.radius && gameState.money > 0 && this.remaining > 0) {
      this.payTimer += dt;
      if (this.payTimer >= 0.065) {
        this.payTimer = 0;
        const step = Math.min(10, this.remaining, gameState.money);
        if (step > 0) {
          gameState.spendMoney(step);
          this.remaining -= step;
          this._redraw();
          if (sound) sound.playPayTick();

          const flyMesh = createCashMesh();
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: player.getCashTopWorldPos(),
            getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
            duration: 0.22,
            arcHeight: 1.4,
            onArrive: () => {
              if (this.remaining <= 0 && !this.unlocked) {
                this.unlocked = true;
                this.scene.remove(this.mesh);
                if (this.onUnlock) this.onUnlock();
              }
            },
          });
        }
      }
    } else {
      this.payTimer = 0.065;
    }
  }
}

/**
 * 4. 販売カウンター＆お金ドロップエリア
 */
export class SalesCounter {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.servePadPos = new THREE.Vector3(x - 2.15, 0, z);
    this.serveRadius = 1.65;
    this.cashAreaPos = new THREE.Vector3(x - 2.15, 0, z + 5.6);

    // カウンター上に並べておける商品ストック（薪・焼き肉・スープの3種対応・無制限！）
    this.counterItems = []; // { type, mesh, ready }
    this.maxCounterItems = Infinity;
    this.placeTimer = 0.14;

    this.cashPiles = []; // { mesh, value, ready }
    this.jackpotTier = 0;
    this.hasCashier = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this._buildCounterModel();
  }

  _buildCounterModel() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c5a2d, roughness: 0.8 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xf1d3a8, roughness: 0.7 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c361a, roughness: 0.85 });

    // 大型オープンカウンター本体（幅・奥行きともデカく豪華に！）
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 8.2), woodMat);
    base.position.y = 0.525;
    base.castShadow = true;
    base.receiveShadow = true;
    this.group.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 8.4), topMat);
    top.position.y = 1.1;
    top.castShadow = true;
    this.group.add(top);

    // 両端のランタン付き木製ポール
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (const pz of [-4.0, 4.0]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.4, 6), poleMat);
      pole.position.set(0, 1.2, pz);
      pole.castShadow = true;
      this.group.add(pole);

      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32), lanternMat);
      lantern.position.set(0, 2.45, pz);
      this.group.add(lantern);
    }

    // 主人公の接客・レジ立ち位置枠（中央の広い通路に配置）
    const servePad = createFloorPad({ width: 2.1, depth: 2.3, icon: '🛒💵', borderColor: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.25)' });
    servePad.position.set(-2.15, 0.025, 0);
    this.group.add(servePad);

    // 雇ったレジ係スタッフの3Dモデル
    this.cashierMesh = createStaffMesh(0x10b981);
    this.cashierMesh.position.set(-1.45, 0, 0);
    this.cashierMesh.rotation.y = Math.PI / 2;
    this.cashierMesh.visible = false;
    this.group.add(this.cashierMesh);

    // お金エリアの床枠
    const cashPad = createFloorPad({ width: 2.4, depth: 2.2, icon: '💵', borderColor: '#4ade80', bgColor: 'rgba(74, 222, 128, 0.18)' });
    cashPad.position.set(-2.15, 0.025, 5.6);
    this.group.add(cashPad);
  }

  hireCashier(particles) {
    this.hasCashier = true;
    this.cashierMesh.visible = true;
    particles.spawnBurst(this.servePadPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x10b981, 22, 5.5);
  }

  isCashierPresent(player) {
    if (this.hasCashier) return true;
    const pPos = player.getPosition();
    const dist = Math.hypot(pPos.x - this.servePadPos.x, pPos.z - this.servePadPos.z);
    return dist < this.serveRadius + 0.35;
  }

  getObstacle() {
    return { x: this.position.x, z: this.position.z, r: 1.55 };
  }

  getCustomerSpot(queueIndex) {
    return new THREE.Vector3(this.position.x + 1.85 + queueIndex * 1.15, 0, this.position.z + queueIndex * 0.15);
  }

  dropCash(amount, startPos, flyingItems) {
    // 1束 = $5 で見栄え良く大量に積む
    const billValue = 5;
    const count = Math.max(1, Math.round(amount / billValue));

    for (let i = 0; i < count; i++) {
      const idx = this.cashPiles.length;
      const col = idx % 3;
      const row = Math.floor(idx / 3) % 3;
      const layer = Math.floor(idx / 9);

      const targetPos = new THREE.Vector3(
        this.cashAreaPos.x + (col - 1) * 0.52,
        0.07 + layer * 0.12,
        this.cashAreaPos.z + (row - 1) * 0.36
      );

      const entry = { mesh: null, pos: targetPos, value: billValue, ready: false };
      this.cashPiles.push(entry);

      const flyMesh = createCashMesh();
      flyingItems.spawnArc({
        mesh: flyMesh,
        startPos: startPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
        getEndPos: () => targetPos,
        duration: 0.26 + i * 0.04,
        arcHeight: 1.6 + (i % 3) * 0.2,
        onArrive: () => {
          const placed = createCashMesh();
          placed.position.copy(targetPos);
          placed.rotation.y = (Math.random() - 0.5) * 0.25;
          this.scene.add(placed);
          entry.mesh = placed;
          entry.ready = true;
          // 溜まった合計金額に応じて刺激音ティアを段階アップ
          const total = this.cashPiles.reduce((sum, c) => sum + (c.ready ? c.value : 0), 0);
          const tier = total >= 10000 ? 3 : total >= 1000 ? 2 : total >= 60 ? 1 : 0;
          if (tier > this.jackpotTier) this.jackpotTier = tier;
        },
      });
    }
  }

  _getCounterSlotPosByType(type, typeIdx) {
    // 大型カウンター天板に2列×ゆったり3区画で綺麗に積み上げる
    const colX = (typeIdx % 2 === 0 ? -0.42 : 0.42);
    const subIdx = Math.floor(typeIdx / 2);
    if (type === 'grilledMeat') {
      const col = subIdx % 3;
      const layer = Math.floor(subIdx / 3);
      return new THREE.Vector3(this.position.x + colX, 1.19 + layer * 0.21, this.position.z - 3.3 + col * 0.68);
    }
    if (type === 'firewood') {
      const col = subIdx % 3;
      const layer = Math.floor(subIdx / 3);
      return new THREE.Vector3(this.position.x + colX, 1.19 + layer * 0.24, this.position.z + 1.9 + col * 0.68);
    }
    // soup
    const col = subIdx % 4;
    const layer = Math.floor(subIdx / 4);
    return new THREE.Vector3(this.position.x + colX, 1.19 + layer * 0.25, this.position.z - 1.0 + col * 0.68);
  }

  getItemCountByType(type) {
    let count = 0;
    for (const s of this.counterItems) {
      if (s.type === type) count++;
    }
    return count;
  }

  _relayoutType(type) {
    let idx = 0;
    for (const s of this.counterItems) {
      if (s.type === type) {
        if (s.mesh) {
          s.mesh.position.copy(this._getCounterSlotPosByType(type, idx));
        }
        idx++;
      }
    }
  }

  hasReadyItemOfType(type) {
    return this.counterItems.some((s) => s.ready && s.type === type);
  }

  takeReadyItemOfType(type) {
    for (let i = this.counterItems.length - 1; i >= 0; i--) {
      if (this.counterItems[i].ready && this.counterItems[i].type === type) {
        const entry = this.counterItems.splice(i, 1)[0];
        const pos = entry.mesh.position.clone();
        this.scene.remove(entry.mesh);
        this._relayoutType(type);
        return pos;
      }
    }
    return null;
  }

  canAcceptItem() {
    return this.counterItems.length < this.maxCounterItems;
  }

  acceptItemFromConveyor(type, startPos, flyingItems) {
    if (!this.canAcceptItem()) return false;
    const typeIdx = this.getItemCountByType(type);
    const targetPos = this._getCounterSlotPosByType(type, typeIdx);
    const entry = { type, mesh: null, ready: false };
    this.counterItems.push(entry);

    const flyMesh = createItemMesh(type);
    flyingItems.spawnArc({
      mesh: flyMesh,
      startPos,
      getEndPos: () => targetPos,
      duration: 0.24,
      arcHeight: 0.9,
      spin: false,
      onArrive: () => {
        const placed = createItemMesh(type);
        placed.position.copy(targetPos);
        this.scene.add(placed);
        entry.mesh = placed;
        entry.ready = true;
        this._relayoutType(type);
      },
    });
    return true;
  }

  hasCash() {
    return this.cashPiles.some((c) => c.ready);
  }

  update(dt, player, gameState, flyingItems, particles, sound) {
    const pPos = player.getPosition();

    // 1) 主人公がカウンターの枠にいる → 薪・焼き肉・スープを並べる
    const distServe = Math.hypot(pPos.x - this.servePadPos.x, pPos.z - this.servePadPos.z);
    const sellableTypes = ['soup', 'grilledMeat', 'firewood'];
    const nextType = sellableTypes.find((t) => player.getItemCount(t) > 0);
    if (distServe < this.serveRadius && nextType && this.canAcceptItem()) {
      this.placeTimer += dt;
      if (this.placeTimer >= 0.14) {
        this.placeTimer = 0;
        const popped = player.popItemOfType(nextType);
        if (popped) {
          const typeIdx = this.getItemCountByType(nextType);
          const targetPos = this._getCounterSlotPosByType(nextType, typeIdx);
          const entry = { type: nextType, mesh: null, ready: false };
          this.counterItems.push(entry);

          const flyMesh = createItemMesh(nextType);
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: popped.worldPos,
            getEndPos: () => targetPos,
            duration: 0.22,
            arcHeight: 1.2,
            spin: false,
            onArrive: () => {
              const placed = createItemMesh(nextType);
              placed.position.copy(targetPos);
              this.scene.add(placed);
              entry.mesh = placed;
              entry.ready = true;
              this._relayoutType(nextType);
              if (sound) sound.playDrop();
            },
          });
        }
      }
    } else {
      this.placeTimer = 0.14;
    }

    // 2) お金の上を歩くと吸い込まれるように回収
    for (let i = this.cashPiles.length - 1; i >= 0; i--) {
      const pile = this.cashPiles[i];
      if (!pile.ready) continue;
      const dist = Math.hypot(pPos.x - pile.pos.x, pPos.z - pile.pos.z);
      if (dist < 1.65) {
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
            const burstColor = tier >= 3 ? 0xf472b6 : tier >= 2 ? 0xf59e0b : tier === 1 ? 0xfacc15 : combo >= 4 ? 0xfef08a : 0x4ade80;
            const burstCount = tier >= 3 ? 16 : tier >= 2 ? 12 : tier === 1 ? 9 : 5;
            particles.spawnBurst(curPos.clone().add(new THREE.Vector3(0, 1.1, 0)), burstColor, burstCount, tier >= 2 ? 4.2 : 2.8);
            if (tier >= 1 || combo % 2 === 0) {
              particles.spawnRing(curPos, burstColor);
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

/**
 * 5. ベルトコンベア（自動運搬）
 */
export class ConveyorBelt {
  constructor(scene, { startPos, endPos, itemType, speed = 2.4, interval = 0.85, tryTakeSource, canAcceptDest, deliverDest }) {
    this.scene = scene;
    this.startPos = startPos.clone();
    this.endPos = endPos.clone();
    this.itemType = itemType;
    this.speed = speed;
    this.interval = interval;
    this.tryTakeSource = tryTakeSource;
    this.canAcceptDest = canAcceptDest;
    this.deliverDest = deliverDest;

    this.unlocked = false;
    this.appearTime = 0;
    this.spawnTimer = 0;
    this.carried = []; // { mesh, progress }

    this.length = this.startPos.distanceTo(this.endPos);
    this.midPos = new THREE.Vector3().addVectors(this.startPos, this.endPos).multiplyScalar(0.5);
    this.angle = Math.atan2(this.endPos.x - this.startPos.x, this.endPos.z - this.startPos.z);

    this.group = new THREE.Group();
    this.group.position.set(this.midPos.x, 0, this.midPos.z);
    this.group.rotation.y = this.angle;
    this.group.visible = false;
    scene.add(this.group);

    this._buildBeltModel();
  }

  _buildBeltModel() {
    // 動く矢印ベルトテクスチャ
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 128, 16);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(64, 96);
    ctx.lineTo(24, 48);
    ctx.lineTo(44, 48);
    ctx.lineTo(64, 72);
    ctx.lineTo(84, 48);
    ctx.lineTo(104, 48);
    ctx.closePath();
    ctx.fill();

    this.beltTex = new THREE.CanvasTexture(canvas);
    this.beltTex.colorSpace = THREE.SRGBColorSpace;
    this.beltTex.wrapS = THREE.RepeatWrapping;
    this.beltTex.wrapT = THREE.RepeatWrapping;
    this.beltTex.repeat.set(1, Math.max(2, Math.round(this.length * 1.4)));

    const beltMat = new THREE.MeshStandardMaterial({ map: this.beltTex, roughness: 0.7 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.25 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });

    // ベルト本体（長さ方向が +Z）
    const beltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, this.length), beltMat);
    beltMesh.position.y = 0.42;
    beltMesh.castShadow = true;
    beltMesh.receiveShadow = true;
    this.group.add(beltMesh);

    // 両サイドの黄色いフレーム
    for (const sx of [-0.43, 0.43]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, this.length + 0.08), frameMat);
      rail.position.set(sx, 0.44, 0);
      rail.castShadow = true;
      this.group.add(rail);
    }

    // 支えの脚
    const legCount = Math.max(2, Math.ceil(this.length / 1.8));
    for (let i = 0; i < legCount; i++) {
      const t = legCount === 1 ? 0 : i / (legCount - 1) - 0.5;
      const lz = t * (this.length - 0.4);
      for (const sx of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.1), legMat);
        leg.position.set(sx, 0.19, lz);
        leg.castShadow = true;
        this.group.add(leg);
      }
    }
  }

  hireWorker(particles) {
    this.hasWorker = true;
    this.workerMesh.visible = true;
    this.workPad.visible = false;
    particles.spawnBurst(this.workPadPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xf59e0b, 22, 5.5);
  }

  hasCookableIngredients() {
    return this.unlocked && this.woodCount > 0 && this.meatCount > 0;
  }

  unlockWithBounce(particles) {
    this.unlocked = true;
    this.group.visible = true;
    this.appearTime = 0;
    this.group.scale.setScalar(0.01);
    particles.spawnBurst(this.midPos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xfacc15, 28, 6.5);
    particles.spawnBurst(this.midPos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0x38bdf8, 18, 5.0);
  }

  update(dt, flyingItems, particles) {
    if (!this.unlocked) return;

    // 解放時のバウンス登場
    if (this.appearTime < 0.5) {
      this.appearTime += dt;
      const t = Math.min(this.appearTime / 0.5, 1);
      const s = t < 0.6 ? THREE.MathUtils.lerp(0.01, 1.16, t / 0.6) : THREE.MathUtils.lerp(1.16, 1.0, (t - 0.6) / 0.4);
      this.group.scale.setScalar(s);
    }

    // ベルトの矢印をスクロール
    this.beltTex.offset.y -= dt * (this.speed * 0.75);

    // 供給元からアイテムを取り出してベルトに載せる
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.interval && this.carried.length < 4) {
      // 入口付近に他のアイテムが詰まっていなければ載せる
      const entryBusy = this.carried.some((c) => c.progress < 0.25);
      if (!entryBusy && this.canAcceptDest()) {
        const src = this.tryTakeSource();
        if (src) {
          this.spawnTimer = 0;
          const actualType = src.type || this.itemType;
          const mesh = createItemMesh(actualType);
          mesh.position.set(this.startPos.x, 0.56, this.startPos.z);
          this.scene.add(mesh);
          this.carried.push({ mesh, type: actualType, progress: 0 });
        }
      }
    }

    // ベルト上のアイテムを運搬
    const step = (this.speed * dt) / Math.max(0.5, this.length);
    for (let i = this.carried.length - 1; i >= 0; i--) {
      const c = this.carried[i];
      if (c.progress < 1) {
        c.progress = Math.min(1, c.progress + step);
      }

      const px = THREE.MathUtils.lerp(this.startPos.x, this.endPos.x, c.progress);
      const pz = THREE.MathUtils.lerp(this.startPos.z, this.endPos.z, c.progress);
      c.mesh.position.set(px, 0.56, pz);
      c.mesh.rotation.y = this.angle;

      // 終端に到着したら受け入れ先へ投入
      if (c.progress >= 1 && this.canAcceptDest()) {
        const dropPos = c.mesh.position.clone();
        const deliveredType = c.type;
        this.scene.remove(c.mesh);
        this.carried.splice(i, 1);
        this.deliverDest(dropPos, flyingItems, particles, deliveredType);
      }
    }
  }
}

/**
 * 6. 繰り返しレベルアップできるアップグレード枠（速度UPなど）
 */
export class UpgradePad {
  constructor(scene, { x, z, icon, baseCost = 100, costScale = 1.8, maxLevel = 5, initiallyVisible = true, onUpgrade }) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.icon = icon;
    this.level = 1;
    this.maxLevel = maxLevel;
    this.costScale = costScale;
    this.totalCost = baseCost;
    this.remaining = baseCost;
    this.visible = initiallyVisible;
    this.onUpgrade = onUpgrade;
    this.radius = 1.45;
    this.payTimer = 0.065;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.6),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false })
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(x, 0.03, z);
    this.mesh.visible = initiallyVisible;
    scene.add(this.mesh);

    this._redraw();
  }

  setVisible(val) {
    this.visible = val;
    this.mesh.visible = val;
  }

  _redraw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const isMax = this.level >= this.maxLevel;
    ctx.fillStyle = isMax ? 'rgba(234, 179, 8, 0.5)' : 'rgba(30, 58, 138, 0.55)';
    roundRect(ctx, 16, 16, w - 32, h - 32, 42);
    ctx.fill();

    if (!isMax) {
      const progress = 1 - this.remaining / this.totalCost;
      if (progress > 0) {
        ctx.save();
        roundRect(ctx, 22, 22, w - 44, h - 44, 36);
        ctx.clip();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.fillRect(22, 22, (w - 44) * progress, h - 44);
        ctx.restore();
      }
    }

    ctx.strokeStyle = isMax ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 16;
    roundRect(ctx, 16, 16, w - 32, h - 32, 42);
    ctx.stroke();

    ctx.font = 'bold 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${this.icon} Lv.${this.level}`, w / 2, 114);

    ctx.font = '900 72px sans-serif';
    ctx.fillStyle = isMax ? '#fde047' : '#7dff8b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    const label = isMax ? 'MAX' : `+$${this.remaining}`;
    ctx.strokeText(label, w / 2, 228);
    ctx.fillText(label, w / 2, 228);

    this.texture.needsUpdate = true;
  }

  update(dt, player, gameState, flyingItems, sound) {
    if (!this.visible || this.level >= this.maxLevel) return;

    const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.03;
    this.mesh.scale.set(pulse, pulse, 1);

    const dist = Math.hypot(player.getPosition().x - this.position.x, player.getPosition().z - this.position.z);
    if (dist < this.radius && gameState.money > 0 && this.remaining > 0) {
      this.payTimer += dt;
      if (this.payTimer >= 0.06) {
        this.payTimer = 0;
        const step = Math.min(Math.max(10, Math.ceil(this.totalCost / 20)), this.remaining, gameState.money);
        if (step > 0) {
          gameState.spendMoney(step);
          this.remaining -= step;
          this._redraw();
          if (sound) sound.playPayTick();

          const flyMesh = createCashMesh();
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: player.getCashTopWorldPos(),
            getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
            duration: 0.2,
            arcHeight: 1.3,
            onArrive: () => {
              if (this.remaining <= 0 && this.level < this.maxLevel) {
                this.level++;
                this.totalCost = Math.round((this.totalCost * this.costScale) / 10) * 10;
                this.remaining = this.level >= this.maxLevel ? 0 : this.totalCost;
                this._redraw();
                if (this.onUpgrade) this.onUpgrade(this.level);
              }
            },
          });
        }
      }
    } else {
      this.payTimer = 0.06;
    }
  }
}
