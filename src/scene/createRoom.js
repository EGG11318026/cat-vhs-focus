import * as THREE from 'three';

/**
 * 產生柔和淺木頭地板的程序紋理
 */
function createWoodFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#e4cca8';
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankHeight = 512 / plankCount;
  const tones = ['#e6cfa9', '#dfc49b', '#ead6b5', '#dcbf95', '#e3caa3'];

  for (let i = 0; i < plankCount; i++) {
    const y = i * plankHeight;
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(0, y, 512, plankHeight);

    for (let g = 0; g < 16; g++) {
      const gy = y + Math.random() * plankHeight;
      ctx.fillStyle = `rgba(155, 114, 72, ${0.035 + Math.random() * 0.04})`;
      ctx.fillRect(0, gy, 512, 1.5 + Math.random() * 2);
    }

    ctx.fillStyle = 'rgba(130, 96, 62, 0.22)';
    ctx.fillRect(0, y, 512, 2);

    const jointX = ((i * 173 + 90) % 440) + 36;
    ctx.fillRect(jointX, y, 2, plankHeight);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3.5, 3.5);
  return texture;
}

/**
 * 產生白天窗外柔和藍天漸層貼圖
 */
export function createDaySkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#82beee');
  grad.addColorStop(0.46, '#bfe0f7');
  grad.addColorStop(0.78, '#f6e7cf');
  grad.addColorStop(1.0, '#ffe4be');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const sunGrad = ctx.createRadialGradient(350, 175, 12, 350, 175, 130);
  sunGrad.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
  sunGrad.addColorStop(0.35, 'rgba(255, 236, 186, 0.45)');
  sunGrad.addColorStop(1, 'rgba(255, 236, 186, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, 512, 512);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 產生夜晚窗外星空與柔光月亮貼圖
 */
export function createNightSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0d132b');
  grad.addColorStop(0.55, '#192448');
  grad.addColorStop(1.0, '#2a335c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 散落柔和星點
  for (let i = 0; i < 110; i++) {
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 47.3) * 0.5 + 0.5) * 420;
    const r = 0.8 + (i % 4) * 0.55;
    const alpha = 0.45 + (i % 5) * 0.11;
    ctx.fillStyle = `rgba(255, 248, 220, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 月暈
  const moonGlow = ctx.createRadialGradient(330, 165, 16, 330, 165, 108);
  moonGlow.addColorStop(0, 'rgba(255, 244, 198, 0.85)');
  moonGlow.addColorStop(0.42, 'rgba(255, 232, 165, 0.25)');
  moonGlow.addColorStop(1, 'rgba(255, 232, 165, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, 512, 512);

  // 彎月本體
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(330, 165, 29, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#151e3d';
  ctx.beginPath();
  ctx.arc(343, 158, 25, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 產生牆面奶油風小掛畫貼圖
 */
function createWallArtTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#faf2e4';
  ctx.fillRect(0, 0, 256, 320);

  ctx.fillStyle = '#e89d72';
  ctx.beginPath();
  ctx.arc(162, 108, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c8a98a';
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.quadraticCurveTo(85, 165, 170, 235);
  ctx.quadraticCurveTo(220, 265, 256, 220);
  ctx.lineTo(256, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8aa88b';
  ctx.beginPath();
  ctx.moveTo(0, 270);
  ctx.quadraticCurveTo(130, 215, 256, 278);
  ctx.lineTo(256, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 建立 Low-poly 漂浮雲朵
 */
function createLowPolyCloud(scale = 1) {
  const cloud = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf6,
    roughness: 0.95,
    flatShading: true,
    transparent: true,
    opacity: 0.96,
  });

  const puffs = [
    { pos: [0, 0, 0], r: 0.32 },
    { pos: [-0.28, -0.05, 0.04], r: 0.24 },
    { pos: [0.3, -0.04, -0.02], r: 0.25 },
    { pos: [0.1, 0.14, 0.03], r: 0.22 },
  ];

  puffs.forEach(({ pos, r }) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
    mesh.position.set(...pos);
    cloud.add(mesh);
  });

  cloud.scale.setScalar(scale);
  return { group: cloud, mat: cloudMat };
}

/**
 * 建立木頭矮櫃（含中央開放格內的復古 VHS 錄放影機卡槽）
 * 頂部桌面高度精準為 y = 0.78
 */
function createWoodenCabinet() {
  const cabinet = new THREE.Group();
  cabinet.name = 'WoodenCabinet';

  const woodMainMat = new THREE.MeshStandardMaterial({
    color: 0xd4a977,
    roughness: 0.72,
    metalness: 0.02,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0xb98a58,
    roughness: 0.78,
    metalness: 0.02,
  });
  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xdcb46b,
    roughness: 0.38,
    metalness: 0.45,
  });

  const width = 2.38;
  const depth = 0.82;
  const bodyHeight = 0.52;
  const legHeight = 0.22;
  const topThickness = 0.04;

  // 四支微微外八的木頭圓錐矮腳
  const legGeo = new THREE.CylinderGeometry(0.032, 0.022, legHeight, 12);
  const legPositions = [
    [-width / 2 + 0.14, legHeight / 2, -depth / 2 + 0.12, 0.06, -0.06],
    [width / 2 - 0.14, legHeight / 2, -depth / 2 + 0.12, 0.06, 0.06],
    [-width / 2 + 0.14, legHeight / 2, depth / 2 - 0.12, -0.06, -0.06],
    [width / 2 - 0.14, legHeight / 2, depth / 2 - 0.12, -0.06, 0.06],
  ];
  legPositions.forEach(([x, y, z, rx, rz]) => {
    const leg = new THREE.Mesh(legGeo, woodDarkMat);
    leg.position.set(x, y, z);
    leg.rotation.set(rx, 0, rz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    cabinet.add(leg);
  });

  // 櫃體主箱身
  const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, bodyHeight, depth - 0.06),
    woodMainMat
  );
  bodyMesh.position.set(0, legHeight + bodyHeight / 2, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  cabinet.add(bodyMesh);

  // 頂部木桌板 (y: 0.74 -> 0.78)
  const topSlab = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.04, topThickness, depth + 0.04),
    woodMainMat
  );
  topSlab.position.set(0, legHeight + bodyHeight + topThickness / 2, 0);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  cabinet.add(topSlab);

  // 左右抽屜與圓形拉把
  const drawerGeo = new THREE.BoxGeometry(0.68, 0.42, 0.03);
  [-0.76, 0.76].forEach((dx) => {
    const drawer = new THREE.Mesh(drawerGeo, woodDarkMat);
    drawer.position.set(dx, legHeight + bodyHeight / 2, depth / 2 - 0.02);
    drawer.castShadow = true;
    drawer.receiveShadow = true;
    cabinet.add(drawer);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), knobMat);
    knob.position.set(dx, legHeight + bodyHeight / 2 + 0.02, depth / 2 + 0.015);
    knob.castShadow = true;
    cabinet.add(knob);
  });

  // 中央開放式收納格
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.42, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x5c432e, roughness: 0.9 })
  );
  recess.position.set(0, legHeight + bodyHeight / 2, depth / 2 - 0.045);
  cabinet.add(recess);

  const midShelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.026, 0.08), woodMainMat);
  midShelf.position.set(0, legHeight + bodyHeight / 2 - 0.02, depth / 2 - 0.035);
  cabinet.add(midShelf);

  // 復古 VHS 播放機機身（讓錄影帶能清楚滑入卡槽！）
  const vcrFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.14, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x3b342f, roughness: 0.58 })
  );
  vcrFront.position.set(0, legHeight + bodyHeight / 2 + 0.095, depth / 2 - 0.01);
  cabinet.add(vcrFront);

  // VHS 卡槽口（寬 0.42 x 高 0.072，剛好讓 VHS 錄影帶精準飛入）
  const vcrSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.072, 0.018),
    new THREE.MeshStandardMaterial({ color: 0x161311, roughness: 0.85 })
  );
  vcrSlot.position.set(-0.04, legHeight + bodyHeight / 2 + 0.095, depth / 2 + 0.018);
  cabinet.add(vcrSlot);

  // 卡槽旁狀態指示燈
  const vcrLedMat = new THREE.MeshStandardMaterial({
    color: 0x8be29f,
    emissive: 0x4fd173,
    emissiveIntensity: 1.4,
  });
  const vcrLed = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), vcrLedMat);
  vcrLed.position.set(0.24, legHeight + bodyHeight / 2 + 0.095, depth / 2 + 0.024);
  cabinet.add(vcrLed);

  cabinet.position.set(-0.22, 0, -1.46);

  // 計算卡槽在世界座標的位置供錄影帶插帶動畫對齊
  const vcrSlotWorldPos = new THREE.Vector3(
    -0.22 - 0.04,
    legHeight + bodyHeight / 2 + 0.095,
    -1.46 + depth / 2 + 0.02
  );

  return { cabinet, vcrSlotWorldPos, vcrLedMat };
}

/**
 * 建立整個溫馨奶油風小角落空間（支援晝夜窗景切換）
 */
export function createRoom(scene) {
  const roomGroup = new THREE.Group();
  roomGroup.name = 'CozyCreamRoom';

  // --- 1. 淺木頭地板與奶油色地毯 ---
  const floorMat = new THREE.MeshStandardMaterial({
    map: createWoodFloorTexture(),
    roughness: 0.78,
    metalness: 0.02,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 10.0), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2.0);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.5, 0.018, 40),
    new THREE.MeshStandardMaterial({
      color: 0xf4ead8,
      roughness: 0.96,
    })
  );
  rug.scale.set(1.25, 1, 0.78);
  rug.position.set(-0.12, 0.009, -0.05);
  rug.receiveShadow = true;
  roomGroup.add(rug);

  // --- 2. 奶油白牆面 ---
  const creamWallMat = new THREE.MeshStandardMaterial({
    color: 0xf7efe1,
    roughness: 0.92,
    metalness: 0.0,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: 0xe9dcc8,
    roughness: 0.85,
  });

  const wallHeight = 5.0;
  const wallThick = 0.2;
  const backWallZ = -2.2;

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, 9.4), creamWallMat);
  leftWall.position.set(-3.2 - wallThick / 2, wallHeight / 2, 2.3);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, 9.4), creamWallMat);
  rightWall.position.set(3.2 + wallThick / 2, wallHeight / 2, 2.3);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  const winLeft = 0.95;
  const winRight = 2.55;
  const winBottom = 1.22;
  const winTop = 2.82;
  const winWidth = winRight - winLeft;
  const winHeight = winTop - winBottom;
  const winCenterX = (winLeft + winRight) / 2;
  const winCenterY = (winBottom + winTop) / 2;
  const backZCenter = backWallZ - wallThick / 2;

  const backLeftW = winLeft - -3.2;
  const backLeftWall = new THREE.Mesh(
    new THREE.BoxGeometry(backLeftW, wallHeight, wallThick),
    creamWallMat
  );
  backLeftWall.position.set(-3.2 + backLeftW / 2, wallHeight / 2, backZCenter);
  backLeftWall.receiveShadow = true;
  roomGroup.add(backLeftWall);

  const backRightW = 3.2 - winRight;
  const backRightWall = new THREE.Mesh(
    new THREE.BoxGeometry(backRightW, wallHeight, wallThick),
    creamWallMat
  );
  backRightWall.position.set(winRight + backRightW / 2, wallHeight / 2, backZCenter);
  backRightWall.receiveShadow = true;
  roomGroup.add(backRightWall);

  const backBottomWall = new THREE.Mesh(
    new THREE.BoxGeometry(winWidth, winBottom, wallThick),
    creamWallMat
  );
  backBottomWall.position.set(winCenterX, winBottom / 2, backZCenter);
  backBottomWall.receiveShadow = true;
  roomGroup.add(backBottomWall);

  const topWallH = wallHeight - winTop;
  const backTopWall = new THREE.Mesh(
    new THREE.BoxGeometry(winWidth, topWallH, wallThick),
    creamWallMat
  );
  backTopWall.position.set(winCenterX, winTop + topWallH / 2, backZCenter);
  backTopWall.receiveShadow = true;
  roomGroup.add(backTopWall);

  // 踢腳板
  const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.04), baseboardMat);
  backBaseboard.position.set(0, 0.07, backWallZ + 0.02);
  backBaseboard.receiveShadow = true;
  roomGroup.add(backBaseboard);

  const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 9.2), baseboardMat);
  leftBaseboard.position.set(-3.18, 0.07, 2.2);
  leftBaseboard.receiveShadow = true;
  roomGroup.add(leftBaseboard);

  const rightBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 9.2), baseboardMat);
  rightBaseboard.position.set(3.18, 0.07, 2.2);
  rightBaseboard.receiveShadow = true;
  roomGroup.add(rightBaseboard);

  // --- 3. 奶油木框窗戶與晝夜天空切換 ---
  const windowFrameMat = new THREE.MeshStandardMaterial({
    color: 0xe6cda8,
    roughness: 0.72,
  });

  const frameDepth = wallThick + 0.06;
  const frameThick = 0.07;

  const topFrame = new THREE.Mesh(
    new THREE.BoxGeometry(winWidth + 0.08, frameThick, frameDepth),
    windowFrameMat
  );
  topFrame.position.set(winCenterX, winTop - frameThick / 2, backZCenter);
  topFrame.castShadow = true;
  roomGroup.add(topFrame);

  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(winWidth + 0.18, 0.075, frameDepth + 0.14),
    windowFrameMat
  );
  sill.position.set(winCenterX, winBottom + 0.015, backZCenter + 0.06);
  sill.castShadow = true;
  sill.receiveShadow = true;
  roomGroup.add(sill);

  const leftFrame = new THREE.Mesh(
    new THREE.BoxGeometry(frameThick, winHeight, frameDepth),
    windowFrameMat
  );
  leftFrame.position.set(winLeft + frameThick / 2, winCenterY, backZCenter);
  roomGroup.add(leftFrame);

  const rightFrame = new THREE.Mesh(
    new THREE.BoxGeometry(frameThick, winHeight, frameDepth),
    windowFrameMat
  );
  rightFrame.position.set(winRight - frameThick / 2, winCenterY, backZCenter);
  roomGroup.add(rightFrame);

  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, winHeight - 0.08, 0.04), windowFrameMat);
  vMullion.position.set(winCenterX, winCenterY, backZCenter);
  vMullion.castShadow = true;
  roomGroup.add(vMullion);

  const hMullion = new THREE.Mesh(new THREE.BoxGeometry(winWidth - 0.08, 0.04, 0.04), windowFrameMat);
  hMullion.position.set(winCenterX, winCenterY + 0.08, backZCenter);
  hMullion.castShadow = true;
  roomGroup.add(hMullion);

  // 白紗窗簾
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf2,
    roughness: 0.95,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const curtainRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, winWidth + 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0xb78b5e, roughness: 0.5 })
  );
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set(winCenterX, winTop + 0.12, backWallZ + 0.08);
  roomGroup.add(curtainRod);

  [-1, 1].forEach((side) => {
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(0.24, winHeight + 0.28, 0.03), curtainMat);
    curtain.position.set(
      winCenterX + side * (winWidth / 2 + 0.02),
      winCenterY + 0.02,
      backWallZ + 0.075
    );
    curtain.castShadow = true;
    roomGroup.add(curtain);
  });

  // 白天藍天背景板
  const daySkyMat = new THREE.MeshBasicMaterial({ map: createDaySkyTexture() });
  const daySkyPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 5.2), daySkyMat);
  daySkyPlane.position.set(winCenterX + 0.2, winCenterY + 0.15, -4.85);
  roomGroup.add(daySkyPlane);

  // 夜晚星空與月亮背景板（透過透明度淡入淡出）
  const nightSkyMat = new THREE.MeshBasicMaterial({
    map: createNightSkyTexture(),
    transparent: true,
    opacity: 0,
  });
  const nightSkyPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 5.2), nightSkyMat);
  nightSkyPlane.position.set(winCenterX + 0.2, winCenterY + 0.15, -4.78);
  roomGroup.add(nightSkyPlane);

  // 窗外白雲（白天雪白、夜晚柔和淡去讓星空月亮更清楚）
  const clouds = [
    { ...createLowPolyCloud(0.85), baseX: 1.35, y: 2.38, z: -3.7, speed: 0.07 },
    { ...createLowPolyCloud(0.65), baseX: 2.35, y: 1.85, z: -4.1, speed: 0.05 },
    { ...createLowPolyCloud(0.72), baseX: 0.55, y: 2.15, z: -4.3, speed: 0.06 },
  ];
  clouds.forEach((c) => {
    c.group.position.set(c.baseX, c.y, c.z);
    roomGroup.add(c.group);
  });

  // --- 4. 牆面復古掛畫 ---
  const artGroup = new THREE.Group();
  const artFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.88, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xc89d6c, roughness: 0.7 })
  );
  artFrame.castShadow = true;
  artGroup.add(artFrame);

  const artCanvas = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.78),
    new THREE.MeshStandardMaterial({ map: createWallArtTexture(), roughness: 0.85 })
  );
  artCanvas.position.z = 0.022;
  artGroup.add(artCanvas);

  artGroup.position.set(-1.35, 2.22, backWallZ + 0.025);
  roomGroup.add(artGroup);

  // --- 5. 木頭矮櫃 ---
  const { cabinet, vcrSlotWorldPos, vcrLedMat } = createWoodenCabinet();
  roomGroup.add(cabinet);

  scene.add(roomGroup);

  const cloudDayColor = new THREE.Color(0xfffcf6);
  const cloudNightColor = new THREE.Color(0x36446f);

  function applyNightFactor(t) {
    nightSkyMat.opacity = t;
    clouds.forEach((c) => {
      c.mat.color.lerpColors(cloudDayColor, cloudNightColor, t);
      c.mat.opacity = THREE.MathUtils.lerp(0.95, 0.28, t);
    });
  }

  return {
    roomGroup,
    cabinet,
    clouds,
    vcrSlotWorldPos,
    vcrLedMat,
    cabinetTopY: 0.78,
    applyNightFactor,
  };
}
