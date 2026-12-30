import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createCrtScreenController,
  createDaySkyTexture,
  createNightSkyTexture,
  createCatTabbyFurTextures,
  createWarmLinenTextures,
} from './sceneTextures.js';
import { createBookshelfManager } from './bookshelfBooks.js';

const ROOM_GLB_URL = './models/room.glb';
const CAT_GLB_URL = './models/cat.glb';

// ============================================================================
// 【寫實貓咪 cat.glb 大小、朝向與底座隱藏微調區】
// - CAT_TV_WIDTH_RATIO：貓咪寬度佔 CRT 電視機寬度的比例（0.85 ~ 0.95 之間，預設 0.88）
// - CAT_ROTATION_Y：調整貓咪面向角度（單位：弧度）
//   目前預設 0（已再轉 180° 面向鏡頭正面）；
//   若想微調角度可改成：0.25（微向右）、-0.25（微向左）或 Math.PI / 2（轉 90°）
// - CAT_MERGED_BASE_SINK_RATIO：若底座與貓咪合併為同一個網格，將整體下沉並裁切的比例（約 0.10 = 底部 10% 圓盤底座）
// ============================================================================
const CAT_TV_WIDTH_RATIO = 0.88;
const CAT_ROTATION_Y = -Math.PI / 2;
const CAT_MERGED_BASE_SINK_RATIO = 0.105;

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * 計算房間主體包圍盒（排除遠處天空板與燈光，避免誤判模型大小）
 */
function computeRoomBounds(root) {
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((child) => {
    if (!child.isMesh) return;
    if (/SkyBackdrop|Sky/i.test(child.name)) return;
    box.expandByObject(child);
  });
  return box;
}

/**
 * 自動檢查並校正 Blender 匯出模型的縮放與落地置中
 * 若未來重新匯出時單位誤設（過小或過大）或位置偏移，將自動正規化為標準房間尺度
 */
function normalizeRoomTransform(root) {
  const rawBox = computeRoomBounds(root);
  if (rawBox.isEmpty()) return { scale: 1, bounds: rawBox };

  const size = rawBox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  let appliedScale = 1;

  // 若模型過小（< 2.5m）或過大（> 11m），自動等比例縮放至約 6.0m 寬度
  if (maxDim < 2.5 || maxDim > 11.0) {
    appliedScale = 6.0 / maxDim;
    root.scale.setScalar(appliedScale);
    root.updateMatrixWorld(true);
  }

  // 確保地板精準貼齊 y = 0（不浮空、不下陷）
  const floorObj = root.getObjectByName('Floor');
  if (floorObj) {
    const floorBox = new THREE.Box3().setFromObject(floorObj);
    // Floor 頂面即為室內地面 y = 0
    if (Math.abs(floorBox.max.y) > 0.05) {
      root.position.y -= floorBox.max.y;
    }
  } else {
    const scaledBox = computeRoomBounds(root);
    if (Math.abs(scaledBox.min.y) > 0.08) {
      root.position.y -= scaledBox.min.y;
    }
  }

  // 若整體 X/Z 嚴重偏離世界原點，自動平移回中心
  const postBox = computeRoomBounds(root);
  const center = postBox.getCenter(new THREE.Vector3());
  if (Math.hypot(center.x, center.z) > 2.5) {
    root.position.x -= center.x;
    root.position.z -= center.z;
  }

  root.updateMatrixWorld(true);
  return { scale: appliedScale, bounds: computeRoomBounds(root) };
}

/**
 * 1. 補封右側牆面、踢腳線、前伸側牆與天花板，徹底杜絕任何寬螢幕或旋轉角度下露空穿幫
 */
function sealRoomRightWallAndBounds(model) {
  const backRightWall = model.getObjectByName('Wall_Back_Right');
  const backLeftWall = model.getObjectByName('Wall_Back_Left');
  const leftWall = model.getObjectByName('Wall_Left');
  const baseboardLow = model.getObjectByName('Baseboard_Back_Low');
  const floorObj = model.getObjectByName('Floor');

  // 複用 Blender 原始牆面與踢腳線材質並啟用雙面渲染，避免單面牆體在極端角度閃爍穿幫
  let wallMat = new THREE.MeshStandardMaterial({
    color: 0xf2e9db,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  if (backRightWall?.isMesh && backRightWall.material) {
    wallMat = backRightWall.material.clone();
    wallMat.side = THREE.DoubleSide;
  } else if (backLeftWall?.isMesh && backLeftWall.material) {
    wallMat = backLeftWall.material.clone();
    wallMat.side = THREE.DoubleSide;
  }

  let baseboardMat = new THREE.MeshStandardMaterial({
    color: 0xe9dfcf,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });
  if (baseboardLow?.isMesh && baseboardLow.material) {
    baseboardMat = baseboardLow.material.clone();
    baseboardMat.side = THREE.DoubleSide;
  }

  let floorMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a5a,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  if (floorObj?.isMesh && floorObj.material) {
    floorMat = floorObj.material.clone();
    floorMat.side = THREE.DoubleSide;
  }

  const rightBox = backRightWall ? new THREE.Box3().setFromObject(backRightWall) : null;
  const leftBox = leftWall ? new THREE.Box3().setFromObject(leftWall) : null;

  const rightEdgeX = rightBox ? rightBox.max.x : 3.25;
  const leftInnerX = leftBox ? leftBox.max.x : -2.65;
  const backInnerZ = rightBox ? rightBox.max.z : -1.90;
  // 拉高補封牆面至 5.6m、天花板置於 5.6m（遠高於相機最高俯角高度 ~4.3m，絕不遮擋畫面）
  const wallHeight = 5.6;
  const wallThick = 0.22;
  const roomDepthZ = 8.4;
  const sideCenterZ = backInnerZ - 0.2 + roomDepthZ / 2;

  const sealGroup = new THREE.Group();
  sealGroup.name = 'RoomBoundarySeals';

  // (A) 右側封閉牆面（緊貼後牆右端 x = rightEdgeX）
  const rightWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, roomDepthZ),
    wallMat
  );
  rightWall.name = 'Wall_Right_Sealed';
  rightWall.position.set(rightEdgeX + wallThick / 2 - 0.01, wallHeight / 2, sideCenterZ);
  rightWall.receiveShadow = true;
  sealGroup.add(rightWall);

  // 右側立體踢腳線（雙階對齊後牆踢腳線）
  const rightBaseLow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, roomDepthZ), baseboardMat);
  rightBaseLow.position.set(rightEdgeX - 0.016, 0.07, sideCenterZ);
  rightBaseLow.receiveShadow = true;
  sealGroup.add(rightBaseLow);

  const rightBaseCap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, roomDepthZ), baseboardMat);
  rightBaseCap.position.set(rightEdgeX - 0.021, 0.145, sideCenterZ);
  rightBaseCap.receiveShadow = true;
  sealGroup.add(rightBaseCap);

  // (B) 左牆向前與向上延伸（防止高仰角或大幅度右看時露空）
  const leftExt = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, wallHeight, 3.6),
    wallMat
  );
  leftExt.position.set(leftInnerX - wallThick / 2, wallHeight / 2, 4.4);
  leftExt.receiveShadow = true;
  sealGroup.add(leftExt);

  const leftTopExt = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, 2.0, roomDepthZ),
    wallMat
  );
  leftTopExt.position.set(leftInnerX - wallThick / 2, 4.7, sideCenterZ);
  sealGroup.add(leftTopExt);

  // (C) 後牆上方與右外側延伸擋板
  const backTopExt = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 2.0, wallThick),
    wallMat
  );
  backTopExt.position.set(0.8, 4.7, backInnerZ - wallThick / 2);
  sealGroup.add(backTopExt);

  const backRightExt = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, wallHeight, wallThick),
    wallMat
  );
  backRightExt.position.set(rightEdgeX + 1.3, wallHeight / 2, backInnerZ - wallThick / 2);
  sealGroup.add(backRightExt);

  // (D) 地板向前延伸（不放低矮天花板遮擋俯視相機，天花板置於安全高處 y = 5.6）
  const floorExt = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.6), floorMat);
  floorExt.rotation.x = -Math.PI / 2;
  floorExt.position.set(0.25, -0.002, 5.2);
  floorExt.receiveShadow = true;
  sealGroup.add(floorExt);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(7.6, roomDepthZ), wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0.3, wallHeight, sideCenterZ);
  sealGroup.add(ceiling);

  model.add(sealGroup);
}

/**
 * 2. 為寫實橘白虎斑貓 Cat 補上解剖學 UV、暖橘白虎斑 CanvasTexture 與 MeshPhysicalMaterial 絲絨毛感
 */
function enhanceCatTabbyMaterial(catObj) {
  if (!catObj) return;
  const { map: tabbyMap, bumpMap: furBumpMap } = createCatTabbyFurTextures();

  // 先對橘白虎斑主體網格產生乾淨平滑的身體投影 UV（確保條紋與毛流完整呈現）
  function assignAnatomicalCatUVs(geometry) {
    const pos = geometry.attributes.position;
    if (!pos) return;
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    const spanZ = Math.max(0.001, bb.max.z - bb.min.z);

    const uvArray = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // u 沿前後身體走向並柔和納入側面曲度；v 由下腹 (0) 到背脊/頭頂 (1)
      const u = ((x - bb.min.x) / spanX) * 0.85 + ((z - bb.min.z) / spanZ) * 0.15;
      const v = THREE.MathUtils.clamp((y - bb.min.y) / spanY, 0.0, 1.0);
      uvArray[i * 2] = u;
      uvArray[i * 2 + 1] = v;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
  }

  const tabbyPhysicalMat = new THREE.MeshPhysicalMaterial({
    name: 'Mat_Cat_TabbyVelvet',
    map: tabbyMap,
    bumpMap: furBumpMap,
    bumpScale: 0.008,
    roughness: 0.85,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0xffe4c4),
  });

  const creamFurPhysicalMat = new THREE.MeshPhysicalMaterial({
    name: 'Mat_Cat_CreamVelvet',
    color: new THREE.Color(0xf4eadb),
    bumpMap: furBumpMap,
    bumpScale: 0.005,
    roughness: 0.85,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0xffe4c4),
  });

  catObj.traverse((child) => {
    if (!child.isMesh) return;
    const matName = child.material?.name || '';

    // 保留濕潤粉鼻、閉合眼縫、耳內與白鬍鬚，只升級毛皮材質
    if (/Nose|Eyelid|Eye|InnerEar|Whisker/i.test(matName)) {
      return;
    }

    if (/Cream/i.test(matName)) {
      assignAnatomicalCatUVs(child.geometry);
      child.material = creamFurPhysicalMat;
    } else {
      assignAnatomicalCatUVs(child.geometry);
      child.material = tabbyPhysicalMat;
    }
  });
}

/**
 * 3. 為窗簾布料補上溫潤暖奶油亞麻色（#E2D7C5）、高 Roughness 與柔和布紋質感
 *    同時保留黑色窗簾桿與黃銅金屬吊環不覆蓋
 */
function enhanceWarmCurtainLinen(model) {
  const { map: linenMap, bumpMap: linenBumpMap } = createWarmLinenTextures();

  const warmLinenMat = new THREE.MeshPhysicalMaterial({
    name: 'Mat_Curtain_WarmLinen',
    color: new THREE.Color(0xffffff), // 基礎色由 #E2D7C5 亞麻貼圖提供
    map: linenMap,
    bumpMap: linenBumpMap,
    bumpScale: 0.0045,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xf4e8d4),
    side: THREE.DoubleSide,
  });

  function assignPlanarCurtainUVs(geometry) {
    const pos = geometry.attributes.position;
    if (!pos) return;
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    const uvArray = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvArray[i * 2] = (pos.getX(i) - bb.min.x) / spanX;
      uvArray[i * 2 + 1] = (pos.getY(i) - bb.min.y) / spanY;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
  }

  model.traverse((child) => {
    if (!child.isMesh) return;
    const inCurtainNode =
      /Curtain/i.test(child.name) || /Curtain/i.test(child.parent?.name || '');
    const matName = child.material?.name || '';

    if (!inCurtainNode && !/Curtain/i.test(matName)) return;
    // 跳過窗簾桿與金屬吊環，只調整亞麻布料本體
    if (/Iron|Brass|Metal/i.test(matName)) return;

    assignPlanarCurtainUVs(child.geometry);
    child.material = warmLinenMat;
  });
}

/**
 * 載入 Blender 製作的 public/models/room.glb 並綁定所有互動控制器：
 * - TV_Screen：掛載即時動態 Canvas 倒數計時貼圖（修正 glTF flipY）
 * - Tape_25 / Tape_45 / Tape_5：懸停滑出與飛入卡槽插帶動畫
 * - Lamp：點擊切換晝夜模式與燈罩/燈泡發光連動
 * - Cat：呼吸起伏與點擊 Q 彈跳動彩蛋
 * - Wall_Bookshelf：完整保留層級與座標，供日後動態生成 3D 閱讀筆記本
 */
export async function loadRoomGlbScene(scene, lighting, camera, controls) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(ROOM_GLB_URL);
  const model = gltf.scene;
  model.name = 'BlenderRoomScene';

  // 1. 關閉 GLB 內建過強的 Blender 原始單位燈光（改由 Three.js lighting.js 統一精準控光）
  //    但先記錄 Blender 檯燈點光源位置，讓 Three.js 檯燈暖光精準對齊！
  let lampLightAnchor = null;
  model.traverse((child) => {
    if (child.isLight) {
      if (/Lamp/i.test(child.name)) {
        lampLightAnchor = child;
      }
      child.intensity = 0;
      child.visible = false;
    }
    if (child.isMesh) {
      const isSky = /SkyBackdrop/i.test(child.name);
      child.castShadow = !isSky;
      child.receiveShadow = !isSky;

      // 柔和微調材質環境貼圖/粗糙度，並將牆面與地板設為雙面渲染避免單面閃退穿幫
      const isWallOrFloor = /Wall|Floor|Baseboard/i.test(child.name);
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        if (isWallOrFloor) m.side = THREE.DoubleSide;
      });
    }
  });

  scene.add(model);

  // 2. 自動縮放與置中校正 + 補封右側牆面杜絕穿幫
  const { bounds } = normalizeRoomTransform(model);
  sealRoomRightWallAndBounds(model);

  // 3. 抓取所有重要命名物件
  const tvScreenObj = model.getObjectByName('TV_Screen');
  const crtTvObj = model.getObjectByName('CRT_TV');
  const cabinetObj = model.getObjectByName('Wood_Cabinet');
  const tape25Obj = model.getObjectByName('Tape_25');
  const tape45Obj = model.getObjectByName('Tape_45');
  const tape5Obj = model.getObjectByName('Tape_5');
  const lampObj = model.getObjectByName('Lamp');
  const origCatObj = model.getObjectByName('Cat');
  const wallBookshelfObj = model.getObjectByName('Wall_Bookshelf');
  const skyBackdropObj = model.getObjectByName('Window_SkyBackdrop');

  // 補上暖奶油亞麻窗簾材質
  enhanceWarmCurtainLinen(model);

  // 3.5 載入外部寫實貓咪模型 public/models/cat.glb，取代並隱藏原本 room.glb 內的 Cat
  const mixers = [];
  if (gltf.animations && gltf.animations.length > 0) {
    const roomMixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach((clip) => roomMixer.clipAction(clip).play());
    mixers.push(roomMixer);
  }

  let activeCatObj = origCatObj;
  let hasExternalCatAnimations = false;
  let catClipPlane = null;

  // 先以 Box3 計算復古 CRT 電視機的實際寬度與頂部平面高度（排除天線干擾）
  let tvWidth = 0.88;
  const catAnchorWorldPos = new THREE.Vector3(-0.20, 1.48, -1.30);

  if (crtTvObj) {
    crtTvObj.updateMatrixWorld(true);
    const tvBox = new THREE.Box3().setFromObject(crtTvObj);
    const tvSize = tvBox.getSize(new THREE.Vector3());
    const tvCenter = tvBox.getCenter(new THREE.Vector3());
    tvWidth = Math.max(0.5, tvSize.x);
    catAnchorWorldPos.set(tvCenter.x, tvBox.max.y, tvCenter.z);
  }

  // 若 room.glb 內有原本的 Cat，其原點 Y 即為精準的電視機頂部平坦處（不受上方天線高度影響）
  if (origCatObj) {
    origCatObj.updateMatrixWorld(true);
    const origCatBox = new THREE.Box3().setFromObject(origCatObj);
    const origCenter = origCatBox.getCenter(new THREE.Vector3());
    const origWorldOrigin = new THREE.Vector3();
    origCatObj.getWorldPosition(origWorldOrigin);
    catAnchorWorldPos.set(origCenter.x, origWorldOrigin.y, origCenter.z);
  }

  try {
    const catGltf = await loader.loadAsync(CAT_GLB_URL);
    const catModel = catGltf.scene;
    catModel.name = 'RealisticCatModel';

    // 隱藏原本 room.glb 內的 Cat 佔位模型
    if (origCatObj) {
      origCatObj.visible = false;
      origCatObj.traverse((child) => {
        child.visible = false;
      });
    }

    // (1) 先遍歷所有子網格，印出名稱並嘗試隱藏名稱符合或位於腳底的扁平圓形底座
    catModel.updateMatrixWorld(true);
    const initialCatBox = new THREE.Box3().setFromObject(catModel);
    const initialCatSize = initialCatBox.getSize(new THREE.Vector3());
    let hiddenSeparateBase = false;

    catModel.traverse((child) => {
      if (!child.isMesh) return;
      console.log('[cat.glb mesh]', child.name);

      const nameMatchesBase = /base|stand|floor|ground|plane|pedestal|cylinder/i.test(child.name);
      const childBox = new THREE.Box3().setFromObject(child);
      const childSize = childBox.getSize(new THREE.Vector3());
      const isFlatBottomDisc =
        childSize.y < initialCatSize.y * 0.16 &&
        childBox.max.y <= initialCatBox.min.y + initialCatSize.y * 0.2;

      if (nameMatchesBase || isFlatBottomDisc) {
        child.visible = false;
        hiddenSeparateBase = true;
        console.info(`[cat.glb] 已隱藏底座子網格：${child.name}`);
      }
    });

    // (2) 先轉正貓咪方向面向鏡頭正面（上方 CAT_ROTATION_Y 可隨時微調角度）
    catModel.rotation.y = CAT_ROTATION_Y;
    catModel.updateMatrixWorld(true);

    // (3) 依據 CRT 電視機實際寬度等比例縮放，讓貓咪寬度約為電視寬度的 85%~95%
    const rotatedBox = new THREE.Box3().setFromObject(catModel);
    const rotatedSize = rotatedBox.getSize(new THREE.Vector3());
    const catCurrentWidth = Math.max(rotatedSize.x, 0.001);
    const targetCatWidth = tvWidth * CAT_TV_WIDTH_RATIO;
    const fitScale = targetCatWidth / catCurrentWidth;

    catModel.scale.multiplyScalar(fitScale);
    catModel.updateMatrixWorld(true);

    // (4) 縮放與旋轉後重新計算 Box3，將底部（min.y）精準貼合電視頂部平面（tvTopY）
    const finalCatBox = new THREE.Box3().setFromObject(catModel);
    const finalCatSize = finalCatBox.getSize(new THREE.Vector3());
    const finalCatCenter = finalCatBox.getCenter(new THREE.Vector3());

    catModel.position.x -= finalCatCenter.x;
    catModel.position.z -= finalCatCenter.z;
    catModel.position.y -= finalCatBox.min.y;

    // 若底座與貓咪是合併網格無法單獨隱藏：微幅下沉並搭配水平裁切面隱藏底座（不穿出電視外殼）
    if (!hiddenSeparateBase && CAT_MERGED_BASE_SINK_RATIO > 0) {
      const sinkOffset = finalCatSize.y * CAT_MERGED_BASE_SINK_RATIO;
      catModel.position.y -= sinkOffset;
      catClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -catAnchorWorldPos.y + 0.002);
    }

    // 開啟陰影、防裁切，並掛載底部隱藏裁切面（若需要）
    catModel.traverse((child) => {
      if (!child.isMesh || !child.visible) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;

      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        if (catClipPlane) {
          m.clippingPlanes = [catClipPlane];
          m.clipShadows = true;
          m.needsUpdate = true;
        }
      });
    });

    // 建立貓咪錨點群組，放置於 CRT 電視機頂部中心
    const catAnchorGroup = new THREE.Group();
    catAnchorGroup.name = 'Cat_ExternalGLB';
    catAnchorGroup.position.copy(catAnchorWorldPos);
    catAnchorGroup.add(catModel);
    scene.add(catAnchorGroup);

    // 若 cat.glb 帶有內建動畫，自動以 AnimationMixer 循環播放
    if (catGltf.animations && catGltf.animations.length > 0) {
      const catMixer = new THREE.AnimationMixer(catModel);
      catGltf.animations.forEach((clip) => {
        const action = catMixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      });
      mixers.push(catMixer);
      hasExternalCatAnimations = true;
      console.info(
        `[Cat & VHS] 已啟動 cat.glb 內建動畫（共 ${catGltf.animations.length} 段）：`,
        catGltf.animations.map((a) => a.name)
      );
    }

    activeCatObj = catAnchorGroup;
    console.info('[Cat & VHS] 已成功調整並貼合寫實貓咪 public/models/cat.glb', {
      tvWidth: Number(tvWidth.toFixed(3)),
      targetCatWidth: Number(targetCatWidth.toFixed(3)),
      rotationY: CAT_ROTATION_Y,
      hiddenSeparateBase,
    });
  } catch (catError) {
    console.warn('[Cat & VHS] 載入 public/models/cat.glb 失敗，保留原本 room.glb 內的貓咪：', catError);
    enhanceCatTabbyMaterial(origCatObj);
    activeCatObj = origCatObj;
  }

  // 4. 對齊 Three.js 燈光位置（檯燈暖光對齊 Lamp、電視微光對齊 TV_Screen）
  if (lampLightAnchor) {
    const pos = new THREE.Vector3();
    lampLightAnchor.getWorldPosition(pos);
    lighting.deskLampLight.position.copy(pos);
  } else if (lampObj) {
    const lampBox = new THREE.Box3().setFromObject(lampObj);
    const lampCenter = lampBox.getCenter(new THREE.Vector3());
    lighting.deskLampLight.position.set(lampCenter.x, lampBox.max.y - 0.14, lampCenter.z);
  }

  if (tvScreenObj) {
    const tvPos = new THREE.Vector3();
    tvScreenObj.getWorldPosition(tvPos);
    lighting.crtGlowLight.position.set(tvPos.x, tvPos.y, tvPos.z + 0.35);
  }

  // 5. 自動調整相機與 OrbitControls 安全範圍（防穿牆、防入地、防穿入天花板）
  if (crtTvObj && controls && camera) {
    const roomCenter = bounds.getCenter(new THREE.Vector3());
    const roomSize = bounds.getSize(new THREE.Vector3());
    const focusX = THREE.MathUtils.clamp(roomCenter.x - 0.14, -0.45, 0.35);
    const focusY = THREE.MathUtils.clamp(roomSize.y * 0.33, 1.08, 1.38);
    const focusZ = -1.08;

    controls.target.set(focusX, focusY, focusZ);
    // 優雅 3/4 居中構圖：完整納入左牆書架、中央電視小貓與右側窗簾
    camera.position.set(focusX + 0.56, focusY + 0.56, focusZ + 5.05);
    controls.minAzimuthAngle = -0.36;
    controls.maxAzimuthAngle = 0.42;
    controls.minPolarAngle = Math.PI * 0.30;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.minDistance = 2.4;
    controls.maxDistance = 5.2;
    controls.update();
  }

  // 6. 綁定 TV_Screen 動態 Canvas 倒數計時貼圖（glTF UV 為左上原點，必須設 flipY = false）
  const screenController = createCrtScreenController();
  screenController.texture.flipY = false;
  screenController.texture.needsUpdate = true;

  const screenMat = new THREE.MeshStandardMaterial({
    map: screenController.texture,
    emissiveMap: screenController.texture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.14,
    metalness: 0.04,
  });

  if (tvScreenObj) {
    tvScreenObj.traverse((child) => {
      if (child.isMesh) {
        child.material = screenMat;
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
  } else {
    console.warn('[GLB] 找不到名為 TV_Screen 的物件，請確認 Blender 命名。');
  }

  // 7. 強化窗外天空晝夜切換（利用 room.glb 的 Window_SkyBackdrop 位置疊加白天藍天與夜晚星空）
  let nightSkyMat = null;
  if (skyBackdropObj) {
    const dayTex = createDaySkyTexture();
    const nightTex = createNightSkyTexture();
    const skyPos = new THREE.Vector3();
    skyBackdropObj.getWorldPosition(skyPos);

    // 隱藏原本純色方塊，以精準對應窗框大小的天空板取代（不外露至右牆之外）
    skyBackdropObj.visible = false;

    const dayPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 2.9),
      new THREE.MeshBasicMaterial({ map: dayTex })
    );
    dayPlane.position.copy(skyPos);
    dayPlane.name = 'DaySkyOverlay';
    scene.add(dayPlane);

    nightSkyMat = new THREE.MeshBasicMaterial({
      map: nightTex,
      transparent: true,
      opacity: 0,
    });
    const nightPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.9), nightSkyMat);
    nightPlane.position.set(skyPos.x, skyPos.y, skyPos.z + 0.06);
    nightPlane.name = 'NightSkyOverlay';
    scene.add(nightPlane);
  }

  // 8. 綁定 Raycaster 可互動網格清單
  const interactiveMeshes = [];
  function markInteractive(rootObj, userData) {
    if (!rootObj) return;
    rootObj.traverse((child) => {
      if (child.isMesh) {
        child.userData = { ...child.userData, ...userData };
        interactiveMeshes.push(child);
      }
    });
  }

  markInteractive(tape25Obj, { interactiveType: 'vhs', modeKey: 'focus25' });
  markInteractive(tape45Obj, { interactiveType: 'vhs', modeKey: 'sprint45' });
  markInteractive(tape5Obj, { interactiveType: 'vhs', modeKey: 'break5' });
  markInteractive(lampObj, { interactiveType: 'lamp' });
  markInteractive(activeCatObj, { interactiveType: 'cat' });

  // 9. 建立 3 捲 VHS 錄影帶的平滑插帶 / 退帶動畫控制器（飛入矮櫃中央 VCR 卡槽）
  let vcrSlotWorldPos = new THREE.Vector3(-0.24, 0.585, -0.89);
  if (cabinetObj) {
    const cabBox = new THREE.Box3().setFromObject(cabinetObj);
    const cabCenter = cabBox.getCenter(new THREE.Vector3());
    vcrSlotWorldPos.set(cabCenter.x - 0.04, cabBox.min.y + (cabBox.max.y - cabBox.min.y) * 0.74, cabBox.max.z + 0.02);
  }

  const tapeEntries = [
    { modeKey: 'focus25', obj: tape25Obj },
    { modeKey: 'sprint45', obj: tape45Obj },
    { modeKey: 'break5', obj: tape5Obj },
  ]
    .filter((item) => Boolean(item.obj))
    .map(({ modeKey, obj }) => {
      const parent = obj.parent || model;
      const slotLocal = parent.worldToLocal(vcrSlotWorldPos.clone());
      const approachLocal = slotLocal.clone().add(new THREE.Vector3(0, 0.02, 0.44));
      const insertedLocal = slotLocal.clone().add(new THREE.Vector3(0, 0, -0.14));

      return {
        modeKey,
        obj,
        basePos: obj.position.clone(),
        baseQuat: obj.quaternion.clone(),
        baseScale: obj.scale.clone(),
        targetQuat: new THREE.Quaternion(), // 對齊正面插槽
        approachLocal,
        insertedLocal,
        state: 'stacked', // 'stacked' | 'inserting' | 'inserted' | 'ejecting'
        animProgress: 0,
        onInsertDone: null,
      };
    });

  let insertedModeKey = null;

  function setObjectVisibility(obj, visible) {
    obj.visible = visible;
    obj.traverse((c) => {
      c.visible = visible;
    });
  }

  const vhsController = {
    insertTape(modeKey, onInsertedCallback = null) {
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
    },

    ejectAll() {
      tapeEntries.forEach((entry) => {
        if (entry.state === 'inserted' || entry.state === 'inserting') {
          entry.state = 'ejecting';
          entry.animProgress = 0;
          entry.onInsertDone = null;
        }
      });
      insertedModeKey = null;
    },

    updateAnimation(delta, hoveredModeKey, activeModeKey) {
      tapeEntries.forEach((entry) => {
        if (entry.state === 'stacked') {
          const isHovered = entry.modeKey === hoveredModeKey;
          const isSelected = entry.modeKey === activeModeKey && insertedModeKey !== entry.modeKey;
          const targetZ = entry.basePos.z + (isHovered ? 0.08 : isSelected ? 0.032 : 0);

          entry.obj.position.x = THREE.MathUtils.lerp(entry.obj.position.x, entry.basePos.x, 0.16);
          entry.obj.position.y = THREE.MathUtils.lerp(entry.obj.position.y, entry.basePos.y, 0.16);
          entry.obj.position.z = THREE.MathUtils.lerp(entry.obj.position.z, targetZ, 0.16);
          entry.obj.quaternion.slerp(entry.baseQuat, 0.16);
          entry.obj.scale.lerp(entry.baseScale, 0.16);
        } else if (entry.state === 'inserting') {
          entry.animProgress = Math.min(entry.animProgress + delta / 0.92, 1);
          const t = entry.animProgress;

          if (t < 0.68) {
            const u = easeInOutCubic(t / 0.68);
            entry.obj.position.lerpVectors(entry.basePos, entry.approachLocal, u);
            entry.obj.position.y += Math.sin(u * Math.PI) * 0.22;
            entry.obj.position.z += Math.sin(u * Math.PI) * 0.22;
            entry.obj.quaternion.slerpQuaternions(entry.baseQuat, entry.targetQuat, u);
            entry.obj.scale.copy(entry.baseScale);
            setObjectVisibility(entry.obj, true);
          } else {
            const u = easeInOutCubic((t - 0.68) / 0.32);
            entry.obj.position.lerpVectors(entry.approachLocal, entry.insertedLocal, u);
            entry.obj.quaternion.copy(entry.targetQuat);
            const shrink = THREE.MathUtils.lerp(1, 0.82, u);
            entry.obj.scale.copy(entry.baseScale).multiplyScalar(shrink);
          }

          if (t >= 1) {
            entry.state = 'inserted';
            setObjectVisibility(entry.obj, false);
            if (entry.onInsertDone) {
              const cb = entry.onInsertDone;
              entry.onInsertDone = null;
              cb();
            }
          }
        } else if (entry.state === 'ejecting') {
          setObjectVisibility(entry.obj, true);
          entry.animProgress = Math.min(entry.animProgress + delta / 0.72, 1);
          const t = entry.animProgress;

          if (t < 0.32) {
            const u = easeInOutCubic(t / 0.32);
            entry.obj.position.lerpVectors(entry.insertedLocal, entry.approachLocal, u);
            const grow = THREE.MathUtils.lerp(0.82, 1, u);
            entry.obj.scale.copy(entry.baseScale).multiplyScalar(grow);
          } else {
            const u = easeInOutCubic((t - 0.32) / 0.68);
            entry.obj.position.lerpVectors(entry.approachLocal, entry.basePos, u);
            entry.obj.position.y += Math.sin(u * Math.PI) * 0.18;
            entry.obj.position.z += Math.sin(u * Math.PI) * 0.16;
            entry.obj.quaternion.slerpQuaternions(entry.targetQuat, entry.baseQuat, u);
            entry.obj.scale.copy(entry.baseScale);
          }

          if (t >= 1) {
            entry.state = 'stacked';
            entry.obj.position.copy(entry.basePos);
            entry.obj.quaternion.copy(entry.baseQuat);
            entry.obj.scale.copy(entry.baseScale);
          }
        }
      });
    },
  };

  // 10. 建立小貓 Cat 的輕柔呼吸與點擊 Q 彈跳動動畫控制器
  const catBasePos = activeCatObj ? activeCatObj.position.clone() : new THREE.Vector3();
  const catBaseScale = activeCatObj ? activeCatObj.scale.clone() : new THREE.Vector3(1, 1, 1);
  let catBounceTimer = -1;
  const CAT_BOUNCE_DURATION = 0.72;

  const catController = {
    triggerBounce() {
      catBounceTimer = 0;
    },
    updateAnimation(delta, elapsed) {
      if (!activeCatObj) return;
      // 若模型無內建骨架動畫，自動補上柔和呼吸起伏
      const breath = hasExternalCatAnimations ? 1 : 1 + Math.sin(elapsed * 2.0) * 0.022;

      if (catBounceTimer >= 0) {
        catBounceTimer += delta;
        const p = Math.min(catBounceTimer / CAT_BOUNCE_DURATION, 1);
        const jumpArc = Math.sin(p * Math.PI);
        const damped = Math.sin(p * Math.PI * 3) * (1 - p);

        activeCatObj.position.y = catBasePos.y + Math.max(0, jumpArc * 0.14);
        const stretchY = 1 + jumpArc * 0.2 - Math.max(0, -damped) * 0.14;
        const squashXZ = 1 / Math.sqrt(Math.max(0.7, stretchY));
        activeCatObj.scale.set(
          catBaseScale.x * squashXZ,
          catBaseScale.y * stretchY,
          catBaseScale.z * squashXZ
        );

        if (p >= 1) {
          catBounceTimer = -1;
          activeCatObj.position.copy(catBasePos);
          activeCatObj.scale.copy(catBaseScale);
        }
      } else {
        activeCatObj.position.copy(catBasePos);
        activeCatObj.scale.set(catBaseScale.x, catBaseScale.y * breath, catBaseScale.z);
      }

      // 動態同步底部隱藏裁切面高度，確保即使貓咪彈跳時合併底座也不會露出來
      if (catClipPlane) {
        catClipPlane.constant = -activeCatObj.position.y + 0.002;
      }
    },
  };

  // 11. 抓取檯燈內的燈罩與燈泡材質，夜晚模式時強化溫暖內透發光感
  const lampShadeMats = [];
  const lampBulbMats = [];
  if (lampObj) {
    lampObj.traverse((child) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m || !m.isMeshStandardMaterial) return;
        if (/Shade/i.test(m.name)) {
          m.emissive = new THREE.Color(0xffc978);
          lampShadeMats.push(m);
        } else if (/Bulb/i.test(m.name)) {
          m.emissive = new THREE.Color(0xffc466);
          lampBulbMats.push(m);
        }
      });
    });
  }

  // 12. 初始化左牆 Wall_Bookshelf 動態 3D 書本管理器（依專注紀錄自動排書與互動）
  const bookshelf = createBookshelfManager(scene, wallBookshelfObj);
  const shelfLowerObj = wallBookshelfObj?.getObjectByName('Shelf_Lower') || null;
  const shelfUpperObj = wallBookshelfObj?.getObjectByName('Shelf_Upper') || null;

  const bookshelfAnchor = {
    root: wallBookshelfObj,
    shelfLower: shelfLowerObj,
    shelfUpper: shelfUpperObj,
    manager: bookshelf,
    /**
     * 取得指定層板（'lower' | 'upper'）頂面中心與可用範圍
     */
    getShelfSurface(tier = 'lower') {
      const target = tier === 'upper' ? shelfUpperObj : shelfLowerObj;
      if (!target) return null;
      const box = new THREE.Box3().setFromObject(target);
      return {
        topY: box.max.y,
        centerX: (box.min.x + box.max.x) * 0.5,
        minZ: box.min.z,
        maxZ: box.max.z,
        box,
      };
    },
  };

  function applyNightFactor(t) {
    screenMat.emissiveIntensity = THREE.MathUtils.lerp(0.8, 1.32, t);
    if (nightSkyMat) {
      nightSkyMat.opacity = t;
    }
    lampShadeMats.forEach((m) => {
      m.emissiveIntensity = THREE.MathUtils.lerp(0.14, 0.72, t);
    });
    lampBulbMats.forEach((m) => {
      m.emissiveIntensity = THREE.MathUtils.lerp(1.0, 3.2, t);
    });
  }

  // 全場景停用 frustumCulled，避免任何視角或合併網格被 Three.js 誤判隱藏消失
  scene.traverse((obj) => {
    if (obj.isMesh) {
      obj.frustumCulled = false;
    }
  });

  console.info('[Cat & VHS] 已成功載入 Blender 場景 room.glb', {
    TV_Screen: Boolean(tvScreenObj),
    Tape_25: Boolean(tape25Obj),
    Tape_45: Boolean(tape45Obj),
    Tape_5: Boolean(tape5Obj),
    Lamp: Boolean(lampObj),
    Cat: activeCatObj?.name || false,
    Wall_Bookshelf: Boolean(wallBookshelfObj),
  });

  return {
    model,
    mixers,
    screenController,
    vhs: vhsController,
    cat: catController,
    bookshelf,
    interactiveMeshes,
    getInteractiveMeshes() {
      return [...interactiveMeshes, ...bookshelf.getInteractiveMeshes()];
    },
    bookshelfAnchor,
    objects: {
      tvScreen: tvScreenObj,
      crtTv: crtTvObj,
      cabinet: cabinetObj,
      tape25: tape25Obj,
      tape45: tape45Obj,
      tape5: tape5Obj,
      lamp: lampObj,
      cat: activeCatObj,
      wallBookshelf: wallBookshelfObj,
    },
    applyNightFactor,
    updateAmbient(delta, elapsed) {
      mixers.forEach((m) => m.update(delta));
      catController.updateAnimation(delta, elapsed);
    },
  };
}
