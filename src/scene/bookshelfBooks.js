import * as THREE from 'three';

/**
 * 依筆記分類自動配色（每種分類附微調相近色票，讓同類書本並列更有真實居家書架層次）
 * - 讀書：鼠尾草綠
 * - 作業：霧藍
 * - 創作：暖橘 / 奶茶色
 */
const CATEGORY_PALETTES = {
  讀書: ['#6f997b', '#7ca688', '#5f896c', '#82a98b'],
  作業: ['#6d91ac', '#7a9db7', '#5e819b', '#86a7bf'],
  創作: ['#dc8257', '#cf9a76', '#e08f64', '#c5926e'],
  預設: ['#b89c82', '#a88d74', '#c6ad95'],
};

/**
 * 依字串產生穩定偽亂數 (0 ~ 1)，確保重新整理後同一筆紀錄的書本尺寸、色調與傾斜度保持一致
 */
function seededRandom(seedStr, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * 產生細緻布面書封凹凸貼圖（全書架共用，輕量省記憶體）
 */
function createBookClothBumpTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(154,154,154,0.38)' : 'rgba(104,104,104,0.32)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(148,148,148,0.28)' : 'rgba(110,110,110,0.25)';
    ctx.fillRect(x, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.needsUpdate = true;
  return tex;
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * 管理左牆壁掛書架 Wall_Bookshelf 上的動態 3D 精裝書本
 * - 自動用 Box3 測量上下兩層板頂面高度與安全可用寬度（自動避開下層角落多肉盆栽）
 * - 第一層放滿自動換第二層，兩層皆滿僅保留最新 N 本防止爆量懸空或穿牆
 * - 支援 Hover 微抽出、點擊開啟筆記卡片、新增筆記即時彈入動畫
 */
export function createBookshelfManager(scene, wallBookshelfObj) {
  if (!wallBookshelfObj) {
    return {
      syncLogs() {},
      getInteractiveMeshes() {
        return [];
      },
      updateAnimation() {},
      getLogById() {
        return null;
      },
    };
  }

  // 隱藏 Blender 內的靜態示範書本，讓書架完全呈現使用者真實的專注紀錄書單
  ['Book_Sample_1', 'Book_Sample_2', 'Book_Sample_3'].forEach((sampleName) => {
    const sample = wallBookshelfObj.getObjectByName(sampleName);
    if (sample) {
      sample.visible = false;
      sample.traverse((c) => {
        c.visible = false;
      });
    }
  });

  // 以 Box3 精準測量兩層木板層板的世界座標尺寸
  wallBookshelfObj.updateMatrixWorld(true);
  const shelfUpper = wallBookshelfObj.getObjectByName('Shelf_Upper');
  const shelfLower = wallBookshelfObj.getObjectByName('Shelf_Lower');
  const miniSucculent = wallBookshelfObj.getObjectByName('Shelf_MiniSucculent');

  const tiers = [];

  function registerTier(shelfObj, name, obstacleObj = null) {
    if (!shelfObj) return;
    const box = new THREE.Box3().setFromObject(shelfObj);
    let minZ = box.min.z + 0.045;
    const maxZ = box.max.z - 0.045;

    // 若層板內側角落有小多肉擺飾，自動從多肉前緣之後開始排書避免穿模
    if (obstacleObj && obstacleObj.visible) {
      const obsBox = new THREE.Box3().setFromObject(obstacleObj);
      if (obsBox.max.z > minZ && obsBox.max.z < maxZ - 0.18) {
        minZ = obsBox.max.z + 0.055;
      }
    }

    tiers.push({
      name,
      topY: box.max.y,
      wallBackX: box.min.x + 0.012,
      centerX: (box.min.x + box.max.x) * 0.5,
      shelfDepthX: box.max.x - box.min.x,
      minZ,
      maxZ,
    });
  }

  // 第一層先排最醒目的上層板（由內 -Z 往外 +Z），排滿自動換到下層板
  registerTier(shelfUpper, 'upper', null);
  registerTier(shelfLower, 'lower', miniSucculent);

  // 專用 3D 書本容器群組（位於世界座標系，方便精準貼齊層板頂面）
  const booksGroup = new THREE.Group();
  booksGroup.name = 'DynamicBookshelfBooks';
  scene.add(booksGroup);

  // 共用資源（內頁材質、書背細銅飾條材質、布面凹凸貼圖）
  const clothBumpMap = createBookClothBumpTexture();
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xf2e7d3,
    roughness: 0.9,
    metalness: 0.0,
  });
  const spineBandMat = new THREE.MeshStandardMaterial({
    color: 0xd4b16a,
    roughness: 0.36,
    metalness: 0.72,
  });

  const coverMatCache = new Map();
  function getCoverMaterial(hexColor) {
    if (coverMatCache.has(hexColor)) return coverMatCache.get(hexColor);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hexColor),
      roughness: 0.88,
      metalness: 0.02,
      bumpMap: clothBumpMap,
      bumpScale: 0.004,
    });
    coverMatCache.set(hexColor, mat);
    return mat;
  }

  /**
   * 建構單本立體精裝書 Mesh Group（原點位於書本底部中心，書背朝向 +X 室內側）
   */
  function createBookMesh(log, dims) {
    const { height, depth, thickness } = dims;
    const palette = CATEGORY_PALETTES[log.tag] || CATEGORY_PALETTES.預設;
    const colorIdx = Math.floor(seededRandom(log.id, 7) * palette.length);
    const coverHex = palette[colorIdx];
    const coverMat = getCoverMaterial(coverHex);

    const book = new THREE.Group();
    book.name = `LogBook_${log.id}`;

    const coverT = 0.0048;
    const overhang = 0.007;
    const pageThick = Math.max(0.012, thickness - coverT * 2);
    const midY = height * 0.5;

    // 1. 略微內縮的米黃色紙頁側面區塊
    const pagesMesh = new THREE.Mesh(
      new THREE.BoxGeometry(depth - overhang, height - overhang * 2, pageThick),
      pageMat
    );
    pagesMesh.position.set(-overhang * 0.45, midY, 0);
    book.add(pagesMesh);

    // 2. 左右兩片微粗糙布面硬殼書封
    const boardGeo = new THREE.BoxGeometry(depth, height, coverT);
    [-1, 1].forEach((side) => {
      const board = new THREE.Mesh(boardGeo, coverMat);
      board.position.set(0, midY, side * (pageThick * 0.5 + coverT * 0.5));
      book.add(board);
    });

    // 3. 圓弧書背（面向 +X 室內）
    const spineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(thickness * 0.5, thickness * 0.5, height, 14),
      coverMat
    );
    spineMesh.position.set(depth * 0.5 - 0.002, midY, 0);
    book.add(spineMesh);

    // 4. 書背上下兩道細緻燙金裝飾環
    [height * 0.22, height * 0.78].forEach((bandY) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(thickness * 0.535, thickness * 0.535, 0.007, 14),
        spineBandMat
      );
      band.position.set(depth * 0.5 - 0.001, bandY, 0);
      book.add(band);
    });

    book.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      child.userData = {
        interactiveType: 'book',
        logId: log.id,
      };
    });

    return book;
  }

  /**
   * 依紀錄計算每本書獨特的厚度、高度與深度
   */
  function computeBookDims(log, maxDepth) {
    const rH = seededRandom(log.id, 1);
    const rT = seededRandom(log.id, 2);
    const rD = seededRandom(log.id, 3);

    // 專注時間越長（如 45 分鐘衝刺），書本微微厚實一點
    const minsBonus = Math.min(0.012, ((Number(log.minutes) || 25) / 45) * 0.01);
    const thickness = 0.026 + minsBonus + rT * 0.011; // ~0.032 ~ 0.049m
    const height = 0.195 + rH * 0.052; // ~0.195 ~ 0.247m
    const depth = Math.min(maxDepth - 0.035, 0.155 + rD * 0.028); // ~0.155 ~ 0.183m
    return { height, depth, thickness };
  }

  let bookEntries = [];
  let interactiveMeshes = [];
  let logsById = new Map();

  function clearCurrentBooks() {
    while (booksGroup.children.length > 0) {
      const child = booksGroup.children[0];
      child.traverse((node) => {
        if (node.isMesh && node.geometry) {
          node.geometry.dispose();
        }
      });
      booksGroup.remove(child);
    }
    bookEntries = [];
    interactiveMeshes = [];
  }

  /**
   * 根據最新專注紀錄清單重新排版 3D 書架
   * - 由內往外依序排入第一層，滿了自動換第二層
   * - 若兩層都放滿，自動只顯示最新的 N 本（防爆量、絕不穿牆或懸空）
   * - 若傳入 animateLogId，該本新書會播放平滑滑入＋彈出動畫
   */
  function syncLogs(logs = [], options = {}) {
    const { animateLogId = null } = options;
    clearCurrentBooks();
    logsById = new Map();

    if (tiers.length === 0 || !Array.isArray(logs) || logs.length === 0) {
      return;
    }

    // logs 通常為「最新在前」；為了兩層滿載時優先保留最新 N 本，先計算從最新往回最多能塞幾本
    const maxShelfDepth = Math.min(...tiers.map((t) => t.shelfDepthX));
    const preparedLatestFirst = logs.map((log) => ({
      log,
      dims: computeBookDims(log, maxShelfDepth),
    }));

    const gap = 0.005;
    const totalCapacity = tiers.reduce((sum, t) => sum + Math.max(0, t.maxZ - t.minZ), 0);

    // 先挑出放得下的「最新 N 本」，再反轉為由舊到新（讓新書排在最外側長出來！）
    const keptLatestFirst = [];
    let usedApprox = 0;
    for (const item of preparedLatestFirst) {
      const need = item.dims.thickness + gap;
      if (usedApprox + need > totalCapacity - 0.04) break;
      keptLatestFirst.push(item);
      usedApprox += need;
    }

    const orderedOldestToNewest = keptLatestFirst.reverse();

    // 正式逐本排入兩層板（由內 minZ -> 外 maxZ）
    let tierIdx = 0;
    let cursorZ = tiers[0].minZ;
    const placedByTier = tiers.map(() => []);

    for (const item of orderedOldestToNewest) {
      while (tierIdx < tiers.length && cursorZ + item.dims.thickness > tiers[tierIdx].maxZ) {
        tierIdx += 1;
        if (tierIdx < tiers.length) {
          cursorZ = tiers[tierIdx].minZ;
        }
      }
      if (tierIdx >= tiers.length) break;

      const tier = tiers[tierIdx];
      const bookZ = cursorZ + item.dims.thickness * 0.5;
      placedByTier[tierIdx].push({
        ...item,
        tier,
        bookZ,
      });
      cursorZ += item.dims.thickness + gap;
    }

    // 生成 3D 書本 Mesh（每層最外側那本若空間充裕，微微斜靠增添生活感）
    placedByTier.forEach((tierItems) => {
      tierItems.forEach((item, idx) => {
        const { log, dims, tier, bookZ } = item;
        logsById.set(log.id, log);

        const bookMesh = createBookMesh(log, dims);
        // 書背朝 +X，讓書背微微對齊層板前緣內側（不超出層板）
        const baseX = tier.wallBackX + dims.depth * 0.5 + 0.015;
        const baseY = tier.topY;
        let baseZ = bookZ;
        let leanRotX = 0;

        // 該層最後一本且空間足夠時，偶爾自然微斜倚靠在左鄰書本上
        const isLastOnTier = idx === tierItems.length - 1 && idx >= 1;
        const hasRoomToLean = bookZ + dims.thickness * 0.5 + 0.045 < tier.maxZ;
        if (isLastOnTier && hasRoomToLean && seededRandom(log.id, 13) > 0.35) {
          leanRotX = -0.14; // 向內側鄰書微靠
          baseZ += 0.022;
        }

        const isNewAnimated = Boolean(animateLogId && log.id === animateLogId);

        bookMesh.position.set(isNewAnimated ? baseX + 0.16 : baseX, baseY, baseZ);
        bookMesh.rotation.x = leanRotX;
        if (isNewAnimated) {
          bookMesh.scale.setScalar(0.01);
        }

        booksGroup.add(bookMesh);

        bookMesh.traverse((child) => {
          if (child.isMesh) {
            interactiveMeshes.push(child);
          }
        });

        bookEntries.push({
          logId: log.id,
          group: bookMesh,
          baseX,
          baseY,
          baseZ,
          leanRotX,
          spawnProgress: isNewAnimated ? 0 : 1,
        });
      });
    });
  }

  /**
   * 每幀更新：新書滑入／彈出動畫 + 滑鼠懸停時微微往外抽出（+X）
   */
  function updateAnimation(delta, hoveredBookLogId = null) {
    bookEntries.forEach((entry) => {
      if (entry.spawnProgress < 1) {
        entry.spawnProgress = Math.min(1, entry.spawnProgress + delta / 0.62);
        const eased = easeOutBack(entry.spawnProgress);
        const s = Math.max(0.01, eased);
        entry.group.scale.setScalar(s);
        entry.group.position.x = THREE.MathUtils.lerp(entry.baseX + 0.16, entry.baseX, Math.min(1, entry.spawnProgress * 1.15));
        return;
      }

      entry.group.scale.setScalar(1);
      const isHovered = entry.logId === hoveredBookLogId;
      const targetX = entry.baseX + (isHovered ? 0.055 : 0);
      entry.group.position.x = THREE.MathUtils.lerp(entry.group.position.x, targetX, 0.18);
    });
  }

  return {
    booksGroup,
    syncLogs,
    updateAnimation,
    getInteractiveMeshes: () => interactiveMeshes,
    getLogById: (id) => logsById.get(id) || null,
  };
}
