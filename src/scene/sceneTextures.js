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

  const moonGlow = ctx.createRadialGradient(330, 165, 16, 330, 165, 108);
  moonGlow.addColorStop(0, 'rgba(255, 244, 198, 0.85)');
  moonGlow.addColorStop(0.42, 'rgba(255, 232, 165, 0.25)');
  moonGlow.addColorStop(1, 'rgba(255, 232, 165, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, 512, 512);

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

    ctx.strokeStyle = isNight ? 'rgba(255, 214, 153, 0.22)' : 'rgba(255, 245, 228, 0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 464, 336);

    const blink = Math.floor(timeSec * 2) % 2 === 0;
    ctx.fillStyle = mode.screenAccent;
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(isRunning ? (blink ? 'PLAY  ▶ ●' : 'PLAY  ▶  ') : 'STANDBY ❚❚', 42, 66);

    ctx.fillStyle = '#e7decb';
    ctx.font = '20px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(isNight ? 'NIGHT • CH-03' : 'DAY • CH-03', 468, 64);

    const jitterX = isRunning && Math.random() > 0.92 ? (Math.random() - 0.5) * 3 : 0;
    ctx.font = 'bold 116px monospace';
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(255, 130, 100, 0.22)';
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX + 2, 214);
    ctx.fillStyle = 'rgba(120, 225, 255, 0.18)';
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX - 2, 214);

    ctx.fillStyle = isNight ? '#ffe9c4' : '#fff5e4';
    ctx.shadowColor = isNight ? '#ffb85c' : mode.screenAccent;
    ctx.shadowBlur = isNight ? 24 : 18;
    ctx.fillText(`${mins}:${secs}`, 256 + jitterX, 214);
    ctx.shadowBlur = 0;

    ctx.fillStyle = mode.screenAccent;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(mode.shortCode, 256, 272);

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

    const rollY = ((timeSec * 48) % 420) - 36;
    const rollGrad = ctx.createLinearGradient(0, rollY, 0, rollY + 34);
    rollGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rollGrad.addColorStop(0.5, 'rgba(255, 248, 232, 0.065)');
    rollGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rollGrad;
    ctx.fillRect(0, rollY, 512, 34);

    for (let i = 0; i < 65; i++) {
      const nx = Math.random() * 512;
      const ny = Math.random() * 384;
      const nw = 2 + Math.random() * 14;
      const alpha = 0.04 + Math.random() * 0.08;
      ctx.fillStyle = `rgba(255, 246, 230, ${alpha})`;
      ctx.fillRect(nx, ny, nw, 2);
    }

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
 * 動態生成寫實暖橘白虎斑貓毛皮貼圖 + 細微毛流方向凹凸貼圖（供 MeshPhysicalMaterial 使用）
 * UV 對應：u 沿貓咪身體前後（尾根 -> 脊椎 -> 頭額），v 由下腹 (0) 到背脊/頭頂 (1)
 */
export function createCatTabbyFurTextures() {
  const size = 512;

  // 1. 暖薑橘白虎斑色彩貼圖
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // 底部奶油白腹部/胸前 -> 中段暖薑橘 -> 背脊微深暖橘漸層
  const bodyGrad = ctx.createLinearGradient(0, size, 0, 0);
  bodyGrad.addColorStop(0.0, '#f5eadb');  // 下腹與胸前柔和奶油白
  bodyGrad.addColorStop(0.20, '#f2e2cb');
  bodyGrad.addColorStop(0.34, '#e5a466'); // 側腹暖杏橘過渡
  bodyGrad.addColorStop(0.62, '#d47f40'); // 主體暖薑橘
  bodyGrad.addColorStop(1.0, '#c46c31');  // 背脊暖深橘
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(0, 0, size, size);

  // 柔和有機深橘褐色虎斑條紋（只在側背與頭背呈現，保留腹部奶油白）
  const stripePositions = [0.08, 0.17, 0.27, 0.37, 0.48, 0.59, 0.70, 0.81, 0.91];
  stripePositions.forEach((uPos, idx) => {
    const baseX = uPos * size;
    const width = 18 + (idx % 3) * 8;

    ctx.save();
    ctx.beginPath();
    for (let y = 0; y <= size * 0.76; y += 12) {
      const t = y / size;
      const wave = Math.sin(t * 7.5 + idx * 1.4) * 14 + Math.cos(t * 3.8 - idx) * 7;
      if (y === 0) ctx.moveTo(baseX + wave, y);
      else ctx.lineTo(baseX + wave, y);
    }
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(122, 56, 22, 0.58)' : 'rgba(148, 72, 30, 0.44)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.filter = 'blur(5px)';
    ctx.stroke();
    ctx.restore();
  });

  // 背脊中央深橘褐縱向脊線（經典橘虎斑背線）
  const spineGrad = ctx.createLinearGradient(0, 0, 0, size * 0.34);
  spineGrad.addColorStop(0, 'rgba(116, 52, 20, 0.55)');
  spineGrad.addColorStop(1, 'rgba(116, 52, 20, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, size, size * 0.34);

  // 細密順毛筆觸（增添真實貓毛蓬鬆層次，避免色塊僵硬）
  ctx.filter = 'none';
  for (let i = 0; i < 4200; i++) {
    const hx = (Math.sin(i * 12.9898) * 0.5 + 0.5) * size;
    const hy = (Math.cos(i * 78.233) * 0.5 + 0.5) * size;
    const isBelly = hy > size * 0.72;
    const len = 7 + (i % 7);
    const angle = (i % 5 - 2) * 0.08;

    ctx.strokeStyle = isBelly
      ? `rgba(255, 248, 236, ${0.18 + (i % 4) * 0.06})`
      : i % 3 === 0
        ? 'rgba(255, 222, 178, 0.22)'
        : 'rgba(118, 56, 24, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(angle) * len, hy + Math.sin(angle) * len * 0.5 + 2.5);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  // 2. 細微毛流方向 Bump 貼圖
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 5600; i++) {
    const hx = (Math.sin(i * 45.164) * 0.5 + 0.5) * size;
    const hy = (Math.cos(i * 93.719) * 0.5 + 0.5) * size;
    const len = 8 + (i % 8);
    const shade = i % 2 === 0 ? 158 : 102;
    bCtx.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.42)`;
    bCtx.lineWidth = 1.15;
    bCtx.beginPath();
    bCtx.moveTo(hx, hy);
    bCtx.lineTo(hx + len, hy + 2.2);
    bCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * 動態生成溫潤暖奶油亞麻布料貼圖與柔和布紋 Bump（#E2D7C5）
 */
export function createWarmLinenTextures() {
  const size = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // 暖奶油亞麻主色 #E2D7C5
  ctx.fillStyle = '#e2d7c5';
  ctx.fillRect(0, 0, size, size);

  // 極細緻柔和經緯織線色差（白天溫潤不死白、夜晚柔和融進暖光）
  for (let y = 0; y < size; y += 3) {
    const alpha = 0.03 + ((y * 7) % 5) * 0.008;
    ctx.fillStyle = y % 6 === 0 ? `rgba(176, 156, 130, ${alpha})` : `rgba(248, 240, 226, ${alpha})`;
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 3) {
    const alpha = 0.025 + ((x * 11) % 5) * 0.007;
    ctx.fillStyle = x % 6 === 0 ? `rgba(168, 148, 122, ${alpha})` : `rgba(250, 243, 232, ${alpha})`;
    ctx.fillRect(x, 0, 1.5, size);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 7);
  map.needsUpdate = true;

  // 柔和亞麻織紋 Bump
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    bCtx.fillStyle = 'rgba(150, 150, 150, 0.32)';
    bCtx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 4) {
    bCtx.fillStyle = 'rgba(108, 108, 108, 0.28)';
    bCtx.fillRect(x, 0, 1.5, size);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 7);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}
