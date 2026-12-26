import * as THREE from 'three';
import { createItemMesh } from './items.js';

function createPad({ width = 1.9, depth = 1.9, icon = '', borderColor = '#ffffff', bgColor = 'rgba(255,255,255,0.24)' }) {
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
    ctx.font = 'bold 92px sans-serif';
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
 * 1. 森の伐採エリア（木を切って原木を採取）
 */
export class ForestGatherStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.padPos = new THREE.Vector3(x + 1.55, 0, z);
    this.padRadius = 1.45;
    this.gatherInterval = 0.26;
    this.timer = 0.26;
    this.shakeTime = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this.treesGroup = new THREE.Group();
    this.group.add(this.treesGroup);

    const offsets = [
      [-0.5, -0.75, 0.95],
      [0.2, 0.7, 0.85],
      [-0.7, 0.35, 1.05],
    ];
    for (const [ox, oz, s] of offsets) {
      const tree = this._createTree();
      tree.position.set(ox, 0, oz);
      tree.scale.setScalar(s);
      this.treesGroup.add(tree);
    }

    const pad = createPad({ width: 1.9, depth: 2.1, icon: '🌲', borderColor: '#4ade80', bgColor: 'rgba(74, 222, 128, 0.22)' });
    pad.position.set(1.55, 0.025, 0);
    this.group.add(pad);
  }

  _createTree() {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 0.9, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 })
    );
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    g.add(trunk);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x228b57, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    for (const [y, r, h] of [[1.2, 0.95, 1.2], [1.95, 0.72, 1.0], [2.55, 0.48, 0.85]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), leafMat);
      cone.position.y = y;
      cone.castShadow = true;
      g.add(cone);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.68, h * 0.45, 7), snowMat);
      cap.position.y = y + h * 0.28;
      g.add(cap);
    }
    return g;
  }

  getObstacle() {
    return { x: this.position.x - 0.25, z: this.position.z, r: 1.15 };
  }

  update(dt, player, flyingItems, particles, sound) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      this.treesGroup.rotation.z = Math.sin(this.shakeTime * 45) * 0.09;
    } else {
      this.treesGroup.rotation.z = 0;
    }

    const pPos = player.getPosition();
    const dist = Math.hypot(pPos.x - this.padPos.x, pPos.z - this.padPos.z);
    if (dist < this.padRadius && player.canTakeItem('log')) {
      this.timer += dt;
      if (this.timer >= this.gatherInterval) {
        this.timer = 0;
        this.shakeTime = 0.2;
        const start = this.position.clone().add(new THREE.Vector3(0, 1.1, 0));
        particles.spawnBurst(start, 0x86efac, 5, 2.5);
        const flyMesh = createItemMesh('log');
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: start,
          getEndPos: () => player.getItemTopWorldPos(),
          duration: 0.26,
          arcHeight: 1.5,
          onArrive: () => {
            player.pushItem('log');
            if (sound) sound.playPickup();
          },
        });
      }
    } else {
      this.timer = this.gatherInterval;
    }
  }
}

/**
 * 2. 雪原の生肉採取エリア（狩猟ポイント／凍ったお肉）
 */
export class RawMeatGatherStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.padPos = new THREE.Vector3(x + 1.55, 0, z);
    this.padRadius = 1.45;
    this.gatherInterval = 0.26;
    this.timer = 0.26;
    this.bounceTime = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this.pileGroup = new THREE.Group();
    this.group.add(this.pileGroup);

    // 氷の岩土台
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xbbe8ff, roughness: 0.35, metalness: 0.1 });
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.55, 7), iceMat);
    rock.position.y = 0.275;
    rock.castShadow = true;
    rock.receiveShadow = true;
    this.pileGroup.add(rock);

    // 生肉ブロックの山
    for (let i = 0; i < 5; i++) {
      const m = createItemMesh('meat');
      m.scale.setScalar(1.25);
      const a = (i / 5) * Math.PI * 2;
      m.position.set(Math.cos(a) * 0.42, 0.58 + (i % 2) * 0.16, Math.sin(a) * 0.42);
      m.rotation.y = a;
      this.pileGroup.add(m);
    }

    const pad = createPad({ width: 1.9, depth: 2.1, icon: '🍖', borderColor: '#f87171', bgColor: 'rgba(248, 113, 113, 0.22)' });
    pad.position.set(1.55, 0.025, 0);
    this.group.add(pad);
  }

  getObstacle() {
    return { x: this.position.x, z: this.position.z, r: 1.1 };
  }

  update(dt, player, flyingItems, particles, sound) {
    if (this.bounceTime > 0) {
      this.bounceTime = Math.max(0, this.bounceTime - dt);
      const s = 1 + Math.sin((this.bounceTime / 0.18) * Math.PI) * 0.08;
      this.pileGroup.scale.set(s, 1 / s, s);
    } else {
      this.pileGroup.scale.setScalar(1);
    }

    const pPos = player.getPosition();
    const dist = Math.hypot(pPos.x - this.padPos.x, pPos.z - this.padPos.z);
    if (dist < this.padRadius && player.canTakeItem('meat')) {
      this.timer += dt;
      if (this.timer >= this.gatherInterval) {
        this.timer = 0;
        this.bounceTime = 0.18;
        const start = this.position.clone().add(new THREE.Vector3(0, 0.9, 0));
        particles.spawnBurst(start, 0xfca5a5, 5, 2.2);
        const flyMesh = createItemMesh('meat');
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: start,
          getEndPos: () => player.getItemTopWorldPos(),
          duration: 0.26,
          arcHeight: 1.4,
          onArrive: () => {
            player.pushItem('meat');
            if (sound) sound.playPickup();
          },
        });
      }
    } else {
      this.timer = this.gatherInterval;
    }
  }
}

/**
 * 雇える可愛い防寒着スタッフの3Dモデル
 */
export function createStaffMesh(coatColor = 0x0ea5e9) {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.7 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });

  const body = new THREE.Group();
  group.add(body);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.72, 8), coatMat);
  torso.position.y = 0.68;
  torso.castShadow = true;
  body.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 6, 10), furMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.04;
  body.add(collar);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.24), pantsMat);
  legs.position.y = 0.18;
  legs.castShadow = true;
  body.add(legs);

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.31, 1), skinMat);
  head.position.y = 1.32;
  head.castShadow = true;
  body.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.038, 6, 6);
  const le = new THREE.Mesh(eyeGeo, eyeMat);
  le.position.set(-0.1, 1.34, 0.26);
  const re = new THREE.Mesh(eyeGeo, eyeMat);
  re.position.set(0.1, 1.34, 0.26);
  body.add(le, re);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.22, 8), coatMat);
  cap.position.y = 1.56;
  cap.castShadow = true;
  body.add(cap);

  return group;
}

/**
 * 3. 加工台（薪割り台・肉焼きグリル）＋ 加工前置き場 ＋ 作業枠（人が居ないと加工できない）
 */
export class ProcessingStation {
  constructor(scene, { x, z, inputType, outputType, inIcon, outIcon, accentColor = 0xf59e0b, duration = 1.35, workerColor = 0x0ea5e9 }) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.inputType = inputType;
    this.outputType = outputType;
    this.inIcon = inIcon;
    this.duration = duration;

    // 左側：加工前の材料を最大12個まで置いておけるストック置き場
    this.inPadPos = new THREE.Vector3(x - 1.65, 0, z);
    // 右側：加工済みアイテムの完成置き場（無制限）
    this.outPadPos = new THREE.Vector3(x + 1.65, 0, z);
    // 手前：作業枠（主人公か雇ったスタッフが居ないと加工が進まない）
    this.workPadPos = new THREE.Vector3(x, 0, z + 1.5);
    this.padRadius = 1.3;
    this.workRadius = 1.45;

    this.hasWorker = false;
    this.inItems = [];  // { mesh, ready } 加工前パレットも無制限に置いておける！
    this.maxInItems = Infinity;
    this.outItems = []; // { mesh, ready } 加工後の置ける量も無制限！
    this.maxOutItems = Infinity;

    this.processing = false;
    this.progress = 0;
    this.inTimer = 0.14;
    this.outTimer = 0.14;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    this._buildModel(inIcon, outIcon, accentColor, workerColor);
  }

  _buildModel(inIcon, outIcon, accentColor, workerColor) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 });

    // 作業台本体
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 1.25), baseMat);
    base.position.y = 0.425;
    base.castShadow = true;
    base.receiveShadow = true;
    this.group.add(base);

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 1.36), topMat);
    top.position.y = 0.9;
    top.castShadow = true;
    this.group.add(top);

    // 動くカッター／薪割りヘッド
    this.cutter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.86), accentMat);
    this.cutter.position.set(0, 1.25, 0);
    this.cutter.castShadow = true;
    this.group.add(this.cutter);

    // 加工ゲージ
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.16), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    barBg.position.set(0, 1.9, 0);
    barBg.rotation.x = -0.5;
    this.group.add(barBg);

    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(1.07, 0.11), new THREE.MeshBasicMaterial({ color: accentColor }));
    this.barFill.position.set(0, 1.9, 0.02);
    this.barFill.rotation.x = -0.5;
    this.barFill.scale.x = 0.001;
    this.group.add(this.barFill);

    // 左：加工前の材料置き場パレット
    const inPad = createPad({ width: 1.65, depth: 1.65, icon: inIcon, borderColor: '#ffffff', bgColor: 'rgba(255,255,255,0.22)' });
    inPad.position.set(-1.65, 0.025, 0);
    this.group.add(inPad);

    const inPallet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.15), baseMat);
    inPallet.position.set(-1.65, 0.11, 0);
    inPallet.receiveShadow = true;
    this.group.add(inPallet);

    // 右：加工後の完成置き場パレット
    const outPad = createPad({ width: 1.65, depth: 1.65, icon: outIcon, borderColor: '#fbbf24', bgColor: 'rgba(251, 191, 36, 0.22)' });
    outPad.position.set(1.65, 0.025, 0);
    this.group.add(outPad);

    const outPallet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.15), baseMat);
    outPallet.position.set(1.65, 0.11, 0);
    outPallet.receiveShadow = true;
    this.group.add(outPallet);

    // 手前：作業枠（主人公が立つと加工が進む）
    this.workPad = createPad({ width: 1.55, depth: 1.45, icon: '👷', borderColor: '#38bdf8', bgColor: 'rgba(56, 189, 248, 0.22)' });
    this.workPad.position.set(0, 0.025, 1.5);
    this.group.add(this.workPad);

    // 雇ったスタッフの3Dモデル（雇用すると出現）
    this.workerMesh = createStaffMesh(workerColor);
    this.workerMesh.position.set(0, 0, 1.35);
    this.workerMesh.rotation.y = Math.PI; // 加工台の方を向く
    this.workerMesh.visible = false;
    this.group.add(this.workerMesh);

    // 頭上の在庫数パネル（加工前パレットの 現在/最大）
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

  hireWorker(particles) {
    this.hasWorker = true;
    this.workerMesh.visible = true;
    this.workPad.visible = false;
    particles.spawnBurst(this.workPadPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x38bdf8, 22, 5.5);
  }

  hasPendingInput() {
    return this.inItems.some((it) => it.ready);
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
    ctx.fillStyle = this.inItems.length > 0 ? '#fde047' : '#94a3b8';
    ctx.fillText(`${this.inIcon} ${this.inItems.length}`, 110, 40);
    this.stockTex.needsUpdate = true;
  }

  getObstacle() {
    return { x: this.position.x, z: this.position.z, r: 0.95 };
  }

  _getInSlotPos(idx) {
    const col = idx % 2;
    const row = Math.floor(idx / 2) % 2;
    const layer = Math.floor(idx / 4);
    return new THREE.Vector3(
      this.inPadPos.x + (col === 0 ? -0.28 : 0.28),
      0.26 + layer * 0.22,
      this.inPadPos.z + (row === 0 ? -0.26 : 0.26)
    );
  }

  _getOutSlotPos(idx) {
    // 2×2の4列で上へいくらでも綺麗に積み上がる
    const col = idx % 2;
    const row = Math.floor(idx / 2) % 2;
    const layer = Math.floor(idx / 4);
    return new THREE.Vector3(
      this.outPadPos.x + (col === 0 ? -0.28 : 0.28),
      0.26 + layer * 0.22,
      this.outPadPos.z + (row === 0 ? -0.26 : 0.26)
    );
  }

  needsInput() {
    // 自動コンベアの積みすぎによる処理落ち防止（手動投入は無制限）
    return this.inItems.length < 12;
  }

  acceptInputFromConveyor(startPos, flyingItems) {
    if (!this.needsInput()) return false;
    const slotPos = this._getInSlotPos(this.inItems.length);
    const entry = { mesh: null, ready: false };
    this.inItems.push(entry);
    this._redrawStock();

    const flyMesh = createItemMesh(this.inputType);
    flyingItems.spawnArc({
      mesh: flyMesh,
      startPos,
      getEndPos: () => slotPos,
      duration: 0.22,
      arcHeight: 1.0,
      onArrive: () => {
        const placed = createItemMesh(this.inputType);
        placed.position.copy(slotPos);
        this.scene.add(placed);
        entry.mesh = placed;
        entry.ready = true;
      },
    });
    return true;
  }

  hasReadyOutput() {
    return this.outItems.some((it) => it.ready);
  }

  takeReadyOutputForConveyor() {
    for (let i = this.outItems.length - 1; i >= 0; i--) {
      if (this.outItems[i].ready) {
        const entry = this.outItems.splice(i, 1)[0];
        const pos = entry.mesh.position.clone();
        this.scene.remove(entry.mesh);
        return pos;
      }
    }
    return null;
  }

  update(dt, player, flyingItems, particles, sound) {
    const pPos = player.getPosition();

    // 1) 主人公が材料を持って加工前パレットにいる → 山積みにして置いておける
    const inDist = Math.hypot(pPos.x - this.inPadPos.x, pPos.z - this.inPadPos.z);
    if (inDist < this.padRadius && player.getItemCount(this.inputType) > 0 && this.inItems.length < this.maxInItems) {
      this.inTimer += dt;
      if (this.inTimer >= 0.14) {
        this.inTimer = 0;
        const popped = player.popItemOfType(this.inputType);
        if (popped) {
          const slotPos = this._getInSlotPos(this.inItems.length);
          const entry = { mesh: null, ready: false };
          this.inItems.push(entry);
          this._redrawStock();

          const flyMesh = createItemMesh(this.inputType);
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: popped.worldPos,
            getEndPos: () => slotPos,
            duration: 0.22,
            arcHeight: 1.2,
            onArrive: () => {
              const placed = createItemMesh(this.inputType);
              placed.position.copy(slotPos);
              this.scene.add(placed);
              entry.mesh = placed;
              entry.ready = true;
              if (sound) sound.playDrop();
            },
          });
        }
      }
    } else {
      this.inTimer = 0.14;
    }

    // 2) 人（主人公が作業枠にいる OR 雇ったスタッフがいる）が居るときだけ加工が進む！
    const workDist = Math.hypot(pPos.x - this.workPadPos.x, pPos.z - this.workPadPos.z);
    const hasOperator = this.hasWorker || workDist < this.workRadius;

    if (this.hasWorker) {
      // スタッフの作業アニメーション
      this.workerMesh.position.y = this.processing ? Math.abs(Math.sin(performance.now() * 0.015)) * 0.1 : 0;
    } else if (this.hasPendingInput()) {
      // 材料があるのに人がいないときは作業枠を少し脈打たせる
      const s = 1 + Math.sin(performance.now() * 0.008) * 0.06;
      this.workPad.scale.set(s, s, 1);
    } else {
      this.workPad.scale.set(1, 1, 1);
    }

    if (hasOperator && !this.processing && this.outItems.length < this.maxOutItems) {
      let readyIdx = -1;
      for (let i = this.inItems.length - 1; i >= 0; i--) {
        if (this.inItems[i].ready) {
          readyIdx = i;
          break;
        }
      }
      if (readyIdx !== -1) {
        const entry = this.inItems.splice(readyIdx, 1)[0];
        this._redrawStock();
        const startPos = entry.mesh.position.clone();
        this.scene.remove(entry.mesh);
        this.processing = true;
        this.progress = 0;

        const flyMesh = createItemMesh(this.inputType);
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos,
          getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
          duration: 0.2,
          arcHeight: 0.8,
        });
      }
    }

    if (this.processing && hasOperator) {
      this.progress += dt / this.duration;
      this.barFill.scale.x = Math.max(0.01, Math.min(1, this.progress));
      this.cutter.position.y = 1.15 + Math.abs(Math.sin(performance.now() * 0.018)) * 0.28;

      if (this.progress >= 1) {
        this.processing = false;
        this.progress = 0;
        this.barFill.scale.x = 0.001;
        this.cutter.position.y = 1.25;

        const outPos = this._getOutSlotPos(this.outItems.length);
        const outEntry = { mesh: null, ready: false };
        this.outItems.push(outEntry);

        const flyMesh = createItemMesh(this.outputType);
        flyingItems.spawnArc({
          mesh: flyMesh,
          startPos: this.position.clone().add(new THREE.Vector3(0, 1.05, 0)),
          getEndPos: () => outPos,
          duration: 0.24,
          arcHeight: 1.1,
          spin: false,
          onArrive: () => {
            const placed = createItemMesh(this.outputType);
            placed.position.copy(outPos);
            this.scene.add(placed);
            outEntry.mesh = placed;
            outEntry.ready = true;
            particles.spawnBurst(outPos, 0xfef08a, 4, 2.0);
          },
        });
      }
    } else if (!this.processing) {
      this.barFill.scale.x = 0.001;
      this.cutter.position.y = 1.25;
    }

    // 3) 完成パレットから主人公が回収
    const outDist = Math.hypot(pPos.x - this.outPadPos.x, pPos.z - this.outPadPos.z);
    if (outDist < this.padRadius && this.hasReadyOutput() && player.canTakeItem(this.outputType)) {
      this.outTimer += dt;
      if (this.outTimer >= 0.14) {
        this.outTimer = 0;
        let topIdx = -1;
        for (let i = this.outItems.length - 1; i >= 0; i--) {
          if (this.outItems[i].ready) {
            topIdx = i;
            break;
          }
        }
        if (topIdx !== -1) {
          const entry = this.outItems.splice(topIdx, 1)[0];
          const startPos = entry.mesh.position.clone();
          this.scene.remove(entry.mesh);

          const flyMesh = createItemMesh(this.outputType);
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos,
            getEndPos: () => player.getItemTopWorldPos(),
            duration: 0.22,
            arcHeight: 1.3,
            spin: false,
            onArrive: () => {
              player.pushItem(this.outputType);
              if (sound) sound.playPickup();
            },
          });
        }
      }
    } else {
      this.outTimer = 0.14;
    }
  }
}

/**
 * 4. ゴミ箱（持っているものを捨ててリセットできる）
 */
export class TrashCanStation {
  constructor(scene, x, z) {
    this.scene = scene;
    this.position = new THREE.Vector3(x, 0, z);
    this.padRadius = 1.45;
    this.timer = 0.1;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    scene.add(this.group);

    const canMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.36, 0.85, 8), canMat);
    body.position.y = 0.425;
    body.castShadow = true;
    this.group.add(body);

    this.lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.12, 8), lidMat);
    this.lid.position.set(0, 0.9, 0);
    this.lid.castShadow = true;
    this.group.add(this.lid);

    const pad = createPad({ width: 2.1, depth: 2.1, icon: '🗑️', borderColor: '#ef4444', bgColor: 'rgba(239, 68, 68, 0.22)' });
    pad.position.set(0, 0.025, 0);
    this.group.add(pad);
  }

  getObstacle() {
    return { x: this.position.x, z: this.position.z, r: 0.55 };
  }

  update(dt, player, flyingItems, particles, sound) {
    const pPos = player.getPosition();
    const dist = Math.hypot(pPos.x - this.position.x, pPos.z - this.position.z);
    if (dist < this.padRadius && player.getItemCount() > 0) {
      this.lid.rotation.z = -0.55;
      this.lid.position.set(0.22, 1.08, 0);
      this.timer += dt;
      if (this.timer >= 0.1) {
        this.timer = 0;
        const popped = player.popAnyItem();
        if (popped) {
          const flyMesh = createItemMesh(popped.type);
          flyingItems.spawnArc({
            mesh: flyMesh,
            startPos: popped.worldPos,
            getEndPos: () => this.position.clone().add(new THREE.Vector3(0, 0.75, 0)),
            duration: 0.2,
            arcHeight: 1.1,
            onArrive: () => {
              particles.spawnBurst(this.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 0x94a3b8, 5, 2.2);
              if (sound) sound.playDrop();
            },
          });
        }
      }
    } else {
      this.lid.rotation.z = 0;
      this.lid.position.set(0, 0.9, 0);
      this.timer = 0.1;
    }
  }
}
