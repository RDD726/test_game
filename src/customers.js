import * as THREE from 'three';
import { createItemMesh } from './items.js';

const COAT_COLORS = [0x3b82f6, 0x10b981, 0x8b5cf6, 0xec4899, 0x06b6d4, 0xf59e0b];
const HAT_COLORS = [0x1d4ed8, 0x047857, 0x6d28d9, 0xbe185d, 0x0e7490, 0xd97706];

const PRODUCT_INFO = {
  firewood: { emoji: '🪵', price: 8 },
  grilledMeat: { emoji: '🥩', price: 12 },
  soup: { emoji: '🍲', price: 35 },
};

export class CustomerManager {
  constructor(scene, counter, uiLayer) {
    this.scene = scene;
    this.counter = counter;
    this.uiLayer = uiLayer;

    this.queue = [];
    this.leaving = [];
    this.maxQueue = 5;
    this.spawnInterval = 0.75;
    this.walkSpeed = 5.2;
    this.serveInterval = 0.14;
    this.spawnTimer = 0.35;
    this.serveTimer = 0;
    this.soupUnlocked = false;
    this.priceMultiplier = 1.0;
  }

  upgradeArrivalSpeed(level) {
    this.maxQueue = 5 + (level - 1);
    this.spawnInterval = Math.max(0.22, 0.75 / (1 + (level - 1) * 0.45));
    this.walkSpeed = 5.2 + (level - 1) * 0.85;
    this.serveInterval = Math.max(0.06, 0.14 / (1 + (level - 1) * 0.3));
  }

  enableSoupOrders() {
    this.soupUnlocked = true;
  }

  _createCustomerMesh(colorIndex) {
    const group = new THREE.Group();
    const coatMat = new THREE.MeshStandardMaterial({ color: COAT_COLORS[colorIndex % COAT_COLORS.length], roughness: 0.75 });
    const hatMat = new THREE.MeshStandardMaterial({ color: HAT_COLORS[colorIndex % HAT_COLORS.length], roughness: 0.8 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7b5, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });

    const body = new THREE.Group();
    group.add(body);

    const legGeo = new THREE.BoxGeometry(0.2, 0.4, 0.2);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.15, 0.2, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.15, 0.2, 0);
    rightLeg.castShadow = true;
    body.add(leftLeg, rightLeg);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.42, 0.72, 8), coatMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    body.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 6, 10), furMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.08;
    body.add(collar);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), skinMat);
    head.position.y = 1.36;
    head.castShadow = true;
    body.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.038, 6, 6);
    const le = new THREE.Mesh(eyeGeo, eyeMat);
    le.position.set(-0.1, 1.38, 0.27);
    const re = new THREE.Mesh(eyeGeo, eyeMat);
    re.position.set(0.1, 1.38, 0.27);
    body.add(le, re);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.38, 8), hatMat);
    hat.position.y = 1.66;
    hat.castShadow = true;
    body.add(hat);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), furMat);
    pom.position.y = 1.86;
    body.add(pom);

    // 受け取ったスープを持つ手元位置
    const holdAnchor = new THREE.Object3D();
    holdAnchor.position.set(0, 0.85, 0.48);
    body.add(holdAnchor);

    return { group, body, leftLeg, rightLeg, holdAnchor };
  }

  _spawnCustomer() {
    const colorIdx = Math.floor(Math.random() * COAT_COLORS.length);
    const model = this._createCustomerMesh(colorIdx);
    model.group.position.set(14.8, 0, -3.5 + Math.random() * 2.5);
    this.scene.add(model.group);

    // 解放済み商品から注文（カウンターに在庫が多い商品が売れやすいようにして歩留まり防止！）
    const basePool = this.soupUnlocked ? ['firewood', 'grilledMeat', 'soup'] : ['firewood', 'grilledMeat'];
    const inStock = basePool.filter((t) => this.counter.hasReadyItemOfType(t));
    const pool = inStock.length > 0 && Math.random() < 0.78 ? inStock : basePool;
    const itemType = pool[Math.floor(Math.random() * pool.length)];
    const info = PRODUCT_INFO[itemType];
    const need = 1 + Math.floor(Math.random() * 3);

    // 頭上の吹き出しUI
    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'order-bubble hidden';
    bubbleEl.innerHTML = `<span class="item-emoji">${info.emoji}</span><span class="item-count">×${need}</span>`;
    this.uiLayer.appendChild(bubbleEl);

    const customer = {
      ...model,
      itemType,
      emoji: info.emoji,
      unitPrice: info.price,
      need,
      received: 0,
      inFlight: 0,
      state: 'walking', // 'walking' | 'waiting' | 'leaving'
      walkPhase: Math.random() * 6,
      happyTimer: 0,
      bubbleEl,
      heldItems: [],
    };
    this.queue.push(customer);
  }

  hasWaitingCustomer() {
    return this.queue.length > 0 && this.queue[0].state === 'waiting';
  }

  update(dt, player, flyingItems, particles, camera, viewportW, viewportH) {
    // 客の補充（来店速度アップグレードに対応）
    if (this.queue.length < this.maxQueue) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnCustomer();
        this.spawnTimer = this.spawnInterval;
      }
    }

    // 行列の更新
    for (let i = 0; i < this.queue.length; i++) {
      const c = this.queue[i];
      const spot = this.counter.getCustomerSpot(i);
      const dx = spot.x - c.group.position.x;
      const dz = spot.z - c.group.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.08) {
        const move = Math.min(dist, this.walkSpeed * dt);
        c.group.position.x += (dx / dist) * move;
        c.group.position.z += (dz / dist) * move;
        c.group.rotation.y = Math.atan2(dx, dz);

        c.walkPhase += dt * 11;
        c.leftLeg.rotation.x = Math.sin(c.walkPhase) * 0.5;
        c.rightLeg.rotation.x = -Math.sin(c.walkPhase) * 0.5;
        c.body.position.y = Math.abs(Math.sin(c.walkPhase)) * 0.08;
        c.state = 'walking';
        c.bubbleEl.classList.add('hidden');
      } else {
        // カウンターの方（-X方向）を向く
        c.group.rotation.y = -Math.PI / 2;
        c.leftLeg.rotation.x *= 0.8;
        c.rightLeg.rotation.x *= 0.8;
        c.body.position.y = 0;
        c.state = 'waiting';

        // 先頭の客だけ吹き出し表示
        if (i === 0) {
          c.bubbleEl.classList.remove('hidden');
          const remain = Math.max(0, c.need - c.received);
          c.bubbleEl.innerHTML = `<span class="item-emoji">${c.emoji}</span><span class="item-count">×${remain}</span>`;
        } else {
          c.bubbleEl.classList.add('hidden');
        }
      }
    }

    // 先頭のお客さんが待機中＆レジに人が居て＆カウンターに欲しい商品が置いてあれば精算！
    if (this.queue.length > 0) {
      const front = this.queue[0];

      if (
        front.state === 'waiting' &&
        this.counter.isCashierPresent(player) &&
        this.counter.hasReadyItemOfType(front.itemType) &&
        front.received + front.inFlight < front.need
      ) {
        this.serveTimer += dt;
        if (this.serveTimer >= this.serveInterval) {
          this.serveTimer = 0;
          const itemPos = this.counter.takeReadyItemOfType(front.itemType);
          if (itemPos) {
            front.inFlight++;
            const flyMesh = createItemMesh(front.itemType);
            flyingItems.spawnArc({
              mesh: flyMesh,
              startPos: itemPos,
              getEndPos: () => {
                const target = new THREE.Vector3();
                front.holdAnchor.getWorldPosition(target);
                target.y += front.heldItems.length * 0.24;
                return target;
              },
              duration: 0.24,
              arcHeight: 1.1,
              spin: false,
              onArrive: () => {
                front.inFlight--;
                front.received++;

                // 客の手元に商品を積む
                const held = createItemMesh(front.itemType);
                held.position.set(0, front.heldItems.length * 0.24, 0);
                front.holdAnchor.add(held);
                front.heldItems.push(held);

                // 全数受け取ったら購入完了！
                if (front.received >= front.need && front.state === 'waiting') {
                  this._completeOrder(front, flyingItems, particles);
                }
              },
            });
          }
        }
      } else {
        this.serveTimer = 0.22;
      }
    }

    // 帰るお客さんの更新
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const c = this.leaving[i];
      c.happyTimer += dt;

      // 最初の0.4秒は大喜びジャンプ
      if (c.happyTimer < 0.4) {
        c.body.position.y = Math.sin((c.happyTimer / 0.4) * Math.PI) * 0.55;
      } else {
        const exitX = 15.6;
        const exitZ = 3.8;
        const dx = exitX - c.group.position.x;
        const dz = exitZ - c.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.4) {
          this.scene.remove(c.group);
          c.bubbleEl.remove();
          this.leaving.splice(i, 1);
          continue;
        }

        const move = 4.2 * dt;
        c.group.position.x += (dx / dist) * move;
        c.group.position.z += (dz / dist) * move;
        c.group.rotation.y = Math.atan2(dx, dz);
        c.walkPhase += dt * 13;
        c.leftLeg.rotation.x = Math.sin(c.walkPhase) * 0.55;
        c.rightLeg.rotation.x = -Math.sin(c.walkPhase) * 0.55;
        c.body.position.y = Math.abs(Math.sin(c.walkPhase)) * 0.08;
      }
    }

    // 吹き出しの2Dスクリーン座標を更新
    const allCustomers = [...this.queue, ...this.leaving];
    const proj = new THREE.Vector3();
    for (const c of allCustomers) {
      if (c.bubbleEl.classList.contains('hidden')) continue;
      proj.copy(c.group.position);
      proj.y += 2.35;
      proj.project(camera);
      const sx = (proj.x * 0.5 + 0.5) * viewportW;
      const sy = (-proj.y * 0.5 + 0.5) * viewportH;
      c.bubbleEl.style.left = `${sx}px`;
      c.bubbleEl.style.top = `${sy}px`;
    }
  }

  _completeOrder(customer, flyingItems, particles) {
    const idx = this.queue.indexOf(customer);
    if (idx !== -1) this.queue.splice(idx, 1);

    customer.state = 'leaving';
    customer.happyTimer = 0;
    customer.bubbleEl.classList.remove('hidden');
    customer.bubbleEl.classList.add('happy');
    customer.bubbleEl.innerHTML = `<span class="item-emoji">😋✨</span>`;
    this.leaving.push(customer);

    // 支払い（床に大量の札束をドロップ・売値アップ倍率を反映）
    const totalPay = Math.round(customer.need * customer.unitPrice * this.priceMultiplier);
    this.counter.dropCash(totalPay, customer.group.position, flyingItems);
    particles.spawnBurst(customer.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0xfef08a, 12, 3.8);
  }
}
