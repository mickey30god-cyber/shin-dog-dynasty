// ==================== HD-2D 全 3D 水墨立體箱庭戰場引擎 (Three.js r149) ====================
window.SHIN_BATTLE_3D = (function () {
  const TILE_SIZE = 1.0;
  const HIGH_H = 0.28;
  const ROAD_H = 0.06;

  const BIOMES = {
    bamboo: {
      sky: 0x162622, fog: 0x162622, water: 0x133530, plinth: 0x262925, rim: 0x9b8248,
      keyColor: 0xfff0d0, keyInt: 1.15, hemiSky: 0x8ccfb2, hemiGnd: 0x213028,
      highTex: "assets/battle/tile_battle_highland.jpg",
      roadTex: "assets/battle/tile_battle_road.jpg",
      propType: "bamboo", weather: "leaf", weatherColor: 0x92e0a8
    },
    chibi: {
      sky: 0x241411, fog: 0x241411, water: 0x2d1410, plinth: 0x2b1d17, rim: 0xc2793c,
      keyColor: 0xffcf96, keyInt: 1.25, hemiSky: 0xff8b5a, hemiGnd: 0x2e1712,
      highTex: "assets/battle/tile_battle_ship_deck.jpg",
      roadTex: "assets/battle/tile_battle_bridge.jpg",
      propType: "brazier", weather: "ember", weatherColor: 0xff8b3d
    },
    wall: {
      sky: 0x1f1b18, fog: 0x1f1b18, water: 0x1b222b, plinth: 0x2d2824, rim: 0xb89652,
      keyColor: 0xffe5b8, keyInt: 1.18, hemiSky: 0xc9b492, hemiGnd: 0x29221d,
      highTex: "assets/battle/tile_battle_wall.jpg",
      roadTex: "assets/battle/tile_battle_road.jpg",
      propType: "pillar", weather: "ember", weatherColor: 0xffb866
    },
    autumn: {
      sky: 0x241914, fog: 0x241914, water: 0x21292e, plinth: 0x2e231c, rim: 0xc98b44,
      keyColor: 0xffdfb0, keyInt: 1.20, hemiSky: 0xe69f6c, hemiGnd: 0x2c1f19,
      highTex: "assets/battle/tile_battle_highland.jpg",
      roadTex: "assets/battle/tile_battle_autumn_road.jpg",
      propType: "maple", weather: "maple", weatherColor: 0xe0583e
    },
    snow: {
      sky: 0x172233, fog: 0x172233, water: 0x14273e, plinth: 0x283240, rim: 0x8eb8d9,
      keyColor: 0xe8f5ff, keyInt: 1.18, hemiSky: 0x9ec9eb, hemiGnd: 0x243142,
      highTex: "assets/battle/tile_battle_snow_high.jpg",
      roadTex: "assets/battle/tile_battle_snow_road.jpg",
      propType: "pine", weather: "snow", weatherColor: 0xeef8ff
    },
    demon: {
      sky: 0x160f24, fog: 0x160f24, water: 0x1d0e30, plinth: 0x241b30, rim: 0xa266d9,
      keyColor: 0xe8d4ff, keyInt: 1.15, hemiSky: 0xa770e0, hemiGnd: 0x1d112b,
      highTex: "assets/battle/tile_battle_obsidian.jpg",
      roadTex: "assets/battle/tile_battle_obsidian.jpg",
      propType: "obelisk", weather: "miasma", weatherColor: 0xc475ff
    }
  };

  const ELEM_HEX = {
    fire: 0xff5a36, ice: 0x45d4ff, wind: 0x4ae89d, earth: 0xe8b548, thunder: 0xc46eff, light: 0xffe478
  };

  const BOSS_IMG_BY_STAGE = {
    bamboo_1: "assets/enemies/enemy_boss_bull.png",
    peach_2: "assets/enemies/enemy_boss_jiao.png",
    hulao_3: "assets/enemies/enemy_boss_ape.png",
    changban_4: "assets/enemies/enemy_boss_fox.png",
    snow_5: "assets/enemies/enemy_boss_bear.png",
    wuzhang_6: "assets/enemies/enemy_boss_dragon.png"
  };

  function tileKeyStr(p) {
    return Array.isArray(p) ? `${p[0]},${p[1]}` : String(p);
  }
  function parseTilePair(p) {
    if (Array.isArray(p)) return [Number(p[0]), Number(p[1])];
    const parts = String(p).split(",").map(Number);
    return [parts[0], parts[1]];
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  const ENEMY_IMG_BY_KIND = {
    rat: "assets/enemies/enemy_rat.png",
    turtle: "assets/enemies/enemy_turtle_shield.png",
    shield_turtle: "assets/enemies/enemy_turtle_shield.png",
    boar: "assets/enemies/enemy_boar_armor.png",
    iron_boar: "assets/enemies/enemy_boar_armor.png",
    cat: "assets/enemies/enemy_cat_mres.png",
    mage_cat: "assets/enemies/enemy_cat_mres.png",
    crow: "assets/enemies/enemy_crow_fly.png",
    elite: "assets/enemies/enemy_boar_armor.png"
  };

  function getSoldierTexPath(kind, isSupport) {
    if (isSupport) return "assets/heroes/soldiers/soldier_logistics.png";
    if (kind === "長槍犬") return "assets/heroes/soldiers/soldier_spear.png";
    if (kind === "弓箭犬") return "assets/heroes/soldiers/soldier_archer.png";
    return "assets/heroes/soldiers/soldier_shield.png";
  }

  let renderer = null;
  let scene = null;
  let camera = null;
  let raycaster = null;
  let currentCanvas = null;
  let webglFailed = false;

  // Scene groups
  let staticGroup = null;
  let dynamicGroup = null;
  let vfxGroup = null;
  let weatherPoints = null;
  let weatherGeom = null;

  // Lights & environment refs
  let dirLight = null;
  let hemiLight = null;
  let waterMesh = null;
  let hitMeshes = [];
  let drumObjects = [];
  let allyGateObj = null;
  let allyGateHpSprite = null;
  let allyGateLastHpKey = "";
  let enemyGateObj = null;

  // Selection visuals
  let selTileMesh = null;
  let selRangeRing = null;
  let selRangeFill = null;

  // Pooled dynamic maps
  const unitMap = new Map();
  const enemyMap = new Map();
  const soldierMap = new Map();
  const vfxPool = [];
  const fxTextMap = new Map();

  // Texture caches
  const texCache = new Map();
  let shadowTex = null;
  let ringGlowTex = null;

  // Stage tracking
  let builtStageKey = "";
  let curCols = 5, curRows = 7;

  // Camera orbit state
  const camState = {
    yaw: 0.0,
    targetYaw: 0.0,
    pitch: 0.86,
    targetPitch: 0.86,
    dist: 9.2,
    targetDist: 9.2,
    dragging: false,
    moved: false,
    startX: 0, startY: 0,
    lastX: 0, lastY: 0,
    pinchDist: 0,
    lastDragEndTs: 0,
    boundCanvas: null
  };

  function getTexture(src, isSrgb) {
    if (!src || !window.THREE) return null;
    if (texCache.has(src)) return texCache.get(src);
    const loader = new THREE.TextureLoader();
    const tex = loader.load(src);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (isSrgb && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    texCache.set(src, tex);
    return tex;
  }

  function makeShadowTexture() {
    if (shadowTex) return shadowTex;
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(0,0,0,0.62)");
    g.addColorStop(0.6, "rgba(0,0,0,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
    return shadowTex;
  }

  function makeRingGlowTexture() {
    if (ringGlowTex) return ringGlowTex;
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.68, "rgba(255,255,255,0.25)");
    g.addColorStop(0.86, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ringGlowTex = new THREE.CanvasTexture(c);
    return ringGlowTex;
  }

  function makeSoldierTexture(kind, isSupport) {
    return getTexture(getSoldierTexPath(kind, isSupport), true);
  }

  function tileToWorld(c, r, cols, rows) {
    return {
      x: (c - (cols - 1) / 2) * TILE_SIZE,
      z: (r - (rows - 1) / 2) * TILE_SIZE
    };
  }

  function pathPosToWorld(stage, pathIdx) {
    const path = stage.path;
    const maxI = path.length - 1;
    const cl = Math.max(0, Math.min(maxI, pathIdx));
    const i0 = Math.floor(cl);
    const i1 = Math.min(maxI, i0 + 1);
    const frac = cl - i0;
    const c = path[i0][0] + (path[i1][0] - path[i0][0]) * frac;
    const r = path[i0][1] + (path[i1][1] - path[i0][1]) * frac;
    return tileToWorld(c, r, stage.cols, stage.rows);
  }

  function bindCameraControls(canvas) {
    if (camState.boundCanvas === canvas) return;
    camState.boundCanvas = canvas;
    canvas.style.touchAction = "none";

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      camState.dragging = true;
      camState.moved = false;
      camState.startX = camState.lastX = e.clientX;
      camState.startY = camState.lastY = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (!camState.dragging) return;
      const dx = e.clientX - camState.lastX;
      const dy = e.clientY - camState.lastY;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
      if (!camState.moved && Math.hypot(e.clientX - camState.startX, e.clientY - camState.startY) > 9) {
        camState.moved = true;
      }
      if (camState.moved) {
        camState.targetYaw = Math.max(-0.62, Math.min(0.62, camState.targetYaw - dx * 0.0055));
        camState.targetPitch = Math.max(0.56, Math.min(1.16, camState.targetPitch + dy * 0.0045));
      }
    });

    const endDrag = () => {
      if (camState.dragging && camState.moved) {
        camState.lastDragEndTs = Date.now();
      }
      camState.dragging = false;
      camState.moved = false;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      camState.targetDist = Math.max(6.4, Math.min(13.2, camState.targetDist + (e.deltaY > 0 ? 0.55 : -0.55)));
    }, { passive: false });

    canvas.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        camState.pinchDist = Math.hypot(dx, dy);
      }
    }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && camState.pinchDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const d = Math.hypot(dx, dy);
        camState.targetDist = Math.max(6.4, Math.min(13.2, camState.targetDist - (d - camState.pinchDist) * 0.015));
        camState.pinchDist = d;
        camState.moved = true;
      }
    }, { passive: true });
  }

  function initRenderer(canvas) {
    if (webglFailed || !window.THREE) return false;
    if (renderer && currentCanvas === canvas) return true;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true
      });
      if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      currentCanvas = canvas;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(42, 1, 0.5, 95);
      raycaster = new THREE.Raycaster();

      hemiLight = new THREE.HemisphereLight(0xd8f0e4, 0x26201a, 0.85);
      scene.add(hemiLight);

      dirLight = new THREE.DirectionalLight(0xfff1d6, 1.18);
      dirLight.position.set(6.5, 11.5, 5.5);
      dirLight.castShadow = true;
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.camera.near = 2;
      dirLight.shadow.camera.far = 30;
      dirLight.shadow.camera.left = -7;
      dirLight.shadow.camera.right = 7;
      dirLight.shadow.camera.top = 7;
      dirLight.shadow.camera.bottom = -7;
      dirLight.shadow.bias = -0.001;
      scene.add(dirLight);

      const rimLight = new THREE.DirectionalLight(0x6ecbff, 0.32);
      rimLight.position.set(-7, 5, -6);
      scene.add(rimLight);

      staticGroup = new THREE.Group();
      dynamicGroup = new THREE.Group();
      vfxGroup = new THREE.Group();
      scene.add(staticGroup);
      scene.add(dynamicGroup);
      scene.add(vfxGroup);

      // Selection highlight meshes
      const selGeo = new THREE.RingGeometry(0.36, 0.47, 4);
      selGeo.rotateX(-Math.PI / 2);
      selGeo.rotateY(Math.PI / 4);
      selTileMesh = new THREE.Mesh(selGeo, new THREE.MeshBasicMaterial({ color: 0xffe46b, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
      selTileMesh.visible = false;
      scene.add(selTileMesh);

      const rngGeo = new THREE.RingGeometry(0.94, 1.0, 48);
      rngGeo.rotateX(-Math.PI / 2);
      selRangeRing = new THREE.Mesh(rngGeo, new THREE.MeshBasicMaterial({ color: 0x62f2ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
      selRangeRing.visible = false;
      scene.add(selRangeRing);

      const fillGeo = new THREE.CircleGeometry(0.94, 48);
      fillGeo.rotateX(-Math.PI / 2);
      selRangeFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0x45d8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.12, depthWrite: false }));
      selRangeFill.visible = false;
      scene.add(selRangeFill);

      bindCameraControls(canvas);
      return true;
    } catch (err) {
      webglFailed = true;
      return false;
    }
  }

  function clearGroup(grp) {
    while (grp.children.length > 0) {
      const ch = grp.children[0];
      grp.remove(ch);
    }
  }

  function addPerimeterProp(parent, propType, x, z, seed) {
    const g = new THREE.Group();
    g.position.set(x, 0.05, z);
    if (propType === "bamboo") {
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3b7a4a, roughness: 0.7 });
      for (let i = 0; i < 3; i++) {
        const h = 1.1 + ((seed * (i + 3)) % 7) * 0.14;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, h, 6), stalkMat);
        stalk.position.set((i - 1) * 0.12, h / 2, ((i % 2) - 0.5) * 0.1);
        stalk.castShadow = true;
        g.add(stalk);
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 5), new THREE.MeshStandardMaterial({ color: 0x4f9d5a, roughness: 0.8 }));
        leaf.position.set(stalk.position.x, h + 0.05, stalk.position.z);
        g.add(leaf);
      }
    } else if (propType === "maple") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x4a2f1e, roughness: 0.9 }));
      trunk.position.y = 0.28;
      g.add(trunk);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), new THREE.MeshStandardMaterial({ color: seed % 2 ? 0xc83e2b : 0xe07428, roughness: 0.8 }));
      crown.position.y = 0.72;
      crown.castShadow = true;
      g.add(crown);
    } else if (propType === "pine") {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.4, 6), new THREE.MeshStandardMaterial({ color: 0x402a1d }));
      trunk.position.y = 0.2;
      g.add(trunk);
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x264b42 }));
      c1.position.y = 0.62; g.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 6), new THREE.MeshStandardMaterial({ color: 0xdbeeff }));
      c2.position.y = 0.96; g.add(c2);
    } else if (propType === "brazier") {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.45, 6), new THREE.MeshStandardMaterial({ color: 0x382822, metalness: 0.5, roughness: 0.6 }));
      stand.position.y = 0.22; g.add(stand);
      const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xff7722 }));
      fire.position.y = 0.52; g.add(fire);
    } else if (propType === "obelisk") {
      const stone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.15, 4), new THREE.MeshStandardMaterial({ color: 0x2c203d, roughness: 0.6 }));
      stone.position.y = 0.55; g.add(stone);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0xc968ff }));
      gem.position.y = 1.25; g.add(gem);
    } else {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.24), new THREE.MeshStandardMaterial({ color: 0x5c5349, roughness: 0.85 }));
      col.position.y = 0.34; g.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.32), new THREE.MeshStandardMaterial({ color: 0x7d7060, roughness: 0.8 }));
      cap.position.y = 0.72; g.add(cap);
    }
    parent.add(g);
  }

  function makeGateHpCanvasTex(hp, maxHp, isCoop) {
    const c = document.createElement("canvas");
    c.width = 180; c.height = 56;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 180, 56);
    ctx.fillStyle = "rgba(18, 12, 8, 0.86)";
    ctx.strokeStyle = hp <= 6 ? "#ff5252" : "#ffd86b";
    ctx.lineWidth = 4;
    roundRectPath(ctx, 6, 6, 168, 44, 14);
    ctx.fill(); ctx.stroke();
    ctx.font = "900 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = hp <= 6 ? "#ff7a7a" : "#ffe896";
    ctx.fillText(`${isCoop ? "🤝" : "🏯"} ❤️ ${hp}/${maxHp}`, 90, 29);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function buildStageGeometry(stage, board) {
    clearGroup(staticGroup);
    hitMeshes = [];
    drumObjects = [];
    allyGateObj = null;
    allyGateHpSprite = null;
    allyGateLastHpKey = "";
    enemyGateObj = null;

    curCols = stage.cols;
    curRows = stage.rows;
    const bio = BIOMES[stage.biome || stage.theme] || BIOMES.bamboo;

    scene.background = new THREE.Color(bio.sky);
    scene.fog = new THREE.FogExp2(bio.fog, 0.032);
    hemiLight.color.setHex(bio.hemiSky);
    hemiLight.groundColor.setHex(bio.hemiGnd);
    dirLight.color.setHex(bio.keyColor);
    dirLight.intensity = bio.keyInt;

    // 1. Surrounding water / cloud abyss plane
    const waterGeo = new THREE.PlaneGeometry(54, 54);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({ color: bio.water, roughness: 0.42, metalness: 0.25 });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.92;
    waterMesh.receiveShadow = true;
    staticGroup.add(waterMesh);

    // Distant water-ink mountains ring (for 360° 3D depth)
    const mtnMat = new THREE.MeshStandardMaterial({ color: bio.plinth, roughness: 0.95 });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.2;
      const dist = 14.5 + (i % 3) * 3.2;
      const h = 3.2 + (i % 4) * 1.4;
      const rad = 2.6 + (i % 3) * 0.9;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 5), mtnMat);
      cone.position.set(Math.cos(ang) * dist, -0.92 + h * 0.44, Math.sin(ang) * dist);
      staticGroup.add(cone);
    }

    // 2. Main Sculpted 3D Diorama Plinth
    const bw = curCols * TILE_SIZE;
    const bh = curRows * TILE_SIZE;
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(bw + 0.85, 1.32, bh + 0.85),
      new THREE.MeshStandardMaterial({ color: bio.plinth, roughness: 0.9, metalness: 0.08 })
    );
    plinth.position.set(0, -0.66, 0);
    plinth.receiveShadow = true;
    staticGroup.add(plinth);

    // Carved bronze/gold diorama border trim
    const rimMat = new THREE.MeshStandardMaterial({ color: bio.rim, roughness: 0.45, metalness: 0.55 });
    const barN = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.94, 0.14, 0.12), rimMat);
    barN.position.set(0, 0.02, -(bh / 2 + 0.42));
    const barS = barN.clone(); barS.position.z = (bh / 2 + 0.42);
    const barW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, bh + 0.94), rimMat);
    barW.position.set(-(bw / 2 + 0.42), 0.02, 0);
    const barE = barW.clone(); barE.position.x = (bw / 2 + 0.42);
    staticGroup.add(barN, barS, barW, barE);

    // 3. Individual 3D Tiles (Raised High-Ground Stone Pads vs Recessed Stone Roads)
    const pathSet = new Set(stage.path.map(([c, r]) => `${c},${r}`));
    const mudArr = (stage.special && stage.special.mud) || stage.mudTiles || [];
    const bushArr = (stage.special && stage.special.bush) || stage.bushTiles || [];
    const drumArr = (board.drumTiles && board.drumTiles.length) ? board.drumTiles : ((stage.special && stage.special.drum) || []);
    const mudSet = new Set(mudArr.map(tileKeyStr));
    const bushSet = new Set(bushArr.map(tileKeyStr));
    const drumSet = new Set(drumArr.map(tileKeyStr));

    const highTex = getTexture(bio.highTex, true);
    const roadTex = getTexture(bio.roadTex, true);

    const highSideMat = new THREE.MeshStandardMaterial({ color: 0x4b4236, roughness: 0.88 });
    const highTopMat = new THREE.MeshStandardMaterial({ map: highTex, color: 0xf4ead8, roughness: 0.78, metalness: 0.05 });
    const highMats = [highSideMat, highSideMat, highTopMat, highSideMat, highSideMat, highSideMat];

    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, color: 0xc8bca6, roughness: 0.92 });
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x4d3a24, roughness: 0.65, metalness: 0.1 });

    const highGeo = new THREE.BoxGeometry(0.93, HIGH_H, 0.93);
    const roadGeo = new THREE.BoxGeometry(0.97, ROAD_H, 0.97);

    for (let r = 0; r < curRows; r++) {
      for (let c = 0; c < curCols; c++) {
        const key = `${c},${r}`;
        const pos = tileToWorld(c, r, curCols, curRows);
        const isRoad = pathSet.has(key);
        if (isRoad) {
          const mesh = new THREE.Mesh(roadGeo, mudSet.has(key) ? mudMat : roadMat);
          mesh.position.set(pos.x, ROAD_H / 2, pos.z);
          mesh.receiveShadow = true;
          mesh.userData = { c, r, isRoad: true };
          staticGroup.add(mesh);
          hitMeshes.push(mesh);

          if (mudSet.has(key)) {
            const pud = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), new THREE.MeshBasicMaterial({ color: 0x6b4e2b, transparent: true, opacity: 0.6 }));
            pud.rotation.x = -Math.PI / 2;
            pud.position.set(pos.x, ROAD_H + 0.008, pos.z);
            staticGroup.add(pud);
          }
          if (bushSet.has(key)) {
            for (let k = 0; k < 3; k++) {
              const bsh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: 0x265c36, roughness: 0.9 }));
              bsh.position.set(pos.x + (k - 1) * 0.22, ROAD_H + 0.12, pos.z + (k % 2 ? 0.18 : -0.18));
              staticGroup.add(bsh);
            }
          }
        } else {
          const mesh = new THREE.Mesh(highGeo, highMats);
          mesh.position.set(pos.x, HIGH_H / 2, pos.z);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData = { c, r, isRoad: false };
          staticGroup.add(mesh);
          hitMeshes.push(mesh);

          // Subtle brass corner inset frame on high-ground pads so buildable pads read immediately
          const padRing = new THREE.Mesh(
            new THREE.RingGeometry(0.35, 0.39, 4),
            new THREE.MeshBasicMaterial({ color: drumSet.has(key) ? 0xffd04a : 0xd9c28a, transparent: true, opacity: drumSet.has(key) ? 0.75 : 0.24, side: THREE.DoubleSide })
          );
          padRing.rotation.x = -Math.PI / 2;
          padRing.rotation.z = Math.PI / 4;
          padRing.position.set(pos.x, HIGH_H + 0.006, pos.z);
          staticGroup.add(padRing);
        }
      }
    }

    // 4. Marching direction chevrons along the recessed road
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xffd478, transparent: true, opacity: 0.38, side: THREE.DoubleSide });
    const chevGeo = new THREE.ConeGeometry(0.12, 0.24, 3);
    chevGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < stage.path.length - 1; i += 2) {
      const p0 = tileToWorld(stage.path[i][0], stage.path[i][1], curCols, curRows);
      const p1 = tileToWorld(stage.path[i + 1][0], stage.path[i + 1][1], curCols, curRows);
      const ch = new THREE.Mesh(chevGeo, chevMat);
      ch.position.set((p0.x + p1.x) / 2, ROAD_H + 0.015, (p0.z + p1.z) / 2);
      ch.lookAt(p1.x, ROAD_H + 0.015, p1.z);
      staticGroup.add(ch);
    }

    // 5. 3D Bronze War Drum Altars
    for (const dRaw of drumArr) {
      const [dc, dr] = parseTilePair(dRaw);
      if (!Number.isFinite(dc) || !Number.isFinite(dr)) continue;
      const pos = tileToWorld(dc, dr, curCols, curRows);
      const dg = new THREE.Group();
      dg.position.set(pos.x, HIGH_H, pos.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x6b4720, metalness: 0.6, roughness: 0.4 }));
      base.position.y = 0.07; dg.add(base);
      const drumSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.5 }));
      drumSkin.position.y = 0.15; dg.add(drumSkin);

      // 8-neighbor golden aura ring
      const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(1.12, 1.24, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd559, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.02;
      dg.add(auraRing);

      // Vertical charge beam (scales with board.drumCharge)
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.26, 1.4, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffdf66, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 0.72;
      dg.add(beam);

      staticGroup.add(dg);
      drumObjects.push({ group: dg, auraRing, beam, c: dc, r: dr });
    }

    // 6. 3D Enemy Demon Gate at path[0]
    const eStart = tileToWorld(stage.path[0][0], stage.path[0][1], curCols, curRows);
    enemyGateObj = new THREE.Group();
    enemyGateObj.position.set(eStart.x, ROAD_H, eStart.z - 0.18);
    const ePilMat = new THREE.MeshStandardMaterial({ color: 0x2a1832, roughness: 0.7, metalness: 0.3 });
    const ePilL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), ePilMat); ePilL.position.set(-0.36, 0.46, 0);
    const ePilR = ePilL.clone(); ePilR.position.x = 0.36;
    const eBeam = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: 0x5c1830, roughness: 0.5 }));
    eBeam.position.set(0, 0.94, 0);
    const ePortal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.80),
      new THREE.MeshBasicMaterial({ map: getTexture("assets/battle/prop_enemy_gate.png", true), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide })
    );
    ePortal.position.set(0, 0.50, 0.05);
    enemyGateObj.add(ePilL, ePilR, eBeam, ePortal);
    staticGroup.add(enemyGateObj);

    // 7. 3D Friendly Vermilion Dog Fortress Gate at path[last]
    const aEnd = tileToWorld(stage.path[stage.path.length - 1][0], stage.path[stage.path.length - 1][1], curCols, curRows);
    allyGateObj = new THREE.Group();
    allyGateObj.position.set(aEnd.x, ROAD_H, aEnd.z + 0.16);
    const aPilMat = new THREE.MeshStandardMaterial({ color: 0xa82a20, roughness: 0.6 });
    const aPilL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.14), aPilMat); aPilL.position.set(-0.36, 0.44, 0);
    const aPilR = aPilL.clone(); aPilR.position.x = 0.36;
    const aRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.34, 4), new THREE.MeshStandardMaterial({ color: 0xc99636, roughness: 0.45, metalness: 0.35 }));
    aRoof.rotation.y = Math.PI / 4;
    aRoof.position.set(0, 1.02, 0);
    const aFacade = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.84),
      new THREE.MeshBasicMaterial({ map: getTexture("assets/battle/prop_ally_gate.png", true), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide })
    );
    aFacade.position.set(0, 0.46, 0.06);
    allyGateHpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    allyGateHpSprite.scale.set(1.18, 0.36, 1);
    allyGateHpSprite.position.set(0, 1.38, 0);
    allyGateHpSprite.renderOrder = 30;
    allyGateObj.add(aPilL, aPilR, aRoof, aFacade, allyGateHpSprite);
    staticGroup.add(allyGateObj);

    // 8. Perimeter 3D Biome Props
    const propSpots = [
      [-(bw / 2 + 0.28), -(bh / 2 + 0.25)], [bw / 2 + 0.28, -(bh / 2 + 0.25)],
      [-(bw / 2 + 0.28), bh / 2 + 0.25], [bw / 2 + 0.28, bh / 2 + 0.25],
      [-(bw / 2 + 0.30), 0], [bw / 2 + 0.30, 0],
      [-(bw / 2 + 0.28), -bh * 0.26], [bw / 2 + 0.28, bh * 0.26]
    ];
    propSpots.forEach(([px, pz], idx) => addPerimeterProp(staticGroup, bio.propType, px, pz, idx + 1));

    // 9. 3D Atmospheric Weather Particles
    if (weatherPoints) { scene.remove(weatherPoints); weatherPoints = null; }
    const pCnt = 48;
    const posArr = new Float32Array(pCnt * 3);
    for (let i = 0; i < pCnt; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * (bw + 4);
      posArr[i * 3 + 1] = 0.5 + Math.random() * 4.2;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * (bh + 4);
    }
    weatherGeom = new THREE.BufferGeometry();
    weatherGeom.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    weatherPoints = new THREE.Points(
      weatherGeom,
      new THREE.PointsMaterial({ color: bio.weatherColor, size: bio.weather === "snow" ? 0.11 : 0.13, transparent: true, opacity: 0.62, depthWrite: false })
    );
    scene.add(weatherPoints);
  }

  // ==================== Hero HUD Badge Canvas ====================
  function drawUnitBadgeCanvas(canvas, h, u) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const D = window.SHIN_DATA;
    const rb = D.ROLE_BADGES && D.ROLE_BADGES[h.role];
    const el = D.ELEMENTS[h.elem] || { ico: "" };
    // Pill background
    ctx.fillStyle = u.demon ? "rgba(96, 10, 26, 0.90)" : "rgba(18, 13, 10, 0.86)";
    ctx.strokeStyle = u.demon ? "#ff4070" : (u.buffTimer > 0 ? "#6effb8" : "#e5c16a");
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 4, 152, 34, 10);
    ctx.fill(); ctx.stroke();

    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8dc";
    ctx.fillText(`${rb ? rb.ico : el.ico}${h.name} Lv.${u.lv}`, 80, 21);

    // Rage bar underneath
    const rPct = u.demon ? Math.max(0, (u.demonTimer || 0) / 8) : Math.min(1, (u.rage || 0) / 100);
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(14, 42, 132, 9);
    ctx.fillStyle = u.demon ? "#ff2e63" : (rPct >= 1 ? "#ffd740" : "#ff9b3d");
    ctx.fillRect(15, 43, Math.round(130 * rPct), 7);
  }

  function ensureUnitObject(u, h) {
    if (unitMap.has(u.uid)) return unitMap.get(u.uid);
    const g = new THREE.Group();

    // Contact shadow
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.88, 0.88),
      new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.015;
    g.add(sh);

    // Element pedestal ring
    const elColor = ELEM_HEX[h.elem] || 0xffe478;
    const ped = new THREE.Mesh(
      new THREE.RingGeometry(0.30, 0.42, 24),
      new THREE.MeshBasicMaterial({ color: elColor, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    ped.rotation.x = -Math.PI / 2;
    ped.position.y = 0.025;
    g.add(ped);

    // Demon crimson fire aura ring
    const demonAura = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.18),
      new THREE.MeshBasicMaterial({ map: makeRingGlowTexture(), color: 0xff285a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    demonAura.rotation.x = -Math.PI / 2;
    demonAura.position.y = 0.04;
    demonAura.visible = false;
    g.add(demonAura);

    // HD-2D Hero Billboard Sprite
    const sprMat = new THREE.SpriteMaterial({ map: getTexture(h.imgBattle, true), transparent: true, alphaTest: 0.08 });
    const spr = new THREE.Sprite(sprMat);
    spr.scale.set(1.06, 1.06, 1);
    spr.position.y = 0.56;
    g.add(spr);

    // Floating Name/Lv/Rage HUD
    const badgeCanvas = document.createElement("canvas");
    badgeCanvas.width = 160; badgeCanvas.height = 56;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    if (THREE.sRGBEncoding) badgeTex.encoding = THREE.sRGBEncoding;
    const badgeSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false }));
    badgeSpr.scale.set(0.95, 0.33, 1);
    badgeSpr.position.y = 1.24;
    badgeSpr.renderOrder = 25;
    g.add(badgeSpr);

    dynamicGroup.add(g);
    const rec = { group: g, spr, sprMat, ped, demonAura, badgeCanvas, badgeTex, lastBadgeKey: "", lastDemon: false };
    unitMap.set(u.uid, rec);
    return rec;
  }

  // ==================== Enemy HP + Shield Bar Canvas ====================
  function drawEnemyHpCanvas(canvas, e) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = 112, x = 8;
    const hpR = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
    const shR = e.maxShield > 0 ? Math.max(0, Math.min(1, (e.shield || 0) / e.maxShield)) : 0;

    ctx.fillStyle = "rgba(10, 8, 8, 0.85)";
    ctx.fillRect(x - 2, 10, w + 4, 14);
    ctx.fillStyle = e.isBoss ? "#ff3b6b" : (e.isElite ? "#ff9f2e" : "#44e07c");
    ctx.fillRect(x, 12, Math.round(w * hpR), 10);

    if (shR > 0) {
      ctx.fillStyle = "rgba(10, 24, 34, 0.9)";
      ctx.fillRect(x - 2, 2, w + 4, 8);
      ctx.fillStyle = "#5eeeff";
      ctx.fillRect(x, 3, Math.round(w * shR), 6);
    }
  }

  function ensureEnemyObject(e, stage) {
    if (enemyMap.has(e.id)) return enemyMap.get(e.id);
    const g = new THREE.Group();
    const scale = e.isBoss ? 1.32 : (e.isElite ? 0.96 : 0.74);

    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(scale * 0.85, scale * 0.85),
      new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.018;
    g.add(sh);

    const imgSrc = e.isBoss ? ((stage && stage.bossImg) || BOSS_IMG_BY_STAGE[stage.id] || "assets/enemies/enemy_boss_dragon.png") : (ENEMY_IMG_BY_KIND[e.kind] || "assets/enemies/enemy_rat.png");
    const sprMat = new THREE.SpriteMaterial({ map: getTexture(imgSrc, true), transparent: true, alphaTest: 0.08 });
    const spr = new THREE.Sprite(sprMat);
    spr.scale.set(scale, scale, 1);
    spr.position.y = scale * 0.52;
    g.add(spr);

    // 3D Translucent Cyan Energy Shield Sphere
    const shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(scale * 0.52, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0x56e4ff,
        emissive: 0x1e88b8,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.34,
        roughness: 0.15,
        metalness: 0.1,
        depthWrite: false
      })
    );
    shieldSphere.position.y = scale * 0.50;
    shieldSphere.visible = false;
    g.add(shieldSphere);

    // Boss warning ring / status ring
    const statusRing = new THREE.Mesh(
      new THREE.RingGeometry(scale * 0.42, scale * 0.54, 24),
      new THREE.MeshBasicMaterial({ color: 0xff3b52, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.03;
    statusRing.visible = false;
    g.add(statusRing);

    const hpCanvas = document.createElement("canvas");
    hpCanvas.width = 128; hpCanvas.height = 28;
    const hpTex = new THREE.CanvasTexture(hpCanvas);
    const hpSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthTest: false }));
    hpSpr.scale.set(e.isBoss ? 1.15 : 0.72, e.isBoss ? 0.24 : 0.16, 1);
    hpSpr.position.y = scale * 1.14;
    hpSpr.renderOrder = 26;
    g.add(hpSpr);

    dynamicGroup.add(g);
    const rec = { group: g, spr, sprMat, shieldSphere, statusRing, hpCanvas, hpTex, hpSpr, scale, lastHpKey: "" };
    enemyMap.set(e.id, rec);
    return rec;
  }

  function ensureSoldierObject(u) {
    if (soldierMap.has(u.uid)) return soldierMap.get(u.uid);
    const g = new THREE.Group();
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    g.add(sh);

    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSoldierTexture(u.soldier.kind, u.isSupport), transparent: true }));
    spr.scale.set(0.56, 0.56, 1);
    spr.position.y = 0.34;
    g.add(spr);

    dynamicGroup.add(g);
    const rec = { group: g, spr };
    soldierMap.set(u.uid, rec);
    return rec;
  }

  function makeFxTextSprite(f) {
    const c = document.createElement("canvas");
    c.width = 180; c.height = 64;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 180, 64);
    if (f.isCrit) {
      ctx.fillStyle = "#ff7b1c";
      ctx.strokeStyle = "#4d0b04";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(14, 10, 152, 44, 14);
      ctx.fill(); ctx.stroke();
    }
    ctx.font = f.isCrit ? "900 28px sans-serif" : (f.big ? "900 24px sans-serif" : "900 21px sans-serif");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "#160a05";
    ctx.lineWidth = 6;
    ctx.strokeText(f.text, 90, 33);
    ctx.fillStyle = f.color || "#ffffff";
    ctx.fillText(f.text, 90, 33);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.scale.set(f.isCrit ? 1.15 : 0.85, f.isCrit ? 0.42 : 0.31, 1);
    spr.renderOrder = 40;
    return { spr, tex };
  }

  function syncVfx(board, stage) {
    clearGroup(vfxGroup);
    for (const v of board.vfx) {
      const p = 1 - Math.max(0, v.life / Math.max(0.01, v.maxLife));
      const alpha = Math.max(0, 1 - p);
      const col = new THREE.Color(v.color || "#ffe066");
      const p1 = (v.c1 !== undefined && v.r1 !== undefined) ? tileToWorld(v.c1, v.r1, stage.cols, stage.rows) : null;
      const p2 = (v.c2 !== undefined && v.r2 !== undefined) ? tileToWorld(v.c2, v.r2, stage.cols, stage.rows) : null;
      if (!p2) continue;

      if (v.kind === "arrow" && p1) {
        const curX = p1.x + (p2.x - p1.x) * p;
        const curZ = p1.z + (p2.z - p1.z) * p;
        const curY = 0.55 + Math.sin(p * Math.PI) * 0.72;
        const bolt = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 8),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: alpha })
        );
        bolt.position.set(curX, curY, curZ);
        vfxGroup.add(bolt);
      } else if (v.kind === "lightning" && p1) {
        const pts = [];
        for (let s = 0; s <= 5; s++) {
          const t = s / 5;
          const jit = (s === 0 || s === 5) ? 0 : (Math.sin((v.seed || 1) * s * 17) * 0.22);
          pts.push(new THREE.Vector3(p1.x + (p2.x - p1.x) * t + jit, 0.58 + Math.sin(t * Math.PI) * 0.35, p1.z + (p2.z - p1.z) * t - jit));
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: alpha }));
        vfxGroup.add(line);
      } else if (v.kind === "drum_wave" || v.kind === "demonBurst" || v.kind === "cleave_arc" || v.kind === "frost_shatter" || v.kind === "fire" || v.kind === "earth" || v.kind === "ice" || v.kind === "melee_smash") {
        const maxR = v.kind === "drum_wave" ? (v.radius || 3.0) : (v.kind === "demonBurst" ? 1.35 : 0.88);
        const r = Math.max(0.12, maxR * (0.2 + p * 0.85));
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.05, r - 0.14), r, 24),
          new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: alpha * 0.9, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p2.x, 0.34, p2.z);
        vfxGroup.add(ring);
      } else if (v.kind === "levelup") {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.34, 1.8, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: alpha * 0.65, side: THREE.DoubleSide, depthWrite: false })
        );
        pillar.position.set(p2.x, 0.95, p2.z);
        vfxGroup.add(pillar);
      } else {
        // melee_slash / melee_thrust / execute_slash / shatter / toss
        const burst = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24 * (0.6 + p * 0.8), 0),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: alpha * 0.85 })
        );
        burst.position.set(p2.x, 0.52 + p * 0.25, p2.z);
        burst.rotation.y = p * 5;
        vfxGroup.add(burst);
      }
    }
  }

  function syncFxTexts(board, stage) {
    const alive = new Set();
    for (const f of board.fxTexts) {
      if (!f._fxId) f._fxId = Math.random();
      alive.add(f._fxId);
      let rec = fxTextMap.get(f._fxId);
      if (!rec) {
        rec = makeFxTextSprite(f);
        dynamicGroup.add(rec.spr);
        fxTextMap.set(f._fxId, rec);
      }
      const wp = tileToWorld(f.cx, f.cy, stage.cols, stage.rows);
      rec.spr.position.set(wp.x + (f.ox || 0) * 0.015, 1.05 - (f.oy || 0) * 0.018 + (1.1 - Math.min(1.1, f.life)) * 0.45, wp.z);
      rec.spr.material.opacity = f.life > 0.35 ? 1 : Math.max(0, f.life / 0.35);
    }
    for (const [id, rec] of fxTextMap.entries()) {
      if (!alive.has(id)) {
        dynamicGroup.remove(rec.spr);
        rec.tex.dispose();
        rec.spr.material.dispose();
        fxTextMap.delete(id);
      }
    }
  }

  function pickCell(clientX, clientY) {
    if (!renderer || !camera || !raycaster || !currentCanvas) return null;
    const rect = currentCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0 && hits[0].object && hits[0].object.userData) {
      const ud = hits[0].object.userData;
      return { c: ud.c, r: ud.r };
    }
    // Fallback intersection on horizontal y = HIGH_H plane
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HIGH_H);
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) {
      const c = Math.round(pt.x / TILE_SIZE + (curCols - 1) / 2);
      const r = Math.round(pt.z / TILE_SIZE + (curRows - 1) / 2);
      if (c >= 0 && c < curCols && r >= 0 && r < curRows) return { c, r };
    }
    return null;
  }

  function resetCamera() {
    camState.targetYaw = 0.0;
    camState.targetPitch = 0.86;
    camState.targetDist = 9.2;
  }

  function wasDragged() {
    return (Date.now() - camState.lastDragEndTs) < 220;
  }

  function render(canvas, board, stage, timeSec, opts) {
    if (!initRenderer(canvas)) return null;

    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(240, Math.floor(rect.width));
    const ch = Math.max(220, Math.floor(rect.height));
    const dpr = (opts && opts.powerSaver) ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(cw, ch, false);
    }

    const drumArr = (board.drumTiles && board.drumTiles.length) ? board.drumTiles : ((stage.special && stage.special.drum) || []);
    const stageKey = `${stage.id}_${stage.cols}x${stage.rows}_${drumArr.map(tileKeyStr).join("|")}`;
    if (builtStageKey !== stageKey) {
      builtStageKey = stageKey;
      // Clear dynamic pools when switching stage
      for (const rec of unitMap.values()) dynamicGroup.remove(rec.group);
      unitMap.clear();
      for (const rec of enemyMap.values()) dynamicGroup.remove(rec.group);
      enemyMap.clear();
      for (const rec of soldierMap.values()) dynamicGroup.remove(rec.group);
      soldierMap.clear();
      for (const rec of fxTextMap.values()) { dynamicGroup.remove(rec.spr); rec.tex.dispose(); }
      fxTextMap.clear();
      buildStageGeometry(stage, board);
    }

    // Smooth camera lerp + portrait/landscape auto-fit distance
    const aspect = cw / ch;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    camState.yaw += (camState.targetYaw - camState.yaw) * 0.14;
    camState.pitch += (camState.targetPitch - camState.pitch) * 0.14;
    camState.dist += (camState.targetDist - camState.dist) * 0.14;

    // Portrait phones need slightly wider camera pull-back so all 5 columns fit comfortably
    const aspectBoost = aspect < 0.72 ? (0.76 / Math.max(0.45, aspect)) : (aspect < 1.0 ? 1.06 : 0.94);
    const effDist = camState.dist * aspectBoost;
    const shakeX = board.shakeT > 0 ? (Math.sin(timeSec * 52) * 0.14 * board.shakeT) : 0;
    const shakeZ = board.shakeT > 0 ? (Math.cos(timeSec * 46) * 0.10 * board.shakeT) : 0;

    camera.position.set(
      Math.sin(camState.yaw) * Math.cos(camState.pitch) * effDist + shakeX,
      Math.sin(camState.pitch) * effDist,
      Math.cos(camState.yaw) * Math.cos(camState.pitch) * effDist + 0.35 + shakeZ
    );
    camera.lookAt(0, 0.18, 0.18);

    // Animate War Drums
    const drumRatio = Math.max(0, Math.min(1, (board.drumCharge || 0) / 100));
    for (const dObj of drumObjects) {
      dObj.beam.scale.y = Math.max(0.08, drumRatio);
      dObj.beam.position.y = 0.12 + 0.65 * drumRatio;
      dObj.beam.material.opacity = drumRatio >= 1 ? (0.42 + Math.sin(timeSec * 6) * 0.18) : (0.12 + drumRatio * 0.24);
      dObj.auraRing.material.opacity = drumRatio >= 1 ? (0.46 + Math.sin(timeSec * 5) * 0.22) : 0.24;
      dObj.auraRing.rotation.z = timeSec * 0.4;
    }

    // Update Ally Gate HP badge
    if (allyGateHpSprite) {
      const maxHp = board.maxHp || 20;
      const hpKey = `${board.hp}_${maxHp}`;
      if (allyGateLastHpKey !== hpKey) {
        allyGateLastHpKey = hpKey;
        if (allyGateHpSprite.material.map) allyGateHpSprite.material.map.dispose();
        allyGateHpSprite.material.map = makeGateHpCanvasTex(board.hp, maxHp, maxHp >= 30);
        allyGateHpSprite.material.needsUpdate = true;
      }
    }

    // Selection Tile & 3D Range Ring
    if (opts && opts.selCell) {
      const sp = tileToWorld(opts.selCell.c, opts.selCell.r, curCols, curRows);
      selTileMesh.visible = true;
      selTileMesh.position.set(sp.x, HIGH_H + 0.025, sp.z);
      selTileMesh.scale.setScalar(1 + Math.sin(timeSec * 6) * 0.04);
      if (opts.selUnit) {
        const hSel = window.SHIN_DATA.heroes.find(x => x.id === opts.selUnit.heroId);
        if (hSel && !hSel.isSupport && hSel.range > 0) {
          selRangeRing.visible = true;
          selRangeFill.visible = true;
          selRangeRing.position.set(sp.x, HIGH_H + 0.03, sp.z);
          selRangeFill.position.set(sp.x, HIGH_H + 0.022, sp.z);
          selRangeRing.scale.setScalar(hSel.range * TILE_SIZE);
          selRangeFill.scale.setScalar(hSel.range * TILE_SIZE);
        } else {
          selRangeRing.visible = false;
          selRangeFill.visible = false;
        }
      } else {
        selRangeRing.visible = false;
        selRangeFill.visible = false;
      }
    } else {
      selTileMesh.visible = false;
      selRangeRing.visible = false;
      selRangeFill.visible = false;
    }

    // Sync Units
    const D = window.SHIN_DATA;
    const aliveUids = new Set();
    for (const u of board.units) {
      const h = D.heroes.find(x => x.id === u.heroId);
      if (!h) continue;
      aliveUids.add(u.uid);
      const rec = ensureUnitObject(u, h);
      const wp = tileToWorld(u.c, u.r, curCols, curRows);
      const spawnLift = (u.spawnAnim || 0) * 0.8;
      const bob = Math.sin(timeSec * 3.4 + u.uid * 12) * 0.035;
      const lunge = (u.atkAnim || 0) * 0.16;
      rec.group.position.set(wp.x, HIGH_H + spawnLift, wp.z - lunge);
      rec.spr.position.y = 0.56 + bob;
      const sc = 1.06 + (u.demon ? 0.14 : 0) + (u.atkAnim || 0) * 0.12;
      rec.spr.scale.set(sc, sc, 1);

      if (rec.lastDemon !== !!u.demon) {
        rec.lastDemon = !!u.demon;
        rec.sprMat.map = getTexture(u.demon ? h.imgDemon : h.imgBattle, true);
        rec.sprMat.needsUpdate = true;
      }
      rec.demonAura.visible = !!u.demon;
      if (u.demon) {
        rec.demonAura.rotation.z = timeSec * 2.6;
        const ds = 1.1 + Math.sin(timeSec * 7) * 0.12;
        rec.demonAura.scale.set(ds, ds, 1);
      }

      const bKey = `${u.lv}_${Math.floor((u.rage || 0) / 8)}_${u.demon ? 1 : 0}_${u.buffTimer > 0 ? 1 : 0}`;
      if (rec.lastBadgeKey !== bKey) {
        rec.lastBadgeKey = bKey;
        drawUnitBadgeCanvas(rec.badgeCanvas, h, u);
        rec.badgeTex.needsUpdate = true;
      }
    }
    for (const [uid, rec] of unitMap.entries()) {
      if (!aliveUids.has(uid)) {
        dynamicGroup.remove(rec.group);
        rec.badgeTex.dispose();
        unitMap.delete(uid);
      }
    }

    // Sync Enemies
    const aliveEids = new Set();
    for (const e of board.enemies) {
      if (e.hp <= 0) continue;
      aliveEids.add(e.id);
      const rec = ensureEnemyObject(e, stage);
      const wp = pathPosToWorld(stage, e.pathIdx);
      const flyH = e.flying ? 0.52 : 0;
      const hop = Math.abs(Math.sin(timeSec * 7.5 + e.id * 9)) * (e.stun > 0 ? 0 : 0.08);
      const shk = e.hitShake > 0 ? Math.sin(timeSec * 60) * 0.07 : 0;
      rec.group.position.set(wp.x + shk, ROAD_H, wp.z);
      rec.spr.position.y = rec.scale * 0.52 + flyH + hop;
      rec.hpSpr.position.y = rec.scale * 1.14 + flyH;

      // Hit flash / status color tint
      if (e.hitFlash > 0) rec.sprMat.color.setHex(0xffffff);
      else if (e.frostT > 0 || e.slowT > 0) rec.sprMat.color.setHex(0xa8ecff);
      else if (e.burnT > 0) rec.sprMat.color.setHex(0xffb48a);
      else if (e.stealthed) rec.sprMat.color.setHex(0x8888aa);
      else rec.sprMat.color.setHex(0xffffff);
      rec.sprMat.opacity = e.stealthed ? 0.45 : 1.0;

      // 3D Cyan Energy Shield Sphere
      const hasSh = (e.shield || 0) > 0;
      rec.shieldSphere.visible = hasSh;
      if (hasSh) {
        rec.shieldSphere.position.y = rec.scale * 0.50 + flyH + hop * 0.5;
        rec.shieldSphere.rotation.y = timeSec * 1.4;
        const hitB = e.shieldHit > 0 ? 0.25 : 0;
        rec.shieldSphere.material.opacity = 0.28 + hitB;
        rec.shieldSphere.scale.setScalar(1 + hitB * 0.35);
      }

      // Telegraph or Stun ring
      const showRing = (e.telegraphT > 0) || (e.stun > 0);
      rec.statusRing.visible = showRing;
      if (showRing) {
        rec.statusRing.material.color.setHex(e.telegraphT > 0 ? 0xff2846 : 0xffe44d);
        rec.statusRing.scale.setScalar(1 + Math.sin(timeSec * 12) * 0.14);
      }

      const hKey = `${Math.round(e.hp * 20 / Math.max(1, e.maxHp))}_${Math.round((e.shield || 0) * 16 / Math.max(1, e.maxShield || 1))}`;
      if (rec.lastHpKey !== hKey) {
        rec.lastHpKey = hKey;
        drawEnemyHpCanvas(rec.hpCanvas, e);
        rec.hpTex.needsUpdate = true;
      }
    }
    for (const [eid, rec] of enemyMap.entries()) {
      if (!aliveEids.has(eid)) {
        dynamicGroup.remove(rec.group);
        rec.hpTex.dispose();
        enemyMap.delete(eid);
      }
    }

    // Sync Soldiers (Combat + Logistics)
    const aliveSols = new Set();
    for (const u of board.units) {
      if (!u.soldier || !u.soldier.active) continue;
      aliveSols.add(u.uid);
      const rec = ensureSoldierObject(u);
      const wp = pathPosToWorld(stage, u.soldier.pathIdx);
      const hop = Math.abs(Math.sin(timeSec * 9 + u.uid * 7)) * 0.07;
      rec.group.position.set(wp.x, ROAD_H, wp.z);
      rec.spr.position.y = 0.34 + hop;
    }
    for (const [uid, rec] of soldierMap.entries()) {
      if (!aliveSols.has(uid)) {
        dynamicGroup.remove(rec.group);
        soldierMap.delete(uid);
      }
    }

    // Sync 3D VFX & Damage Numbers
    syncVfx(board, stage);
    syncFxTexts(board, stage);

    // Animate Weather Particles
    if (weatherPoints && weatherGeom && !(opts && opts.powerSaver)) {
      const bio = BIOMES[stage.biome || stage.theme] || BIOMES.bamboo;
      const arr = weatherGeom.attributes.position.array;
      const vy = bio.weather === "ember" ? 0.018 : -0.014;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(timeSec + i) * 0.004;
        arr[i + 1] += vy;
        if (arr[i + 1] < 0.2) arr[i + 1] = 4.6;
        if (arr[i + 1] > 4.8) arr[i + 1] = 0.4;
      }
      weatherGeom.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);

    return {
      is3D: true,
      cw, ch, dpr,
      cell: Math.floor(Math.min(cw / curCols, ch / curRows)),
      ox: 0, oy: 0,
      pickCell
    };
  }

  return { render, pickCell, resetCamera, wasDragged };
})();
