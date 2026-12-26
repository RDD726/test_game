import * as THREE from 'three';

export function buildSnowWorld(scene) {
  scene.background = new THREE.Color(0xc8e7fa);
  scene.fog = new THREE.Fog(0xc8e7fa, 34, 68);

  // 明るくポップなライティング
  const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x9ec5e0, 1.05);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfff7e8, 1.25);
  dirLight.position.set(16, 26, 18);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 75;
  const d = 23;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // 雪原の地面（コンパクトで見渡しやすいプレイエリア）
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshStandardMaterial({ color: 0xdbeeff, roughness: 0.95 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  const playGround = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.2, 18),
    new THREE.MeshStandardMaterial({ color: 0xf4faff, roughness: 0.92 })
  );
  playGround.position.set(0, -0.1, 0);
  playGround.receiveShadow = true;
  scene.add(playGround);

  // 踏み固められた雪道
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xe3eef8, roughness: 0.95 });
  const paths = [
    { x: -8.6, z: 3.6, w: 6.0, d: 2.0 },
    { x: -8.6, z: -3.6, w: 6.0, d: 2.0 },
    { x: -2.0, z: 0.0, w: 8.0, d: 2.2 },
    { x: 4.8, z: 0.0, w: 7.4, d: 2.2 },
  ];
  for (const p of paths) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.03, p.d), pathMat);
    mesh.position.set(p.x, 0.005, p.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 雪をかぶったローポリモミの木を外周に配置
  const treePositions = [
    [-15.6, -18.0, 1.3], [-10.0, -18.5, 1.2], [-4.0, -18.6, 1.3],
    [2.0, -18.5, 1.2], [8.0, -18.2, 1.3], [14.0, -17.5, 1.2],
    [-16.0, -11.5, 1.2], [-16.0, -4.5, 1.2], [-16.0, 2.0, 1.3], [-15.5, 8.0, 1.1],
    [-10.5, 9.8, 1.2], [-4.5, 10.2, 1.1], [1.5, 10.0, 1.2],
    [7.5, 9.8, 1.1], [13.5, 9.0, 1.2], [16.0, 4.5, 1.3], [16.0, -4.0, 1.2],
  ];
  for (const [x, z, s] of treePositions) {
    const tree = createSnowPineTree();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(s);
    tree.rotation.y = Math.random() * Math.PI * 2;
    scene.add(tree);
  }

  // 可愛い雪だるまをワンポイント配置
  const snowman = createSnowman();
  snowman.position.set(-12.2, 0, 7.2);
  snowman.rotation.y = 0.6;
  scene.add(snowman);

  // 北側（精肉エリア）との境界柵（エリア2解放時に消える）
  const northFenceGroup = new THREE.Group();
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.9 });
  for (let i = -8; i <= 8; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.85, 0.2), fenceMat);
    post.position.set(i * 1.65, 0.42, -8.8);
    post.castShadow = true;
    northFenceGroup.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(27, 0.14, 0.12), fenceMat);
  rail.position.set(0, 0.62, -8.8);
  rail.castShadow = true;
  northFenceGroup.add(rail);
  scene.add(northFenceGroup);

  // 北側：精肉・トラック出荷エリアの拡張雪面（最初は非表示）
  const northGroundGroup = new THREE.Group();
  northGroundGroup.visible = false;
  const northFloor = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.2, 10.5),
    new THREE.MeshStandardMaterial({ color: 0xedf6ff, roughness: 0.92 })
  );
  northFloor.position.set(0, -0.1, -13.6);
  northFloor.receiveShadow = true;
  northGroundGroup.add(northFloor);

  // トラック用の舗装道路ライン
  const roadMesh = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.04, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })
  );
  roadMesh.position.set(9.5, 0.01, -13.2);
  roadMesh.receiveShadow = true;
  northGroundGroup.add(roadMesh);
  scene.add(northGroundGroup);

  // 舞い落ちる雪パーティクル
  const snowCount = 220;
  const positions = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 40;
    positions[i * 3 + 1] = Math.random() * 15;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 32;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.24,
    transparent: true,
    opacity: 0.85,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  const bounds = { minX: -14.0, maxX: 13.8, minZ: -8.0, maxZ: 8.0 };

  return {
    bounds,
    unlockNorthArea() {
      northFenceGroup.visible = false;
      northGroundGroup.visible = true;
      bounds.minZ = -17.0;
    },
    update(dt) {
      const posAttr = snowGeo.attributes.position;
      for (let i = 0; i < snowCount; i++) {
        let y = posAttr.getY(i) - dt * 1.6;
        let x = posAttr.getX(i) + Math.sin(y + i) * dt * 0.4;
        if (y < 0) {
          y = 15;
          x = (Math.random() - 0.5) * 40;
        }
        posAttr.setXYZ(i, x, y, posAttr.getZ(i));
      }
      posAttr.needsUpdate = true;
    },
  };
}

function createSnowPineTree() {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.3, 1.1, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 })
  );
  trunk.position.y = 0.55;
  trunk.castShadow = true;
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d7a56, roughness: 0.85 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

  const tiers = [
    { y: 1.45, r: 1.25, h: 1.5 },
    { y: 2.35, r: 0.95, h: 1.3 },
    { y: 3.15, r: 0.65, h: 1.1 },
  ];

  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), leafMat);
    cone.position.y = t.y;
    cone.castShadow = true;
    group.add(cone);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.72, t.h * 0.48, 7), snowCapMat);
    cap.position.y = t.y + t.h * 0.28;
    group.add(cap);
  }
  return group;
}

function createSnowman() {
  const group = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const b1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), snowMat);
  b1.position.y = 0.48;
  b1.castShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), snowMat);
  b2.position.y = 1.15;
  b2.castShadow = true;
  group.add(b2);

  const scarf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.36, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 })
  );
  scarf.position.y = 0.88;
  group.add(scarf);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.32, 6),
    new THREE.MeshStandardMaterial({ color: 0xff7b00, roughness: 0.6 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.15, 0.44);
  group.add(nose);

  return group;
}
