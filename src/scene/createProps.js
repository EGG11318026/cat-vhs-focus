import * as THREE from 'three';

/**
 * 番茄鐘錄影帶模式設定
 */
export const VHS_MODES = {
  focus25: {
    id: 'focus25',
    title: '25 分鐘專注',
    spineText: '25 MIN  FOCUS',
    shortCode: 'TAPE A • DEEP FOCUS',
    durationSec: 25 * 60,
    minutes: 25,
    color: '#e06d53',
    glowHex: 0xffb396,
    screenAccent: '#ff9e7d',
  },
  sprint45: {
    id: 'sprint45',
    title: '45 分鐘衝刺',
    spineText: '45 MIN  SPRINT',
    shortCode: 'TAPE B • SPRINT RUN',
    durationSec: 45 * 60,
    minutes: 45,
    color: '#e2a547',
    glowHex: 0xffd082,
    screenAccent: '#ffd17a',
  },
  break5: {
    id: 'break5',
    title: '5 分鐘休息',
    spineText: '05 MIN  BREAK',
    shortCode: 'TAPE C • COZY BREAK',
    durationSec: 5 * 60,
    minutes: 5,
    color: '#6fa083',
    glowHex: 0x9fd8b5,
    screenAccent: '#9ce0b8',
  },
};

/**
 * 建立 CRT 電視螢幕動態 Canvas 貼圖控制器
 * 支援：即時倒數數字、綁定任務顯示、復古掃描線與微微 VHS 雜訊/滾動條特效
 */
export function createCrtScreenController() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  let currentState = {
    modeKey: 'focus25',
    remainingSec: VHS_MODES.focus25.durationSec,
    isRunning: false,
    boundTaskTitle: '',
    isNight: false,
  };

  function setState(partial) {
    currentState = { ...currentState, ...partial };
    renderFrame(performance.now() * 0.001);
  }

  function renderFrame(timeSec = 0) {
    const { modeKey, remainingSec, isRunning, boundTaskTitle, isNight } = currentState;
    const mode = VHS_MODES[modeKey] || VHS_MODES.focus25;
    const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
    const secs = String(remainingSec % 60).padStart(2, '0');

    // CRT 螢幕底色（夜晚時更偏暖暗復古色調）
    const bgGrad = ctx.createRadialGradient(256, 192, 35, 256, 192, 300);
    if (isNight) {
      bgGrad.addColorStop(0, '#332820');
      bgGrad.addColorStop(1, '#120f0d');
    } else {
      bgGrad.addColorStop(0, '#2a3335');
      bgGrad.addColorStop(1, '#14191b');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 384);

    // 內框線
    ctx.strokeStyle = isNight ? 'rgba(255, 214, 153, 0.22)' : 'rgba(255, 245, 228, 0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 464, 336);

    // 左上角 VHS 狀態（運行時帶輕微閃爍點）
    const blink = Math.floor(timeSec * 2) % 2 === 0;
    ctx.fillStyle = mode.screenAccent;
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(isRunning ? (blink ? 'PLAY  ▶ ●' : 'PLAY  ▶  ') : 'STANDBY ❚❚', 42, 66);

    // 右上角頻道
    ctx.fillStyle = '#e7decb';
    ctx.font = '20px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(isNight ? 'NIGHT • CH-03' : 'DAY • CH-03', 468, 64);

    // 中央大型倒數時間（加一點點復古 VHS RGB 微抖動）
    const jitterX = isRunning && Math.random() > 0.92 ? (Math.random() - 0.5) * 3 : 0;
    ctx.font = 'bold 116px monospace';
    ctx.textAlign = 'center';

    // 極淡的色差殘影
    ctx.fillStyle = 'rgba(255, 130, 100, 0.22)';
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX + 2, 214);
    ctx.fillStyle = 'rgba(120, 225, 255, 0.18)';
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX - 2, 214);

    ctx.fillStyle = isNight ? '#ffe9c4' : '#fff5e4';
    ctx.shadowColor = isNight ? '#ffb85c' : mode.screenAccent;
    ctx.shadowBlur = isNight ? 24 : 18;
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX, 214);
    ctx.shadowBlur = 0;

    // 錄影帶模式
    ctx.fillStyle = mode.screenAccent;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(mode.shortCode, 256, 272);

    // 若有綁定待辦任務，於螢幕下方顯示
    ctx.fillStyle = 'rgba(255, 244, 226, 0.85)';
    ctx.font = '19px sans-serif';
    if (boundTaskTitle) {
      const clipped =
        boundTaskTitle.length > 18 ? `${boundTaskTitle.slice(0, 18)}…` : boundTaskTitle;
      ctx.fillText(`🎯 ${clipped}`, 256, 314);
    } else {
      ctx.fillStyle = 'rgba(255, 243, 224, 0.62)';
      ctx.font = '18px monospace';
      ctx.fillText('(=^･ω･^=)  CLICK A VHS TAPE TO PLAY', 256, 314);
    }

    // 緩慢向下滾動的復古 CRT 掃描光帶
    const rollY = (timeSec * 48) % 420 - 36;
    const rollGrad = ctx.createLinearGradient(0, rollY, 0, rollY + 34);
    rollGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rollGrad.addColorStop(0.5, 'rgba(255, 248, 232, 0.065)');
    rollGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rollGrad;
    ctx.fillRect(0, rollY, 512, 34);

    // 細緻 VHS 雜訊微粒
    for (let i = 0; i < 65; i++) {
      const nx = Math.random() * 512;
      const ny = Math.random() * 384;
      const nw = 2 + Math.random() * 14;
      const alpha = 0.04 + Math.random() * 0.08;
      ctx.fillStyle = `rgba(255, 246, 230, ${alpha})`;
      ctx.fillRect(nx, ny, nw, 2);
    }

    // 水平復古掃描線
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < 384; y += 6) {
      ctx.fillRect(0, y, 512, 2);
    }

    texture.needsUpdate = true;
  }

  renderFrame(0);

  return { texture, setState, renderFrame };
}

/**
 * 1. 建立復古 CRT 電視機
 */
function createCrtTv() {
  const tvGroup = new THREE.Group();
  tvGroup.name = 'RetroCrtTv';

  const bodyCreamMat = new THREE.MeshStandardMaterial({
    color: 0xe3d6c1,
    roughness: 0.62,
    metalness: 0.05,
  });
  const backShellMat = new THREE.MeshStandardMaterial({
    color: 0xb7a48c,
    roughness: 0.72,
  });
  const bezelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3b332d,
    roughness: 0.68,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc9c2b8,
    roughness: 0.3,
    metalness: 0.78,
  });

  const footGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.025, 10);
  [
    [-0.32, 0.0125, 0.2],
    [0.32, 0.0125, 0.2],
    [-0.32, 0.0125, -0.18],
    [0.32, 0.0125, -0.18],
  ].forEach(([x, y, z]) => {
    const foot = new THREE.Mesh(footGeo, bezelDarkMat);
    foot.position.set(x, y, z);
    tvGroup.add(foot);
  });

  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.44), bodyCreamMat);
  mainBox.position.set(0, 0.36, 0.04);
  mainBox.castShadow = true;
  mainBox.receiveShadow = true;
  tvGroup.add(mainBox);

  const rearTube = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.50, 0.22), backShellMat);
  rearTube.position.set(0, 0.35, -0.25);
  rearTube.castShadow = true;
  rearTube.receiveShadow = true;
  tvGroup.add(rearTube);

  const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.50, 0.04), bezelDarkMat);
  screenBezel.position.set(-0.075, 0.37, 0.255);
  tvGroup.add(screenBezel);

  const screenController = createCrtScreenController();
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenController.texture,
    emissiveMap: screenController.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.08,
  });
  const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.41), screenMat);
  screenPlane.position.set(-0.075, 0.37, 0.278);
  tvGroup.add(screenPlane);

  const ctrlPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.50, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x51463d, roughness: 0.7 })
  );
  ctrlPanel.position.set(0.315, 0.37, 0.258);
  tvGroup.add(ctrlPanel);

  const dialGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.03, 14);
  [0.52, 0.42].forEach((dy) => {
    const dial = new THREE.Mesh(dialGeo, bodyCreamMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0.315, dy, 0.278);
    tvGroup.add(dial);
  });

  const powerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xff8c66,
      emissive: 0xff6e42,
      emissiveIntensity: 1.5,
    })
  );
  powerLed.position.set(0.315, 0.33, 0.275);
  tvGroup.add(powerLed);

  for (let i = 0; i < 5; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.012, 0.01), bezelDarkMat);
    slat.position.set(0.315, 0.16 + i * 0.026, 0.272);
    tvGroup.add(slat);
  }

  const antennaBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 0.025, 10),
    bezelDarkMat
  );
  antennaBase.position.set(0.18, 0.71, -0.11);
  tvGroup.add(antennaBase);

  [-1, 1].forEach((dir) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.36, 8), metalMat);
    rod.position.set(0.18 + dir * 0.085, 0.86, -0.14);
    rod.rotation.z = -dir * 0.42;
    rod.rotation.x = -0.18;
    tvGroup.add(rod);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), metalMat);
    tip.position.set(0.18 + dir * 0.16, 1.02, -0.17);
    tvGroup.add(tip);
  });

  return {
    tvGroup,
    screenController,
    screenMat,
    tvTopY: 0.7,
  };
}

/**
 * 2. 建立趴在電視機上的可愛 Low-poly 小貓（點擊可觸發 Q 彈跳動動畫）
 */
function createLowPolyCat() {
  const catGroup = new THREE.Group();
  catGroup.name = 'LowPolyCat';

  const gingerMat = new THREE.MeshStandardMaterial({
    color: 0xedb97d,
    roughness: 0.85,
    flatShading: true,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd69352,
    roughness: 0.86,
    flatShading: true,
  });
  const creamFurMat = new THREE.MeshStandardMaterial({
    color: 0xfff3e2,
    roughness: 0.88,
    flatShading: true,
  });
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xf19fa0,
    roughness: 0.75,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x35261d,
    roughness: 0.4,
  });

  // 彈跳控制群組
  const bouncePivot = new THREE.Group();
  catGroup.add(bouncePivot);

  const bodyPivot = new THREE.Group();
  bouncePivot.add(bodyPivot);

  const bodyMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.165, 1), gingerMat);
  bodyMesh.scale.set(1.22, 0.72, 0.92);
  bodyMesh.position.set(-0.02, 0.105, -0.02);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyPivot.add(bodyMesh);

  [-0.08, -0.01, 0.06].forEach((sx) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.02, 0.16), stripeMat);
    stripe.position.set(sx, 0.215, -0.02);
    stripe.rotation.z = 0.05;
    bodyPivot.add(stripe);
  });

  const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), creamFurMat);
  chest.scale.set(0.95, 0.78, 0.7);
  chest.position.set(0.11, 0.085, 0.06);
  bodyPivot.add(chest);

  const pawGeo = new THREE.IcosahedronGeometry(0.044, 1);
  [
    [0.14, 0.032, 0.13],
    [0.04, 0.032, 0.15],
  ].forEach(([px, py, pz]) => {
    const paw = new THREE.Mesh(pawGeo, creamFurMat);
    paw.scale.set(1.1, 0.65, 1.25);
    paw.position.set(px, py, pz);
    paw.castShadow = true;
    bouncePivot.add(paw);
  });

  const headGroup = new THREE.Group();
  headGroup.position.set(0.14, 0.195, 0.085);
  headGroup.rotation.set(0.14, -0.25, -0.06);
  bodyPivot.add(headGroup);

  const headMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.105, 1), gingerMat);
  headMesh.scale.set(1.06, 0.94, 0.98);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const muzzle = new THREE.Mesh(new THREE.IcosahedronGeometry(0.048, 1), creamFurMat);
  muzzle.scale.set(1.15, 0.72, 0.72);
  muzzle.position.set(0, -0.025, 0.082);
  headGroup.add(muzzle);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.016, 3), pinkMat);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.z = Math.PI;
  nose.position.set(0, -0.008, 0.112);
  headGroup.add(nose);

  const earOuterGeo = new THREE.ConeGeometry(0.042, 0.082, 4);
  const earInnerGeo = new THREE.ConeGeometry(0.024, 0.052, 4);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earOuterGeo, gingerMat);
    ear.position.set(side * 0.062, 0.095, -0.005);
    ear.rotation.z = -side * 0.28;
    ear.rotation.y = side * 0.25;
    ear.castShadow = true;
    headGroup.add(ear);

    const innerEar = new THREE.Mesh(earInnerGeo, pinkMat);
    innerEar.position.set(side * 0.06, 0.092, 0.014);
    innerEar.rotation.z = -side * 0.28;
    innerEar.rotation.y = side * 0.25;
    headGroup.add(innerEar);
  });

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.01), eyeMat);
    eye.position.set(side * 0.042, 0.014, 0.095);
    eye.rotation.z = -side * 0.12;
    headGroup.add(eye);
  });

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.18, 0.08, 0.04);
  bouncePivot.add(tailPivot);

  const tailSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.16, 7), gingerMat);
  tailSeg1.position.set(-0.04, -0.01, 0.08);
  tailSeg1.rotation.x = 1.1;
  tailSeg1.rotation.z = 0.22;
  tailSeg1.castShadow = true;
  tailPivot.add(tailSeg1);

  const tailSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.019, 0.18, 7), stripeMat);
  tailSeg2.position.set(-0.06, -0.11, 0.16);
  tailSeg2.rotation.x = 0.18;
  tailSeg2.castShadow = true;
  tailPivot.add(tailSeg2);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.021, 7, 7), creamFurMat);
  tailTip.position.set(-0.06, -0.20, 0.175);
  tailPivot.add(tailTip);

  // 所有網格標記為可點擊互動的貓咪彩蛋
  const interactiveMeshes = [];
  catGroup.traverse((child) => {
    if (child.isMesh) {
      child.userData = { interactiveType: 'cat' };
      interactiveMeshes.push(child);
    }
  });

  // Q 彈跳動動畫狀態
  let bounceTimer = -1;
  const BOUNCE_DURATION = 0.72;

  function triggerBounce() {
    bounceTimer = 0;
  }

  function updateAnimation(delta, elapsed) {
    // 基礎呼吸與搖尾
    let tailSpeed = 1.9;
    let tailAmp = 0.16;

    if (bounceTimer >= 0) {
      bounceTimer += delta;
      const p = Math.min(bounceTimer / BOUNCE_DURATION, 1);

      // Q 彈跳躍弧線 + 擠壓伸展（Squash & Stretch）
      const jumpArc = Math.sin(p * Math.PI);
      const dampedBounce = Math.sin(p * Math.PI * 3) * (1 - p);

      bouncePivot.position.y = Math.max(0, jumpArc * 0.17);
      const stretchY = 1 + jumpArc * 0.24 - Math.max(0, -dampedBounce) * 0.18;
      const squashXZ = 1 / Math.sqrt(Math.max(0.65, stretchY));
      bouncePivot.scale.set(squashXZ, stretchY, squashXZ);

      // 開心微點頭與加速搖尾巴
      headGroup.rotation.x = 0.14 - jumpArc * 0.24;
      tailSpeed = 12;
      tailAmp = 0.34;

      if (p >= 1) {
        bounceTimer = -1;
        bouncePivot.position.y = 0;
        bouncePivot.scale.set(1, 1, 1);
        headGroup.rotation.x = 0.14;
      }
    }

    bodyPivot.scale.y = 1 + Math.sin(elapsed * 2.1) * 0.032;
    headGroup.rotation.z = -0.06 + Math.sin(elapsed * 1.1) * 0.035;
    tailPivot.rotation.z = Math.sin(elapsed * tailSpeed) * tailAmp;
  }

  return {
    catGroup,
    interactiveMeshes,
    triggerBounce,
    updateAnimation,
  };
}

/**
 * 製作單捲 VHS 錄影帶書背貼紙紋理
 */
function createVhsSpineTexture(mode) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = mode.color;
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = '#fbf4e7';
  ctx.fillRect(28, 22, 360, 84);

  ctx.fillStyle = mode.color;
  ctx.fillRect(42, 36, 12, 56);

  ctx.fillStyle = '#3f3026';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(mode.spineText, 70, 64);

  ctx.fillStyle = 'rgba(255, 250, 242, 0.9)';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VHS', 448, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 3. 建立 3 捲可平滑飛進電視機下方卡槽的 VHS 錄影帶
 */
function createVhsStack(stackOrigin, vcrSlotWorldPos) {
  const stackGroup = new THREE.Group();
  stackGroup.name = 'VhsTapeStack';
  stackGroup.position.copy(stackOrigin);

  // 將世界座標的卡槽位置轉換到 stackGroup 的局部座標系
  const slotLocalPos = vcrSlotWorldPos.clone().sub(stackOrigin);
  const slotApproachPos = slotLocalPos.clone().add(new THREE.Vector3(0, 0.01, 0.44));
  const slotInsertedPos = slotLocalPos.clone().add(new THREE.Vector3(0, 0, -0.14));

  const order = ['break5', 'sprint45', 'focus25'];
  const tapeWidth = 0.39;
  const tapeHeight = 0.068;
  const tapeDepth = 0.23;

  const tapeEntries = [];
  let insertedModeKey = null;

  order.forEach((modeKey, idx) => {
    const mode = VHS_MODES[modeKey];
    const tapeGroup = new THREE.Group();
    tapeGroup.name = `VhsTape_${modeKey}`;

    const spineTex = createVhsSpineTexture(mode);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(mode.color),
      roughness: 0.72,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      map: spineTex,
      roughness: 0.65,
    });

    const materials = [bodyMat, bodyMat, bodyMat, bodyMat, spineMat, bodyMat];
    const sleeveMesh = new THREE.Mesh(
      new THREE.BoxGeometry(tapeWidth, tapeHeight, tapeDepth),
      materials
    );
    sleeveMesh.castShadow = true;
    sleeveMesh.receiveShadow = true;
    sleeveMesh.userData = { interactiveType: 'vhs', modeKey };
    tapeGroup.add(sleeveMesh);

    const innerCassette = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, tapeHeight - 0.012, tapeDepth - 0.018),
      new THREE.MeshStandardMaterial({ color: 0x2c2623, roughness: 0.6 })
    );
    innerCassette.position.set(tapeWidth / 2 + 0.008, 0, 0);
    innerCassette.userData = { interactiveType: 'vhs', modeKey };
    tapeGroup.add(innerCassette);

    const basePos = new THREE.Vector3(
      [0.0, 0.018, -0.012][idx],
      tapeHeight / 2 + idx * (tapeHeight + 0.002),
      [0.0, -0.012, 0.008][idx]
    );
    const baseRotY = [-0.07, 0.09, -0.04][idx];

    tapeGroup.position.copy(basePos);
    tapeGroup.rotation.y = baseRotY;
    stackGroup.add(tapeGroup);

    tapeEntries.push({
      modeKey,
      group: tapeGroup,
      basePos,
      baseRotY,
      state: 'stacked', // 'stacked' | 'inserting' | 'inserted' | 'ejecting'
      animProgress: 0,
      onInsertDone: null,
    });
  });

  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  /**
   * 啟動某捲錄影帶飛進卡槽的動畫；若先前已有另一捲在裡面會先自動退帶
   */
  function insertTape(modeKey, onInsertedCallback = null) {
    tapeEntries.forEach((entry) => {
      if (entry.modeKey === modeKey) {
        if (entry.state === 'inserted') {
          if (onInsertedCallback) onInsertedCallback();
          return;
        }
        entry.state = 'inserting';
        entry.animProgress = 0;
        entry.onInsertDone = onInsertedCallback;
      } else if (entry.state === 'inserted' || entry.state === 'inserting') {
        entry.state = 'ejecting';
        entry.animProgress = 0;
        entry.onInsertDone = null;
      }
    });
    insertedModeKey = modeKey;
  }

  /**
   * 將目前插入的錄影帶平滑退出回到矮櫃堆疊處
   */
  function ejectAll() {
    tapeEntries.forEach((entry) => {
      if (entry.state === 'inserted' || entry.state === 'inserting') {
        entry.state = 'ejecting';
        entry.animProgress = 0;
        entry.onInsertDone = null;
      }
    });
    insertedModeKey = null;
  }

  /**
   * 每幀更新錄影帶懸停與飛入/退帶平滑路徑
   */
  function updateAnimation(delta, hoveredModeKey, activeModeKey) {
    tapeEntries.forEach((entry) => {
      if (entry.state === 'stacked') {
        const isHovered = entry.modeKey === hoveredModeKey;
        const isSelected = entry.modeKey === activeModeKey && insertedModeKey !== entry.modeKey;
        const targetZ = entry.basePos.z + (isHovered ? 0.085 : isSelected ? 0.035 : 0);
        entry.group.position.x = THREE.MathUtils.lerp(entry.group.position.x, entry.basePos.x, 0.16);
        entry.group.position.y = THREE.MathUtils.lerp(entry.group.position.y, entry.basePos.y, 0.16);
        entry.group.position.z = THREE.MathUtils.lerp(entry.group.position.z, targetZ, 0.16);
        entry.group.rotation.y = THREE.MathUtils.lerp(entry.group.rotation.y, entry.baseRotY, 0.16);
        entry.group.rotation.x = THREE.MathUtils.lerp(entry.group.rotation.x, 0, 0.16);
        entry.group.scale.setScalar(THREE.MathUtils.lerp(entry.group.scale.x, 1, 0.16));
        entry.group.visible = true;
      } else if (entry.state === 'inserting') {
        entry.animProgress = Math.min(entry.animProgress + delta / 0.92, 1);
        const t = entry.animProgress;

        if (t < 0.68) {
          // 階段一：優雅弧線從矮櫃飛到卡槽正前方對齊
          const u = easeInOutCubic(t / 0.68);
          entry.group.position.lerpVectors(entry.basePos, slotApproachPos, u);
          // 加上一道柔和拋物線微抬升避免擦過桌面
          entry.group.position.y += Math.sin(u * Math.PI) * 0.24;
          entry.group.position.z += Math.sin(u * Math.PI) * 0.22;
          entry.group.rotation.y = THREE.MathUtils.lerp(entry.baseRotY, 0, u);
          entry.group.rotation.x = Math.sin(u * Math.PI) * 0.14;
          entry.group.scale.setScalar(1);
          entry.group.visible = true;
        } else {
          // 階段二：筆直滑進 VHS 卡槽內部
          const u = easeInOutCubic((t - 0.68) / 0.32);
          entry.group.position.lerpVectors(slotApproachPos, slotInsertedPos, u);
          entry.group.rotation.set(0, 0, 0);
          entry.group.scale.setScalar(THREE.MathUtils.lerp(1, 0.86, u));
        }

        if (t >= 1) {
          entry.state = 'inserted';
          entry.group.visible = false;
          entry.group.children.forEach((child) => {
            child.visible = false;
          });
          if (entry.onInsertDone) {
            const cb = entry.onInsertDone;
            entry.onInsertDone = null;
            cb();
          }
        }
      } else if (entry.state === 'ejecting') {
        entry.group.visible = true;
        entry.group.children.forEach((child) => {
          child.visible = true;
        });
        entry.animProgress = Math.min(entry.animProgress + delta / 0.72, 1);
        const t = entry.animProgress;

        if (t < 0.32) {
          const u = easeInOutCubic(t / 0.32);
          entry.group.position.lerpVectors(slotInsertedPos, slotApproachPos, u);
          entry.group.scale.setScalar(THREE.MathUtils.lerp(0.86, 1, u));
        } else {
          const u = easeInOutCubic((t - 0.32) / 0.68);
          entry.group.position.lerpVectors(slotApproachPos, entry.basePos, u);
          entry.group.position.y += Math.sin(u * Math.PI) * 0.2;
          entry.group.position.z += Math.sin(u * Math.PI) * 0.18;
          entry.group.rotation.y = THREE.MathUtils.lerp(0, entry.baseRotY, u);
          entry.group.scale.setScalar(1);
        }

        if (t >= 1) {
          entry.state = 'stacked';
          entry.group.position.copy(entry.basePos);
          entry.group.rotation.set(0, entry.baseRotY, 0);
          entry.group.scale.setScalar(1);
        }
      }
    });
  }

  return {
    stackGroup,
    tapeEntries,
    insertTape,
    ejectAll,
    updateAnimation,
    getInsertedModeKey: () => insertedModeKey,
  };
}

/**
 * 4. 建立復古奶油風小檯燈（點擊切換白天 / 夜晚模式）
 */
function createDeskLamp() {
  const lampGroup = new THREE.Group();
  lampGroup.name = 'CozyDeskLamp';

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa461,
    roughness: 0.38,
    metalness: 0.55,
  });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xf7e3b7,
    emissive: new THREE.Color(0xffb454),
    emissiveIntensity: 0.22,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: new THREE.Color(0xffc366),
    emissiveIntensity: 0.9,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.035, 20), brassMat);
  base.position.y = 0.0175;
  base.castShadow = true;
  base.receiveShadow = true;
  lampGroup.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.36, 12), brassMat);
  stem.position.y = 0.21;
  stem.castShadow = true;
  lampGroup.add(stem);

  const shade = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    shadeMat
  );
  shade.position.y = 0.36;
  lampGroup.add(shade);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), brassMat);
  finial.position.y = 0.545;
  lampGroup.add(finial);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), bulbMat);
  bulb.position.y = 0.38;
  lampGroup.add(bulb);

  lampGroup.traverse((child) => {
    if (child.isMesh) {
      child.userData = { interactiveType: 'lamp' };
    }
  });

  function applyNightFactor(t) {
    shadeMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 1.05, t);
    bulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.75, 2.8, t);
  }

  return {
    lampGroup,
    shadeMat,
    bulbMat,
    applyNightFactor,
  };
}

/**
 * 5. 建立溫馨植物盆栽
 */
function createPottedPlant() {
  const plantGroup = new THREE.Group();
  plantGroup.name = 'CozyPottedPlant';

  const potMat = new THREE.MeshStandardMaterial({ color: 0xd99b78, roughness: 0.82 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6b596, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x523e2e, roughness: 0.96 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4d7352, roughness: 0.85 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.38, 14), potMat);
  pot.position.y = 0.19;
  pot.castShadow = true;
  pot.receiveShadow = true;
  plantGroup.add(pot);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.065, 14), rimMat);
  rim.position.y = 0.37;
  rim.castShadow = true;
  plantGroup.add(rim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.03, 14), soilMat);
  soil.position.y = 0.365;
  plantGroup.add(soil);

  const foliageGroup = new THREE.Group();
  foliageGroup.position.y = 0.36;
  plantGroup.add(foliageGroup);

  const leafColors = [0x5d8d67, 0x6ea177, 0x4f7d59, 0x7cb083];
  const leafSpecs = [
    { angle: 0.2, tilt: 0.42, h: 0.46, size: 0.18 },
    { angle: 1.15, tilt: 0.55, h: 0.38, size: 0.16 },
    { angle: 2.1, tilt: 0.48, h: 0.52, size: 0.19 },
    { angle: 3.1, tilt: 0.52, h: 0.41, size: 0.17 },
    { angle: 4.2, tilt: 0.45, h: 0.55, size: 0.2 },
    { angle: 5.2, tilt: 0.58, h: 0.36, size: 0.16 },
    { angle: 0.65, tilt: 0.22, h: 0.64, size: 0.17 },
    { angle: 3.7, tilt: 0.25, h: 0.61, size: 0.16 },
  ];

  leafSpecs.forEach((spec, idx) => {
    const branch = new THREE.Group();
    branch.rotation.y = spec.angle;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, spec.h, 6), stemMat);
    stem.position.set(Math.sin(spec.tilt) * spec.h * 0.4, Math.cos(spec.tilt) * spec.h * 0.5, 0);
    stem.rotation.z = -spec.tilt;
    stem.castShadow = true;
    branch.add(stem);

    const leafMat = new THREE.MeshStandardMaterial({
      color: leafColors[idx % leafColors.length],
      roughness: 0.78,
      flatShading: true,
    });
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(spec.size, 1), leafMat);
    leaf.scale.set(1.25, 0.22, 0.78);
    leaf.position.set(Math.sin(spec.tilt) * spec.h * 0.85, Math.cos(spec.tilt) * spec.h * 0.96, 0);
    leaf.rotation.z = -spec.tilt * 0.75;
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    branch.add(leaf);

    foliageGroup.add(branch);
  });

  return { plantGroup, foliageGroup };
}

/**
 * 組合並擺放所有角落核心道具
 */
export function createProps(scene, cabinetTopY = 0.78, vcrSlotWorldPos = new THREE.Vector3(-0.26, 0.57, -1.03)) {
  const propsGroup = new THREE.Group();
  propsGroup.name = 'CozyProps';

  // 1. 矮櫃中央：復古 CRT 電視機
  const { tvGroup, screenController, screenMat, tvTopY } = createCrtTv();
  tvGroup.position.set(-0.22, cabinetTopY, -1.46);
  propsGroup.add(tvGroup);

  // 2. 電視機頂部：可互動 Q 彈小貓
  const cat = createLowPolyCat();
  cat.catGroup.position.set(-0.24, cabinetTopY + tvTopY, -1.42);
  propsGroup.add(cat.catGroup);

  // 3. 電視機右側：3 捲可飛入卡槽的 VHS 錄影帶
  const vhsOrigin = new THREE.Vector3(0.58, cabinetTopY, -1.36);
  const vhs = createVhsStack(vhsOrigin, vcrSlotWorldPos);
  propsGroup.add(vhs.stackGroup);

  // 4. 電視機左側：晝夜切換小檯燈
  const lamp = createDeskLamp();
  lamp.lampGroup.position.set(-1.05, cabinetTopY, -1.46);
  propsGroup.add(lamp.lampGroup);

  // 5. 矮櫃左旁地板：植物盆栽
  const plant = createPottedPlant();
  plant.plantGroup.position.set(-1.95, 0, -1.48);
  propsGroup.add(plant.plantGroup);

  scene.add(propsGroup);

  // 收集可互動的 3D 物件（VHS 錄影帶、小檯燈、小貓）
  const interactiveMeshes = [
    ...vhs.stackGroup.children.flatMap((g) => g.children),
    ...lamp.lampGroup.children,
    ...cat.interactiveMeshes,
  ];

  function applyNightFactor(t) {
    lamp.applyNightFactor(t);
    screenMat.emissiveIntensity = THREE.MathUtils.lerp(0.76, 1.25, t);
  }

  return {
    propsGroup,
    placeholders: {
      crtTv: tvGroup,
      cat: cat.catGroup,
      vhsTapes: vhs.stackGroup,
      deskLamp: lamp.lampGroup,
      plant: plant.plantGroup,
    },
    screenController,
    cat,
    vhs,
    lamp,
    plant,
    interactiveMeshes,
    applyNightFactor,
  };
}
