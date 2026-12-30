import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';
import { setupLighting } from './scene/lighting.js';
import { createRoom } from './scene/createRoom.js';
import { createProps, VHS_MODES } from './scene/createProps.js';
import { loadRoomGlbScene } from './scene/loadModels.js';
import { storageService } from './services/storageService.js';
import { audioEngine } from './services/audioEngine.js';
import { initAuthModal } from './ui/authModal.js';
import { createDashboardUI } from './ui/dashboardUI.js';
import { showToast } from './ui/toast.js';

// ============================================================================
// 1. 初始化滿版 3D 場景、電影感相機與渲染器
// ============================================================================
const canvas = document.querySelector('#scene-canvas');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf6ede0);
scene.fog = new THREE.Fog(0xf6ede0, 11.5, 22.0);

const camera = new THREE.PerspectiveCamera(
  37,
  window.innerWidth / window.innerHeight,
  0.15,
  60
);
camera.position.set(0.62, 1.82, 4.15);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true; // 支援裁切隱藏合併在貓咪底部的圓形底座
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// ============================================================================
// 2. OrbitControls 安全視角限制（正面小幅度旋轉與縮放，絕不穿牆、不入地、不進天花板）
// ============================================================================
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.06, 1.24, -1.08);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minAzimuthAngle = -0.36;
controls.maxAzimuthAngle = 0.42;
controls.minPolarAngle = Math.PI * 0.30; // 不穿進天花板
controls.maxPolarAngle = Math.PI * 0.52; // 不鑽到地板下
controls.minDistance = 2.4;
controls.maxDistance = 5.2;
controls.update();

// ============================================================================
// 3. 建立燈光系統與動態場景控制器（優先載入 Blender public/models/room.glb）
// ============================================================================
const lighting = setupLighting(scene);

// 統一的場景介面：優先綁定 Blender room.glb，僅在載入失敗時自動降級至幾何體佔位
let activeRig = null;

/**
 * 若 Blender GLB 檔案缺失或讀取失敗時的備援幾何體場景
 */
function buildFallbackPlaceholderRig() {
  const room = createRoom(scene);
  const props = createProps(scene, room.cabinetTopY, room.vcrSlotWorldPos);
  return {
    screenController: props.screenController,
    vhs: props.vhs,
    cat: props.cat,
    interactiveMeshes: props.interactiveMeshes,
    bookshelfAnchor: null,
    objects: props.placeholders,
    applyNightFactor(t) {
      room.applyNightFactor(t);
      props.applyNightFactor(t);
    },
    updateAmbient(delta, elapsed) {
      props.cat.updateAnimation(delta, elapsed);
      props.plant.foliageGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.02;
      room.clouds.forEach((cloud) => {
        cloud.group.position.x = cloud.baseX + Math.sin(elapsed * cloud.speed + cloud.baseX) * 0.45;
      });
    },
    setVcrRunningLed(isRunning) {
      room.vcrLedMat.emissive.setHex(isRunning ? 0x57e389 : 0xffaa5c);
    },
  };
}

// ============================================================================
// 4. 核心應用狀態（番茄鐘、錄影帶插帶、晝夜模式）
// ============================================================================
const savedSettings = storageService.getSettings();
const appState = {
  modeKey: 'focus25',
  remainingSec: VHS_MODES.focus25.durationSec,
  isRunning: false,
  isInserted: false,
  boundTaskTitle: '',
  isNight: savedSettings.theme === 'dark',
  nightFactor: savedSettings.theme === 'dark' ? 1 : 0,
};

function syncCrtAndUi() {
  const mode = VHS_MODES[appState.modeKey] || VHS_MODES.focus25;

  if (activeRig) {
    activeRig.screenController.setState({
      modeKey: appState.modeKey,
      remainingSec: appState.remainingSec,
      isRunning: appState.isRunning,
      boundTaskTitle: appState.boundTaskTitle,
      isNight: appState.isNight,
    });
    activeRig.setVcrRunningLed?.(appState.isRunning);
  }

  lighting.crtGlowLight.color.setHex(appState.isNight ? 0xffc67c : mode.glowHex);

  dashboardUI.updateTimerDisplay({
    modeKey: appState.modeKey,
    remainingSec: appState.remainingSec,
    isRunning: appState.isRunning,
    isInserted: appState.isInserted,
  });
}

function insertAndStartVhs(modeKey) {
  const mode = VHS_MODES[modeKey];
  if (!mode || !activeRig) return;

  dashboardUI.dismissHero();
  appState.modeKey = modeKey;
  appState.remainingSec = mode.durationSec;
  appState.isRunning = false;
  appState.isInserted = true;

  audioEngine.playVhsInsert();
  showToast(`正在插入「${mode.title}」錄影帶...`, 'info', 2100);
  syncCrtAndUi();

  activeRig.vhs.insertTape(modeKey, () => {
    appState.isRunning = true;
    syncCrtAndUi();
    showToast(`已啟動 ${mode.title}，安靜專注吧`, 'success', 2500);
  });
}

function toggleDayNight() {
  appState.isNight = !appState.isNight;
  audioEngine.playLampSwitch();
  storageService.updateSettings({ theme: appState.isNight ? 'dark' : 'light' });
  dashboardUI.updateThemeDisplay(appState.isNight);
  syncCrtAndUi();
  showToast(
    appState.isNight ? '已切換為夜晚微醺模式' : '已切換為暖奶油白天模式',
    'info',
    2200
  );
}

function handlePomodoroCompleted() {
  const mode = VHS_MODES[appState.modeKey] || VHS_MODES.focus25;
  appState.isRunning = false;
  appState.isInserted = false;
  activeRig?.vhs.ejectAll();
  audioEngine.playCompleteChime();

  const boundTask = dashboardUI.getBoundTask();
  const createdLog = storageService.addFocusLog({
    tag: boundTask?.tag || '讀書',
    modeTitle: mode.title,
    minutes: mode.minutes,
    taskTitle: boundTask ? boundTask.title : '',
    note: `完成一捲「${mode.title}」VHS 專注時光。`,
  });
  if (boundTask) {
    storageService.updateTask(boundTask.id, {
      pomodorosDone: (boundTask.pomodorosDone || 0) + 1,
    });
  }

  appState.remainingSec = mode.durationSec;
  syncCrtAndUi();
  dashboardUI.renderAllDataViews();
  activeRig?.bookshelf?.syncLogs(storageService.getFocusLogs(), { animateLogId: createdLog.id });
  showToast(`📚 ${mode.title} 完成！已紀錄並在書架長出一本新書`, 'success', 4000);
}

// ============================================================================
// 5. 初始化 Editorial 雜誌風 UI 與會員登入彈窗
// ============================================================================
initAuthModal();

const dashboardUI = createDashboardUI({
  onSelectAndPlayVhs: (modeKey) => insertAndStartVhs(modeKey),

  onToggleTimer: () => {
    if (!appState.isInserted && !appState.isRunning) {
      insertAndStartVhs(appState.modeKey);
      return;
    }
    if (appState.remainingSec <= 0) {
      appState.remainingSec = VHS_MODES[appState.modeKey].durationSec;
    }
    appState.isRunning = !appState.isRunning;
    syncCrtAndUi();
    showToast(appState.isRunning ? '繼續專注計時' : '已暫停計時', 'info', 1800);
  },

  onResetAndEject: () => {
    const mode = VHS_MODES[appState.modeKey] || VHS_MODES.focus25;
    appState.isRunning = false;
    appState.isInserted = false;
    appState.remainingSec = mode.durationSec;
    activeRig?.vhs.ejectAll();
    syncCrtAndUi();
    showToast('已退帶並重置番茄鐘', 'info', 2000);
  },

  onManualComplete: () => {
    const mode = VHS_MODES[appState.modeKey] || VHS_MODES.focus25;
    appState.isRunning = false;
    appState.isInserted = false;
    appState.remainingSec = mode.durationSec;
    activeRig?.vhs.ejectAll();
    audioEngine.playCompleteChime();
    syncCrtAndUi();
  },

  onBindTaskChange: (task) => {
    appState.boundTaskTitle = task ? task.title : '';
    syncCrtAndUi();
  },

  onToggleDayNight: () => toggleDayNight(),

  onLogsChanged: (newLogId) => {
    activeRig?.bookshelf?.syncLogs(storageService.getFocusLogs(), {
      animateLogId: newLogId || null,
    });
  },
});

// 立即套用初始 UI 主題與基礎燈光
dashboardUI.updateThemeDisplay(appState.isNight);
lighting.applyNightFactor(appState.nightFactor);
renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 0.98, appState.nightFactor);

// 載入 Blender public/models/room.glb 取代原本幾何體佔位
loadRoomGlbScene(scene, lighting, camera, controls)
  .then((glbRig) => {
    activeRig = glbRig;
    activeRig.applyNightFactor(appState.nightFactor);
    // 依 localStorage 現有專注紀錄自動在左牆 Wall_Bookshelf 排列生成立體精裝書
    activeRig.bookshelf?.syncLogs(storageService.getFocusLogs());
    syncCrtAndUi();

    // 保留 Wall_Bookshelf 與場景物件掛載點，供日後點擊或新增閱讀筆記時動態生成 3D 筆記本
    window.__CAT_VHS_STUDIO__ = {
      scene,
      camera,
      controls,
      roomModel: glbRig.model,
      wallBookshelf: glbRig.bookshelfAnchor,
      objects: glbRig.objects,
    };
  })
  .catch((error) => {
    console.error('[Cat & VHS] 載入 public/models/room.glb 失敗，改用備援幾何體場景：', error);
    activeRig = buildFallbackPlaceholderRig();
    activeRig.applyNightFactor(appState.nightFactor);
    syncCrtAndUi();
    showToast('無法載入 room.glb，已切換為內建備援場景', 'error', 3600);
  });

// 每秒更新番茄鐘倒數
window.setInterval(() => {
  if (!appState.isRunning) return;
  if (appState.remainingSec > 0) {
    appState.remainingSec -= 1;
    if (appState.remainingSec === 0) {
      handlePomodoroCompleted();
      return;
    }
    syncCrtAndUi();
  }
}, 1000);

// ============================================================================
// 6. Raycaster 滑鼠懸停與點擊 3D 物件（Tape_25/45/5、Lamp、Cat、書架精裝書）
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-99, -99);
let hoveredModeKey = null;
let hoveredBookLogId = null;
let pointerDownPos = { x: 0, y: 0 };

function getAllInteractiveMeshes() {
  if (!activeRig) return [];
  return activeRig.getInteractiveMeshes
    ? activeRig.getInteractiveMeshes()
    : activeRig.interactiveMeshes || [];
}

function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointermove', (event) => {
  if (!activeRig) return;
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(getAllInteractiveMeshes(), false);

  if (hits.length > 0) {
    const hitData = hits[0].object.userData;
    canvas.classList.add('is-hovering');
    hoveredModeKey = hitData.interactiveType === 'vhs' ? hitData.modeKey : null;
    hoveredBookLogId = hitData.interactiveType === 'book' ? hitData.logId : null;
  } else {
    canvas.classList.remove('is-hovering');
    hoveredModeKey = null;
    hoveredBookLogId = null;
  }
});

canvas.addEventListener('pointerdown', (event) => {
  pointerDownPos = { x: event.clientX, y: event.clientY };
});

canvas.addEventListener('pointerup', (event) => {
  if (!activeRig) return;
  const dragDist = Math.hypot(
    event.clientX - pointerDownPos.x,
    event.clientY - pointerDownPos.y
  );
  if (dragDist > 6) return;

  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(getAllInteractiveMeshes(), false);
  if (hits.length === 0) return;

  dashboardUI.dismissHero();
  const hitData = hits[0].object.userData;
  if (hitData.interactiveType === 'vhs') {
    insertAndStartVhs(hitData.modeKey);
  } else if (hitData.interactiveType === 'lamp') {
    toggleDayNight();
  } else if (hitData.interactiveType === 'cat') {
    activeRig.cat.triggerBounce();
    const soundType = audioEngine.playCatSound();
    showToast(
      soundType === 'meow' ? '喵～小貓輕聲為你加油' : '呼嚕呼嚕～小貓安穩打盹中',
      'info',
      2200
    );
  } else if (hitData.interactiveType === 'book') {
    const log = activeRig.bookshelf?.getLogById(hitData.logId);
    if (log) {
      dashboardUI.openBookNoteCard(log);
    }
  }
});

// ============================================================================
// 7. 視窗縮放自適應與主動畫迴圈
// ============================================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

const clock = new THREE.Clock();
let crtNoiseAccumulator = 0;

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // 平滑晝夜燈光、星空與電影感曝光過渡
  const targetNight = appState.isNight ? 1 : 0;
  if (Math.abs(appState.nightFactor - targetNight) > 0.001) {
    appState.nightFactor = THREE.MathUtils.lerp(
      appState.nightFactor,
      targetNight,
      Math.min(1, delta * 5.2)
    );
    lighting.applyNightFactor(appState.nightFactor);
    activeRig?.applyNightFactor(appState.nightFactor);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.08, 0.98, appState.nightFactor);
  }

  if (activeRig) {
    // CRT 螢幕復古掃描線與微微雜訊即時更新（約 15 FPS）
    crtNoiseAccumulator += delta;
    if (crtNoiseAccumulator >= 0.066) {
      crtNoiseAccumulator = 0;
      activeRig.screenController.renderFrame(elapsed);
    }

    activeRig.updateAmbient(delta, elapsed);
    activeRig.vhs.updateAnimation(delta, hoveredModeKey, appState.modeKey);
    activeRig.bookshelf?.updateAnimation(delta, hoveredBookLogId);
  }

  controls.update();

  // 相機安全邊界雙重保險：確保相機永遠停留在房間內部（不穿牆、不入地、不穿出後牆）
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -2.35, 2.95);
  camera.position.y = THREE.MathUtils.clamp(camera.position.y, 0.35, 4.65);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, 0.35, 5.15);

  renderer.render(scene, camera);
}

animate();
