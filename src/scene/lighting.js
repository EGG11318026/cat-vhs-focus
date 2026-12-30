import * as THREE from 'three';

/**
 * 建立支援「白天模式 / 夜晚模式」平滑切換的溫馨燈光系統
 */
export function setupLighting(scene) {
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'CozyLighting';

  // 1. 半球光：模擬牆面與地板之間的柔和漫反射
  const hemiLight = new THREE.HemisphereLight(0xfff7ea, 0xd8be9e, 0.95);
  hemiLight.position.set(0, 4.5, 0);
  lightsGroup.add(hemiLight);

  // 2. 基礎環境光
  const ambientLight = new THREE.AmbientLight(0xfff2e0, 0.42);
  lightsGroup.add(ambientLight);

  // 3. 窗外主光源（白天為暖陽，夜晚轉為微藍清冷月光）
  const sunLight = new THREE.DirectionalLight(0xffe7c2, 1.55);
  sunLight.position.set(3.8, 3.9, 1.6);
  sunLight.target.position.set(-0.4, 0.7, -1.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 14;
  sunLight.shadow.camera.left = -4.2;
  sunLight.shadow.camera.right = 4.2;
  sunLight.shadow.camera.top = 4.2;
  sunLight.shadow.camera.bottom = -2.2;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  lightsGroup.add(sunLight);
  lightsGroup.add(sunLight.target);

  // 4. 正面柔光補光
  const fillLight = new THREE.DirectionalLight(0xfff5e8, 0.52);
  fillLight.position.set(-2.4, 2.2, 3.4);
  lightsGroup.add(fillLight);

  // 5. 矮櫃左側小檯燈的暖黃光（夜晚時大幅加強，營造療癒深夜讀書感）
  const deskLampLight = new THREE.PointLight(0xffb45c, 1.1, 6.2, 1.5);
  deskLampLight.position.set(-1.05, 1.13, -1.42);
  deskLampLight.castShadow = true;
  deskLampLight.shadow.mapSize.set(512, 512);
  deskLampLight.shadow.bias = -0.001;
  lightsGroup.add(deskLampLight);

  // 6. CRT 電視螢幕發出的復古微光（夜晚模式會更溫暖明亮）
  const crtGlowLight = new THREE.PointLight(0xffd2a6, 0.45, 3.4, 1.8);
  crtGlowLight.position.set(-0.22, 1.15, -0.88);
  lightsGroup.add(crtGlowLight);

  scene.add(lightsGroup);

  // 晝夜目標色調預設（強化奶油空氣感與電影微醺夜色）
  const dayColors = {
    bg: new THREE.Color(0xf6ede0),
    hemiSky: new THREE.Color(0xfffaf0),
    hemiGround: new THREE.Color(0xdcc2a2),
    ambient: new THREE.Color(0xfff3e2),
    sun: new THREE.Color(0xffe5bd),
    fill: new THREE.Color(0xfff6ea),
  };

  const nightColors = {
    bg: new THREE.Color(0x13141f),
    hemiSky: new THREE.Color(0x37416b),
    hemiGround: new THREE.Color(0x2a1f18),
    ambient: new THREE.Color(0x2a2d42),
    sun: new THREE.Color(0x7d97d8), // 窗外清柔月光
    fill: new THREE.Color(0x3e4460),
  };

  /**
   * 根據夜晚進度 t (0 = 白天, 1 = 夜晚) 平滑插值所有光源與背景色
   */
  function applyNightFactor(t) {
    scene.background.lerpColors(dayColors.bg, nightColors.bg, t);
    if (scene.fog) {
      scene.fog.color.copy(scene.background);
    }

    hemiLight.color.lerpColors(dayColors.hemiSky, nightColors.hemiSky, t);
    hemiLight.groundColor.lerpColors(dayColors.hemiGround, nightColors.hemiGround, t);
    hemiLight.intensity = THREE.MathUtils.lerp(1.02, 0.32, t);

    ambientLight.color.lerpColors(dayColors.ambient, nightColors.ambient, t);
    ambientLight.intensity = THREE.MathUtils.lerp(0.45, 0.18, t);

    sunLight.color.lerpColors(dayColors.sun, nightColors.sun, t);
    sunLight.intensity = THREE.MathUtils.lerp(1.62, 0.44, t);

    fillLight.color.lerpColors(dayColors.fill, nightColors.fill, t);
    fillLight.intensity = THREE.MathUtils.lerp(0.48, 0.14, t);

    // 夜晚開檯燈：暖黃光芒柔和暈染整個木櫃與貓咪
    deskLampLight.intensity = THREE.MathUtils.lerp(0.82, 4.1, t);
    // CRT 螢幕在夜晚發出復古暖光
    crtGlowLight.intensity = THREE.MathUtils.lerp(0.4, 1.45, t);
  }

  return {
    lightsGroup,
    sunLight,
    deskLampLight,
    crtGlowLight,
    applyNightFactor,
  };
}
