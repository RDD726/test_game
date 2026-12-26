import * as THREE from 'three';
import { createItemMesh } from './items.js';

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.set(-4.5, 0, 4.2);
    scene.add(this.group);

    this.speed = 7.4;
    this.maxItems = 8;
    this.walkPhase = 0;

    // 背中のアイテムスタック（丸太とスープを同時に混在して積める）
    this.itemStack = [];  // { type, mesh, pos, popTime }

    this._buildModel();
    this._buildGuideArrow();
  }

  _buildModel() {
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.7 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.7 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.8 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c4257, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.9 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });

    // 足（左・右）
    const legGeo = new THREE.BoxGeometry(0.22, 0.42, 0.24);
    const bootGeo = new THREE.BoxGeometry(0.25, 0.16, 0.32);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.17, 0.42, 0);
    const llMesh = new THREE.Mesh(legGeo, pantsMat);
    llMesh.position.y = -0.18;
    llMesh.castShadow = true;
    const lbMesh = new THREE.Mesh(bootGeo, bootMat);
    lbMesh.position.set(0, -0.35, 0.04);
    lbMesh.castShadow = true;
    this.leftLeg.add(llMesh, lbMesh);
    this.bodyRoot.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.17, 0.42, 0);
    const rlMesh = new THREE.Mesh(legGeo, pantsMat);
    rlMesh.position.y = -0.18;
    rlMesh.castShadow = true;
    const rbMesh = new THREE.Mesh(bootGeo, bootMat);
    rbMesh.position.set(0, -0.35, 0.04);
    rbMesh.castShadow = true;
    this.rightLeg.add(rlMesh, rbMesh);
    this.bodyRoot.add(this.rightLeg);

    // モコモコ防寒ジャケット（胴体）
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.72, 8), coatMat);
    torso.position.y = 0.76;
    torso.castShadow = true;
    this.bodyRoot.add(torso);

    // 裾と襟の白いファー
    const bottomFur = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.46, 0.12, 8), furMat);
    bottomFur.position.y = 0.44;
    this.bodyRoot.add(bottomFur);

    const collarFur = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 6, 10), furMat);
    collarFur.rotation.x = Math.PI / 2;
    collarFur.position.y = 1.12;
    this.bodyRoot.add(collarFur);

    // 腕（左・右）
    const armGeo = new THREE.BoxGeometry(0.18, 0.46, 0.2);
    this.leftArm = new THREE.Mesh(armGeo, coatMat);
    this.leftArm.position.set(-0.44, 0.82, 0);
    this.leftArm.rotation.z = 0.18;
    this.leftArm.castShadow = true;
    this.bodyRoot.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, coatMat);
    this.rightArm.position.set(0.44, 0.82, 0);
    this.rightArm.rotation.z = -0.18;
    this.rightArm.castShadow = true;
    this.bodyRoot.add(this.rightArm);

    // 頭
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), skinMat);
    head.position.y = 1.4;
    head.castShadow = true;
    this.bodyRoot.add(head);

    // 目
    const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.11, 1.42, 0.29);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.11, 1.42, 0.29);
    this.bodyRoot.add(leftEye, rightEye);

    // ニット帽＋ポンポン
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.42, 8), hatMat);
    hat.position.set(0, 1.72, -0.02);
    hat.rotation.x = -0.12;
    hat.castShadow = true;
    this.bodyRoot.add(hat);

    const hatRim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.12, 8), furMat);
    hatRim.position.y = 1.56;
    this.bodyRoot.add(hatRim);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), furMat);
    pom.position.set(0, 1.94, -0.07);
    this.bodyRoot.add(pom);

    // 背中の木製フレーム（荷物を積む土台）
    const packMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.85 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.52, 0.14), packMat);
    pack.position.set(0, 0.84, -0.4);
    pack.castShadow = true;
    this.bodyRoot.add(pack);

    // スタックのアンカー位置（ローカル座標）
    this.itemAnchor = new THREE.Object3D();
    this.itemAnchor.position.set(0, 0.72, -0.58);
    this.bodyRoot.add(this.itemAnchor);
  }

  _buildGuideArrow() {
    this.guideGroup = new THREE.Group();
    this.guideGroup.position.y = 0.08;

    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffc107 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 4), arrowMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 1.25;
    this.guideGroup.add(cone);

    this.group.add(this.guideGroup);
  }

  setGuideTarget(targetPos) {
    if (!targetPos) {
      this.guideGroup.visible = false;
      return;
    }
    const dx = targetPos.x - this.group.position.x;
    const dz = targetPos.z - this.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.6) {
      this.guideGroup.visible = false;
      return;
    }
    this.guideGroup.visible = true;
    this.guideGroup.rotation.y = Math.atan2(dx, dz);
  }

  getPosition() {
    return this.group.position;
  }

  setMaxItems(n) {
    this.maxItems = n;
  }

  _getItemStepY(type) {
    if (type === 'meatBox') return 0.34;
    if (type === 'soup') return 0.28;
    if (type === 'firewood') return 0.25;
    if (type === 'grilledMeat') return 0.2;
    if (type === 'cutMeat') return 0.19;
    if (type === 'meat') return 0.22;
    return 0.24;
  }

  canTakeItem(_type) {
    return this.itemStack.length < this.maxItems;
  }

  getItemCount(type) {
    if (!type) return this.itemStack.length;
    let count = 0;
    for (const it of this.itemStack) {
      if (it.type === type) count++;
    }
    return count;
  }

  getItemTopWorldPos() {
    const pos = new THREE.Vector3();
    this.itemAnchor.getWorldPosition(pos);
    for (const it of this.itemStack) {
      pos.y += this._getItemStepY(it.type);
    }
    return pos;
  }

  pushItem(type) {
    if (!this.canTakeItem(type)) return false;
    const mesh = createItemMesh(type);
    const startPos = this.getItemTopWorldPos();
    mesh.position.copy(startPos);
    mesh.rotation.y = this.group.rotation.y;
    this.scene.add(mesh);

    this.itemStack.push({
      type,
      mesh,
      pos: startPos.clone(),
      popTime: 0,
    });
    return true;
  }

  popItemOfType(type) {
    // 一番上に積まれている該当アイテムから抜き取る
    for (let i = this.itemStack.length - 1; i >= 0; i--) {
      if (this.itemStack[i].type === type) {
        const entry = this.itemStack.splice(i, 1)[0];
        const worldPos = entry.mesh.position.clone();
        this.scene.remove(entry.mesh);
        return { type: entry.type, worldPos };
      }
    }
    return null;
  }

  popAnyItem() {
    if (this.itemStack.length === 0) return null;
    const entry = this.itemStack.pop();
    const worldPos = entry.mesh.position.clone();
    this.scene.remove(entry.mesh);
    return { type: entry.type, worldPos };
  }

  getCashTopWorldPos() {
    // お金はキャラの胴体に吸い込まれて直接所持金になる（背中には積まない）
    return this.group.position.clone().add(new THREE.Vector3(0, 1.0, 0));
  }

  syncCashVisual(_money) {
    // 背中の札束描写はなし（所持金HUDのみ表示）
  }

  update(dt, moveVec, bounds, obstacles = []) {
    const mag = Math.hypot(moveVec.x, moveVec.z);

    if (mag > 0.05) {
      const vx = moveVec.x * this.speed * dt;
      const vz = moveVec.z * this.speed * dt;

      let nx = THREE.MathUtils.clamp(this.group.position.x + vx, bounds.minX, bounds.maxX);
      let nz = THREE.MathUtils.clamp(this.group.position.z + vz, bounds.minZ, bounds.maxZ);

      // 簡易な円形衝突回避（鍋やカウンターにめり込まないように）
      for (const obs of obstacles) {
        const dx = nx - obs.x;
        const dz = nz - obs.z;
        const d = Math.hypot(dx, dz);
        const minD = obs.r + 0.52;
        if (d < minD && d > 0.001) {
          nx = obs.x + (dx / d) * minD;
          nz = obs.z + (dz / d) * minD;
        }
      }

      this.group.position.x = nx;
      this.group.position.z = nz;

      // 滑らかに進行方向を向く
      const targetAngle = Math.atan2(moveVec.x, moveVec.z);
      let diff = targetAngle - this.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1, dt * 14);

      // 歩行アニメーション
      this.walkPhase += dt * 13 * Math.min(1, mag + 0.35);
      const swing = Math.sin(this.walkPhase) * 0.55;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.6;
      this.rightArm.rotation.x = swing * 0.6;
      this.bodyRoot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.1;
      this.bodyRoot.rotation.z = Math.cos(this.walkPhase) * 0.06;
    } else {
      // 待機時は滑らかに戻る
      this.leftLeg.rotation.x *= 0.8;
      this.rightLeg.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.rightArm.rotation.x *= 0.8;
      this.bodyRoot.position.y *= 0.8;
      this.bodyRoot.rotation.z *= 0.8;
    }

    // ガイド矢印のふわふわ演出
    if (this.guideGroup.visible) {
      this.guideGroup.position.y = 0.12 + Math.sin(performance.now() * 0.008) * 0.05;
    }

    // ワールド行列を更新してからスタックのしなりを計算
    this.group.updateMatrixWorld(true);
    this._updateSwayStack(this.itemStack, this.itemAnchor, null, dt);
  }

  _updateSwayStack(stack, anchor, fixedStepY, dt) {
    if (stack.length === 0) return;

    const anchorWorld = new THREE.Vector3();
    anchor.getWorldPosition(anchorWorld);

    for (let i = 0; i < stack.length; i++) {
      const entry = stack[i];
      const target = new THREE.Vector3();

      if (i === 0) {
        target.copy(anchorWorld);
      } else {
        target.copy(stack[i - 1].pos);
        const prevStep = fixedStepY !== null ? fixedStepY : this._getItemStepY(stack[i - 1].type);
        target.y += prevStep;
      }

      // 上に行くほど少し追従を遅らせて「しなり」を作る
      const stiffness = i === 0 ? 28 : Math.max(10, 22 - i * 1.1);
      const alpha = 1 - Math.exp(-stiffness * dt);
      entry.pos.lerp(target, alpha);
      entry.mesh.position.copy(entry.pos);

      // 下の段とのズレに応じて傾ける
      const dx = entry.pos.x - target.x;
      const dz = entry.pos.z - target.z;
      entry.mesh.rotation.y = this.group.rotation.y;
      entry.mesh.rotation.x = THREE.MathUtils.clamp(dz * 0.85, -0.45, 0.45);
      entry.mesh.rotation.z = THREE.MathUtils.clamp(-dx * 0.85, -0.45, 0.45);

      // 追加時のポップ演出
      if (entry.popTime < 0.22) {
        entry.popTime += dt;
        const p = Math.min(entry.popTime / 0.22, 1);
        const s = p < 0.6 ? THREE.MathUtils.lerp(0.3, 1.2, p / 0.6) : THREE.MathUtils.lerp(1.2, 1.0, (p - 0.6) / 0.4);
        entry.mesh.scale.setScalar(s);
      } else {
        entry.mesh.scale.setScalar(1);
      }
    }
  }
}
