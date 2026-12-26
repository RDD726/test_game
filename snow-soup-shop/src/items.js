import * as THREE from 'three';

// 共有マテリアル（ローポリ・ポップ調）
const barkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 });
const woodEndMat = new THREE.MeshStandardMaterial({ color: 0xe6c391, roughness: 0.8 });
const bowlMat = new THREE.MeshStandardMaterial({ color: 0x9c5a2d, roughness: 0.75 });
const soupMat = new THREE.MeshStandardMaterial({ color: 0xff8c2b, roughness: 0.35, emissive: 0x4a1e00, emissiveIntensity: 0.2 });
const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff521b, roughness: 0.5 });
const vegMat = new THREE.MeshStandardMaterial({ color: 0x52c41a, roughness: 0.6 });
const cashGreenMat = new THREE.MeshStandardMaterial({ color: 0x34c759, roughness: 0.5 });
const cashBandMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
const meatMat = new THREE.MeshStandardMaterial({ color: 0xd93838, roughness: 0.65 });
const meatFatMat = new THREE.MeshStandardMaterial({ color: 0xfff1e6, roughness: 0.6 });
const crateMat = new THREE.MeshStandardMaterial({ color: 0xc88d4b, roughness: 0.85 });
const crateTrimMat = new THREE.MeshStandardMaterial({ color: 0x8c5828, roughness: 0.9 });
const firewoodMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.85 });
const ropeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.9 });
const cutMeatPlateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
const grilledMeatMat = new THREE.MeshStandardMaterial({ color: 0x7c3416, roughness: 0.55 });
const grillMarkMat = new THREE.MeshStandardMaterial({ color: 0x291208, roughness: 0.8 });

const logGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.72, 7);
const logEndGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.73, 7);

export function createLogMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(logGeo, barkMat);
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  group.add(body);

  const inner = new THREE.Mesh(logEndGeo, woodEndMat);
  inner.rotation.z = Math.PI / 2;
  group.add(inner);

  return group;
}

const bowlGeo = new THREE.CylinderGeometry(0.28, 0.18, 0.22, 8);
const soupGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 8);
const chunkGeo = new THREE.BoxGeometry(0.08, 0.06, 0.08);

export function createSoupMesh() {
  const group = new THREE.Group();

  const bowl = new THREE.Mesh(bowlGeo, bowlMat);
  bowl.position.y = 0.11;
  bowl.castShadow = true;
  group.add(bowl);

  const soup = new THREE.Mesh(soupGeo, soupMat);
  soup.position.y = 0.205;
  group.add(soup);

  const c1 = new THREE.Mesh(chunkGeo, carrotMat);
  c1.position.set(0.08, 0.23, 0.05);
  c1.rotation.y = 0.4;
  group.add(c1);

  const c2 = new THREE.Mesh(chunkGeo, vegMat);
  c2.position.set(-0.07, 0.23, -0.04);
  c2.rotation.y = 1.1;
  group.add(c2);

  return group;
}

const cashGeo = new THREE.BoxGeometry(0.46, 0.11, 0.24);
const bandGeo = new THREE.BoxGeometry(0.12, 0.118, 0.25);

export function createCashMesh() {
  const group = new THREE.Group();
  const bill = new THREE.Mesh(cashGeo, cashGreenMat);
  bill.castShadow = true;
  group.add(bill);

  const band = new THREE.Mesh(bandGeo, cashBandMat);
  group.add(band);

  return group;
}

const meatGeo = new THREE.BoxGeometry(0.48, 0.2, 0.34);
const boneGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.58, 6);

export function createMeatMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(meatGeo, meatMat);
  body.position.y = 0.1;
  body.castShadow = true;
  group.add(body);

  const fat = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.05, 0.12), meatFatMat);
  fat.position.set(0, 0.12, 0.04);
  group.add(fat);

  const bone = new THREE.Mesh(boneGeo, meatFatMat);
  bone.rotation.z = Math.PI / 2;
  bone.position.y = 0.1;
  group.add(bone);

  return group;
}

const crateGeo = new THREE.BoxGeometry(0.5, 0.34, 0.42);
const crateLabelGeo = new THREE.BoxGeometry(0.24, 0.14, 0.43);

export function createMeatBoxMesh() {
  const group = new THREE.Group();
  const box = new THREE.Mesh(crateGeo, crateMat);
  box.position.y = 0.17;
  box.castShadow = true;
  group.add(box);

  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.44), crateTrimMat);
  rim.position.y = 0.32;
  group.add(rim);

  // 赤い肉マークのラベル
  const label = new THREE.Mesh(crateLabelGeo, meatMat);
  label.position.y = 0.17;
  group.add(label);

  return group;
}

const fwGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.54, 6);
export function createFirewoodMesh() {
  const group = new THREE.Group();
  const offsets = [[-0.08, 0.08], [0.08, 0.08], [0, 0.21]];
  for (const [oz, oy] of offsets) {
    const piece = new THREE.Mesh(fwGeo, firewoodMat);
    piece.rotation.z = Math.PI / 2;
    piece.position.set(0, oy, oz);
    piece.castShadow = true;
    group.add(piece);
  }
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 10), ropeMat);
  rope.rotation.y = Math.PI / 2;
  rope.position.y = 0.14;
  group.add(rope);
  return group;
}

export function createCutMeatMesh() {
  const group = new THREE.Group();
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.36), cutMeatPlateMat);
  tray.position.y = 0.03;
  tray.castShadow = true;
  group.add(tray);

  for (let i = -1; i <= 1; i++) {
    const slice = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.26), meatMat);
    slice.position.set(i * 0.13, 0.11, 0);
    slice.rotation.z = 0.25;
    slice.castShadow = true;
    group.add(slice);
  }
  return group;
}

export function createGrilledMeatMesh() {
  const group = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.05, 8), cutMeatPlateMat);
  plate.position.y = 0.025;
  plate.castShadow = true;
  group.add(plate);

  const steak = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.28), grilledMeatMat);
  steak.position.y = 0.11;
  steak.castShadow = true;
  group.add(steak);

  // こんがり焼き目ライン
  for (let i = -1; i <= 1; i++) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.26), grillMarkMat);
    mark.position.set(i * 0.1, 0.185, 0);
    mark.rotation.y = 0.35;
    group.add(mark);
  }
  return group;
}

export function createItemMesh(type) {
  if (type === 'log') return createLogMesh();
  if (type === 'firewood') return createFirewoodMesh();
  if (type === 'soup') return createSoupMesh();
  if (type === 'meat') return createMeatMesh();
  if (type === 'cutMeat') return createCutMeatMesh();
  if (type === 'grilledMeat') return createGrilledMeatMesh();
  if (type === 'meatBox') return createMeatBoxMesh();
  if (type === 'cash') return createCashMesh();
  return createLogMesh();
}

/**
 * 放物線を描いてアイテムを飛ばす演出マネージャ
 */
export class FlyingItemManager {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }

  spawnArc({ mesh, startPos, getEndPos, duration = 0.32, arcHeight = 1.8, spin = true, onArrive }) {
    mesh.position.copy(startPos);
    this.scene.add(mesh);
    this.items.push({
      mesh,
      startPos: startPos.clone(),
      getEndPos,
      duration,
      arcHeight,
      spin,
      onArrive,
      elapsed: 0,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.elapsed += dt;
      const t = Math.min(it.elapsed / it.duration, 1);

      const endPos = it.getEndPos();
      it.mesh.position.lerpVectors(it.startPos, endPos, t);
      it.mesh.position.y += Math.sin(t * Math.PI) * it.arcHeight;

      if (it.spin) {
        it.mesh.rotation.x += dt * 7;
        it.mesh.rotation.y += dt * 5;
      }

      if (t >= 1) {
        this.scene.remove(it.mesh);
        this.items.splice(i, 1);
        if (it.onArrive) it.onArrive();
      }
    }
  }
}

/**
 * 解放時のキラキラや湯気などを管理する軽量パーティクル
 */
export class ParticleManager {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.boxGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.sphereGeo = new THREE.IcosahedronGeometry(0.16, 0);
    this.ringGeo = new THREE.RingGeometry(0.45, 0.65, 20);
  }

  spawnRing(pos, color = 0x4ade80) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.08, pos.z);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(0, 0.2, 0),
      gravity: 0,
      life: 0,
      maxLife: 0.36,
      scaleStart: 0.6,
      isRing: true,
    });
  }

  spawnBurst(pos, color = 0xffe066, count = 18, speed = 5.5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? color : 0xffffff,
        roughness: 0.4,
      });
      const mesh = new THREE.Mesh(this.boxGeo, mat);
      mesh.position.copy(pos);
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(angle) * spd
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        gravity: 11,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        scaleStart: 0.8 + Math.random() * 0.6,
      });
    }
  }

  spawnSteam(pos) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
    });
    const mesh = new THREE.Mesh(this.sphereGeo, mat);
    mesh.position.copy(pos);
    mesh.position.x += (Math.random() - 0.5) * 0.45;
    mesh.position.z += (Math.random() - 0.5) * 0.45;
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 1.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3),
      gravity: -0.2,
      life: 0,
      maxLife: 0.9,
      scaleStart: 0.6,
      isSteam: true,
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }

      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      if (p.isRing) {
        const s = p.scaleStart + t * 2.1;
        p.mesh.scale.setScalar(s);
        p.mesh.material.opacity = 0.85 * (1 - t);
      } else if (p.isSteam) {
        const s = p.scaleStart + t * 1.1;
        p.mesh.scale.setScalar(s);
        p.mesh.material.opacity = 0.55 * (1 - t);
      } else {
        const s = p.scaleStart * (1 - t);
        p.mesh.scale.setScalar(Math.max(0.01, s));
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
      }
    }
  }
}
