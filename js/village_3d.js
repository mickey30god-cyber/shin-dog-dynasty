// ==================== HD-2D 全 3D 水墨浮空犬島引擎 (Three.js r149) ====================
window.SHIN_VILLAGE_3D = (function () {
  const BLDG_POS = {
    hall:     { x:  0.0, y: 0.34, z: -2.45, color: 0xb8352b, roof: 0xd9a23b, scale: 1.95 },
    academy:  { x: -3.1, y: 0.06, z: -0.35, color: 0x3b6e52, roof: 0x5c9c72, scale: 1.72 },
    forge:    { x:  3.1, y: 0.06, z: -0.35, color: 0x6b3826, roof: 0xd46a2c, scale: 1.72 },
    barracks: { x: -2.4, y: 0.06, z:  2.35, color: 0x3a4f70, roof: 0x6e8cb8, scale: 1.68 },
    market:   { x:  2.4, y: 0.06, z:  2.35, color: 0x8a642c, roof: 0xd9a845, scale: 1.68 }
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let raycaster = null;
  let currentCanvas = null;
  let webglFailed = false;

  let sunLight = null;
  let hemiLight = null;
  let waterMesh = null;
  let cloudGroup = null;
  let lanternOrbs = [];
  let particlePoints = null;
  let particleGeom = null;

  const texCache = new Map();
  const bldgMap = new Map(); // id -> { group, hitMesh, spr, sprMat, roofMesh, lv3Aura, badgeCanvas, badgeTex, lastBadgeKey, lastLv }
  const dogMap = new Map();  // heroId -> { group, spr, sprMat }
  const hitMeshes = [];
  const upgradeBursts = [];
  let burstGroup = null;
  let shadowTex = null;
  let ringGlowTex = null;

  const camState = {
    yaw: 0.0,
    targetYaw: 0.0,
    pitch: 0.64,
    targetPitch: 0.64,
    dist: 12.2,
    targetDist: 12.2,
    focusX: 0, focusZ: 0.15,
    targetFocusX: 0, targetFocusZ: 0.15,
    zoomLevel: 1.0,
    dragging: false,
    moved: false,
    sx: 0, sy: 0, lx: 0, ly: 0,
    pinchDist: 0,
    boundCanvas: null,
    onTapCb: null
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
    g.addColorStop(0, "rgba(0,0,0,0.58)");
    g.addColorStop(0.65, "rgba(0,0,0,0.24)");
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
    g.addColorStop(0.68, "rgba(255,235,150,0.28)");
    g.addColorStop(0.86, "rgba(255,225,110,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ringGlowTex = new THREE.CanvasTexture(c);
    return ringGlowTex;
  }

  function drawBldgBadge(canvas, def, bObj) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const lv = bObj.lv || 1;
    const pend = Math.floor(bObj.pending || 0);
    const D = window.SHIN_DATA;
    const resMeta = (D.RESOURCE_META && def.resKey) ? D.RESOURCE_META[def.resKey] : null;

    // Name & Level plaque
    ctx.fillStyle = lv >= 3 ? "rgba(72, 42, 12, 0.92)" : "rgba(24, 18, 13, 0.88)";
    ctx.strokeStyle = lv >= 3 ? "#ffe169" : "#d9b76a";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(10, 32, 236, 44, 14);
    ctx.fill(); ctx.stroke();

    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = lv >= 3 ? "#fff2a6" : "#fff7e2";
    ctx.fillText(`${def.ico}${def.name} Lv.${lv}`, 128, 54);

    // Pending harvest bubble
    if (pend > 0 && resMeta) {
      ctx.fillStyle = "#1c6b45";
      ctx.strokeStyle = "#8dffbe";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(72, 2, 112, 28, 12);
      ctx.fill(); ctx.stroke();
      ctx.font = "900 17px sans-serif";
      ctx.fillStyle = "#e8fff0";
      ctx.fillText(`${resMeta.ico}+${pend}`, 128, 17);
    }
  }

  function addTree(parent, x, z, isBlossom, scale) {
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06 * scale, 0.11 * scale, 0.65 * scale, 6),
      new THREE.MeshStandardMaterial({ color: 0x543824, roughness: 0.9 })
    );
    trunk.position.y = 0.32 * scale;
    trunk.castShadow = true;
    g.add(trunk);

    if (isBlossom) {
      const cols = [0xffadc2, 0xffc6d6, 0xf28da8];
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry((0.36 - i * 0.05) * scale, 0),
          new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.85 })
        );
        puff.position.set((i - 1) * 0.22 * scale, (0.76 + (i === 1 ? 0.14 : 0)) * scale, (i % 2 ? 0.1 : -0.1) * scale);
        puff.castShadow = true;
        g.add(puff);
      }
    } else {
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 0.72 * scale, 6), new THREE.MeshStandardMaterial({ color: 0x2c6340, roughness: 0.85 }));
      c1.position.y = 0.72 * scale; c1.castShadow = true; g.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.30 * scale, 0.56 * scale, 6), new THREE.MeshStandardMaterial({ color: 0x3b7d50, roughness: 0.85 }));
      c2.position.y = 1.08 * scale; c2.castShadow = true; g.add(c2);
    }
    parent.add(g);
  }

  function addLantern(parent, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x6e665c, roughness: 0.9 }));
    post.position.y = 0.28; g.add(post);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffd266 }));
    orb.position.y = 0.62; g.add(orb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.12, 4), new THREE.MeshStandardMaterial({ color: 0x524c44, roughness: 0.8 }));
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.74; g.add(cap);
    parent.add(g);
    lanternOrbs.push(orb);
  }

  function buildIslandEnvironment() {
    const env = new THREE.Group();

    // 1. Infinite flowing jade-ink sea plane below floating island
    const waterGeo = new THREE.PlaneGeometry(70, 70);
    waterGeo.rotateX(-Math.PI / 2);
    waterMesh = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({ color: 0x265c66, roughness: 0.35, metalness: 0.22 })
    );
    waterMesh.position.y = -2.2;
    waterMesh.receiveShadow = true;
    env.add(waterMesh);

    // 2. Sculpted Floating Mountain Island (bottom rocky crag + top lush green meadow)
    const crag = new THREE.Mesh(
      new THREE.CylinderGeometry(6.15, 2.35, 2.6, 12),
      new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.94, flatShading: true })
    );
    crag.position.y = -1.35;
    env.add(crag);

    // Secondary floating cliff rocks underneath for dramatic silhouette
    const subRockMat = new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const r = 4.6 + (i % 2) * 1.1;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + (i % 3) * 0.28, 0), subRockMat);
      rock.position.set(Math.cos(a) * r, -1.1 - (i % 2) * 0.5, Math.sin(a) * r);
      env.add(rock);
    }

    // Main emerald meadow disc
    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.0, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0x5d8c52, roughness: 0.88 })
    );
    grass.position.y = -0.05;
    grass.receiveShadow = true;
    env.add(grass);

    // Raised North Citadel Stone Terrace for Hall (主公府)
    const northTerrace = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.45, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: 0x9c8e74, roughness: 0.82 })
    );
    northTerrace.position.set(0, 0.16, -2.45);
    northTerrace.receiveShadow = true;
    northTerrace.castShadow = true;
    env.add(northTerrace);

    // Central Stone Compass Plaza (廣場)
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.52, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0xbda988, roughness: 0.78 })
    );
    plaza.position.set(0, 0.04, 0.35);
    plaza.receiveShadow = true;
    env.add(plaza);

    const plazaSeal = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.92, 24),
      new THREE.MeshBasicMaterial({ color: 0xe3b852, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    plazaSeal.rotation.x = -Math.PI / 2;
    plazaSeal.position.set(0, 0.09, 0.35);
    env.add(plazaSeal);

    // Cobblestone radial pathways connecting Plaza to all 5 buildings
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xa69474, roughness: 0.86 });
    Object.values(BLDG_POS).forEach((bp) => {
      const dx = bp.x - 0, dz = bp.z - 0.35;
      const len = Math.hypot(dx, dz);
      const pathBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, len), pathMat);
      pathBox.position.set(bp.x / 2, 0.04, (bp.z + 0.35) / 2);
      pathBox.rotation.y = Math.atan2(dx, dz);
      pathBox.receiveShadow = true;
      env.add(pathBox);
    });

    // South Red-Railed Wooden Bridge & Entrance Torii Gate
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.14, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x8c5230, roughness: 0.8 })
    );
    bridge.position.set(0, 0.05, 5.4);
    env.add(bridge);
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb83528, roughness: 0.6 });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 2.0), railMat); railL.position.set(-0.58, 0.22, 5.4);
    const railR = railL.clone(); railR.position.x = 0.58;
    env.add(railL, railR);

    // South Vermilion Arch Gate
    const archL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.35, 8), railMat); archL.position.set(-0.75, 0.68, 4.45);
    const archR = archL.clone(); archR.position.x = 0.75;
    const archTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: 0xc99636, roughness: 0.5 }));
    archTop.position.set(0, 1.38, 4.45);
    env.add(archL, archR, archTop);

    // 3D Trees & Lanterns around island perimeter
    const trees = [
      [-4.6, -2.8, true, 1.15], [4.6, -2.8, true, 1.15],
      [-5.1, 0.8, false, 1.05], [5.1, 0.8, false, 1.05],
      [-4.2, 3.6, true, 0.95], [4.2, 3.6, true, 0.95],
      [-2.1, -4.5, false, 1.2], [2.1, -4.5, false, 1.2],
      [0.0, -5.0, true, 1.1]
    ];
    trees.forEach(([tx, tz, bl, sc]) => addTree(env, tx, tz, bl, sc));

    const lanterns = [
      [-1.15, -1.0], [1.15, -1.0], [-1.35, 1.55], [1.35, 1.55], [-0.9, 4.2], [0.9, 4.2]
    ];
    lanterns.forEach(([lx, lz]) => addLantern(env, lx, lz));

    // Distant floating ink mountains & orbiting clouds
    const distMtnMat = new THREE.MeshStandardMaterial({ color: 0x3b4d52, roughness: 0.95 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = 19 + (i % 3) * 4;
      const h = 5 + (i % 4) * 2.2;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2 + (i % 3), h, 5), distMtnMat);
      cone.position.set(Math.cos(a) * dist, -2.2 + h * 0.45, Math.sin(a) * dist);
      env.add(cone);
    }

    cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf5f0e2, transparent: true, opacity: 0.52 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const cg = new THREE.Group();
      const rad = 8.4 + (i % 3) * 1.8;
      cg.position.set(Math.cos(a) * rad, -0.4 + (i % 3) * 0.8, Math.sin(a) * rad);
      for (let k = 0; k < 3; k++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.55 - k * 0.1, 8, 6), cloudMat);
        puff.scale.set(1.5, 0.55, 1.0);
        puff.position.set((k - 1) * 0.5, k === 1 ? 0.12 : 0, 0);
        cg.add(puff);
      }
      cloudGroup.add(cg);
    }
    env.add(cloudGroup);

    // Floating petals / fireflies
    const pCnt = 44;
    const pArr = new Float32Array(pCnt * 3);
    for (let i = 0; i < pCnt; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 11;
      pArr[i * 3 + 1] = 0.4 + Math.random() * 3.8;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 11;
    }
    particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
    particlePoints = new THREE.Points(
      particleGeom,
      new THREE.PointsMaterial({ color: 0xffb8cc, size: 0.14, transparent: true, opacity: 0.72, depthWrite: false })
    );
    env.add(particlePoints);

    scene.add(env);
  }

  function ensureBuildingObjects(state) {
    const D = window.SHIN_DATA;
    for (const b of (state.buildings || [])) {
      const def = D.buildings.find(x => x.id === b.id);
      if (!def) continue;
      const bp = BLDG_POS[b.id];
      if (!bp) continue;

      let rec = bldgMap.get(b.id);
      if (!rec) {
        const g = new THREE.Group();
        g.position.set(bp.x, bp.y, bp.z);

        // 3D Stone Foundation Pad
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.18, 1.32, 0.20, 8),
          new THREE.MeshStandardMaterial({ color: 0x8a7d65, roughness: 0.85 })
        );
        pad.position.y = 0.10;
        pad.receiveShadow = true;
        pad.castShadow = true;
        g.add(pad);

        // 3D Architectural Body + Pagoda Roof behind the HD-2D facade (gives rich 3D volume when orbiting!)
        const bodyMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.12, 0.85, 0.92),
          new THREE.MeshStandardMaterial({ color: bp.color, roughness: 0.75 })
        );
        bodyMesh.position.set(0, 0.62, -0.18);
        bodyMesh.castShadow = true;
        g.add(bodyMesh);

        const roofMesh = new THREE.Mesh(
          new THREE.ConeGeometry(1.02, 0.56, 4),
          new THREE.MeshStandardMaterial({ color: bp.roof, roughness: 0.48, metalness: 0.28 })
        );
        roofMesh.rotation.y = Math.PI / 4;
        roofMesh.position.set(0, 1.30, -0.18);
        roofMesh.castShadow = true;
        g.add(roofMesh);

        // Lv.3 Golden Prosperity Ring Aura
        const lv3Aura = new THREE.Mesh(
          new THREE.PlaneGeometry(2.65, 2.65),
          new THREE.MeshBasicMaterial({ map: makeRingGlowTexture(), color: 0xffdf66, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        lv3Aura.rotation.x = -Math.PI / 2;
        lv3Aura.position.y = 0.22;
        lv3Aura.visible = false;
        g.add(lv3Aura);

        // Crisp HD-2D Water-Ink Building Sprite
        const sprMat = new THREE.SpriteMaterial({
          map: getTexture((b.lv >= 3 && def.imgLv3) ? def.imgLv3 : def.img, true),
          transparent: true,
          alphaTest: 0.08
        });
        const spr = new THREE.Sprite(sprMat);
        spr.scale.set(bp.scale, bp.scale, 1);
        spr.position.set(0, bp.scale * 0.52 + 0.14, 0.14);
        g.add(spr);

        // Invisible Raycaster Hit Collider (generous tap area!)
        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 2.3, 2.1),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.set(0, 1.15, 0);
        hitMesh.userData = { bldgId: b.id, plotId: b.plotId };
        g.add(hitMesh);
        hitMeshes.push(hitMesh);

        // Floating Name / Lv / Pending Resource Badge
        const badgeCanvas = document.createElement("canvas");
        badgeCanvas.width = 256; badgeCanvas.height = 84;
        const badgeTex = new THREE.CanvasTexture(badgeCanvas);
        if (THREE.sRGBEncoding) badgeTex.encoding = THREE.sRGBEncoding;
        const badgeSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false }));
        badgeSpr.scale.set(2.15, 0.70, 1);
        badgeSpr.position.set(0, bp.scale + 0.58, 0);
        badgeSpr.renderOrder = 30;
        g.add(badgeSpr);

        scene.add(g);
        rec = { group: g, hitMesh, spr, sprMat, roofMesh, lv3Aura, badgeCanvas, badgeTex, lastBadgeKey: "", lastLv: b.lv || 1 };
        bldgMap.set(b.id, rec);
      }

      const lv = b.lv || 1;
      if (rec.lastLv !== lv) {
        rec.lastLv = lv;
        const src = (lv >= 3 && def.imgLv3) ? def.imgLv3 : def.img;
        rec.sprMat.map = getTexture(src, true);
        rec.sprMat.needsUpdate = true;
        rec.roofMesh.material.color.setHex(lv >= 3 ? 0xf5c842 : bp.roof);
        rec.roofMesh.scale.setScalar(1 + (lv - 1) * 0.12);
      }
      rec.lv3Aura.visible = lv >= 3;

      const bKey = `${lv}_${Math.floor(b.pending || 0)}`;
      if (rec.lastBadgeKey !== bKey) {
        rec.lastBadgeKey = bKey;
        drawBldgBadge(rec.badgeCanvas, def, b);
        rec.badgeTex.needsUpdate = true;
      }
    }
  }

  function syncDogs(state, timeSec) {
    const D = window.SHIN_DATA;
    const shown = (state.dogsVillage || []).slice(0, 8);
    const alive = new Set();
    for (const dog of shown) {
      const h = D.heroes.find(x => x.id === dog.heroId);
      if (!h) continue;
      alive.add(dog.heroId);
      let rec = dogMap.get(dog.heroId);
      if (!rec) {
        const g = new THREE.Group();
        const sh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.68),
          new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
        );
        sh.rotation.x = -Math.PI / 2;
        sh.position.y = 0.08;
        g.add(sh);

        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: getTexture(h.imgCasual || h.imgBattle, true),
          transparent: true,
          alphaTest: 0.08
        }));
        spr.scale.set(0.84, 0.84, 1);
        spr.position.y = 0.50;
        g.add(spr);

        scene.add(g);
        rec = { group: g, spr };
        dogMap.set(dog.heroId, rec);
      }
      // Map normalized village coords (0.18..0.82) to 3D island coords (-4.0..+4.0)
      const wx = (dog.x - 0.5) * 9.2;
      const wz = (dog.y - 0.54) * 8.6;
      const hop = dog.actState === "walk" ? Math.abs(Math.sin(timeSec * 8 + wx * 3)) * 0.09 : Math.sin(timeSec * 3 + wz) * 0.025;
      rec.group.position.set(wx, 0.05, wz);
      rec.spr.position.y = 0.48 + hop;
    }
    for (const [hid, rec] of dogMap.entries()) {
      if (!alive.has(hid)) {
        scene.remove(rec.group);
        dogMap.delete(hid);
      }
    }
  }

  function applyDayNight(daySec) {
    const p = ((daySec || 70) % 360) / 360;
    let skyHex = 0x87b8c9, fogHex = 0x9bc4cc, sunHex = 0xfff4d9, sunInt = 1.25, hemiSky = 0xcceeff, hemiGnd = 0x45633e, isNight = false;
    if (p < 0.17) {
      // 清晨
      skyHex = 0xd9b38c; fogHex = 0xd9b896; sunHex = 0xffd296; sunInt = 1.1; hemiSky = 0xffdfba; hemiGnd = 0x4d5940;
    } else if (p < 0.58) {
      // 白天
      skyHex = 0x8fc0cc; fogHex = 0xa6cfd6; sunHex = 0xfff7e0; sunInt = 1.28; hemiSky = 0xd4f0ff; hemiGnd = 0x4d7344;
    } else if (p < 0.75) {
      // 黃昏
      skyHex = 0x8c4d3e; fogHex = 0x9e5945; sunHex = 0xff8c4a; sunInt = 1.15; hemiSky = 0xffa670; hemiGnd = 0x3b2c26;
    } else {
      // 月夜
      skyHex = 0x16223b; fogHex = 0x1a2845; sunHex = 0x9cc0ff; sunInt = 0.72; hemiSky = 0x4b68a3; hemiGnd = 0x192433; isNight = true;
    }
    scene.background.setHex(skyHex);
    scene.fog.color.setHex(fogHex);
    sunLight.color.setHex(sunHex);
    sunLight.intensity = sunInt;
    hemiLight.color.setHex(hemiSky);
    hemiLight.groundColor.setHex(hemiGnd);

    for (const orb of lanternOrbs) {
      orb.material.color.setHex(isNight ? 0xffe478 : 0xd9b878);
      orb.scale.setScalar(isNight ? 1.35 : 0.85);
    }
    if (particlePoints) {
      particlePoints.material.color.setHex(isNight ? 0xd4ff80 : 0xffb8cc);
      particlePoints.material.size = isNight ? 0.16 : 0.13;
    }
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
      scene.background = new THREE.Color(0x8fc0cc);
      scene.fog = new THREE.FogExp2(0xa6cfd6, 0.022);

      camera = new THREE.PerspectiveCamera(42, 1, 0.5, 110);
      raycaster = new THREE.Raycaster();

      hemiLight = new THREE.HemisphereLight(0xd4f0ff, 0x4d7344, 0.9);
      scene.add(hemiLight);

      sunLight = new THREE.DirectionalLight(0xfff7e0, 1.25);
      sunLight.position.set(8, 13, 7);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 36;
      sunLight.shadow.camera.left = -9;
      sunLight.shadow.camera.right = 9;
      sunLight.shadow.camera.top = 9;
      sunLight.shadow.camera.bottom = -9;
      scene.add(sunLight);

      burstGroup = new THREE.Group();
      scene.add(burstGroup);

      buildIslandEnvironment();
      return true;
    } catch (err) {
      webglFailed = true;
      return false;
    }
  }

  function pickBuilding(clientX, clientY) {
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
      return hits[0].object.userData.bldgId;
    }
    return null;
  }

  function bindInteractions(canvas, onTapWorld) {
    if (!canvas) return false;
    camState.onTapCb = onTapWorld;
    if (camState.boundCanvas === canvas) return true;
    camState.boundCanvas = canvas;
    canvas.style.touchAction = "none";

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      camState.dragging = true;
      camState.moved = false;
      camState.sx = camState.lx = e.clientX;
      camState.sy = camState.ly = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (!camState.dragging) return;
      const dx = e.clientX - camState.lx;
      const dy = e.clientY - camState.ly;
      camState.lx = e.clientX;
      camState.ly = e.clientY;
      if (!camState.moved && Math.hypot(e.clientX - camState.sx, e.clientY - camState.sy) > 9) {
        camState.moved = true;
      }
      if (camState.moved) {
        camState.targetYaw -= dx * 0.0062;
        camState.targetPitch = Math.max(0.36, Math.min(1.16, camState.targetPitch + dy * 0.0048));
      }
    });

    const endPtr = (e) => {
      const wasTap = camState.dragging && !camState.moved;
      camState.dragging = false;
      camState.moved = false;
      if (wasTap && typeof camState.onTapCb === "function" && currentCanvas === canvas) {
        const hitBldgId = pickBuilding(e.clientX, e.clientY);
        const rect = canvas.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
        camState.onTapCb(nx, ny, hitBldgId);
      }
    };
    window.addEventListener("pointerup", endPtr);
    window.addEventListener("pointercancel", endPtr);

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 0.14 : -0.14);
    }, { passive: false });

    canvas.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        camState.pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && camState.pinchDist > 0) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        zoomBy((d - camState.pinchDist) * 0.0035);
        camState.pinchDist = d;
        camState.moved = true;
      }
    }, { passive: true });
    return true;
  }

  function zoomBy(delta) {
    camState.zoomLevel = Math.max(0.7, Math.min(1.85, Number((camState.zoomLevel + delta).toFixed(2))));
    camState.targetDist = 12.2 / camState.zoomLevel;
    return camState.zoomLevel;
  }

  function resetCam() {
    camState.zoomLevel = 1.0;
    camState.targetYaw = 0.0;
    camState.targetPitch = 0.64;
    camState.targetDist = 12.2;
    camState.targetFocusX = 0;
    camState.targetFocusZ = 0.15;
    return 1.0;
  }

  function focusOnPlot(plotId) {
    const D = window.SHIN_DATA;
    const p = (D.VILLAGE_PLOTS || []).find(x => x.id === plotId);
    const bId = p ? p.defaultBldg : plotId;
    const bp = BLDG_POS[bId];
    if (!bp) return;
    camState.targetFocusX = bp.x * 0.45;
    camState.targetFocusZ = bp.z * 0.45;
    camState.zoomLevel = 1.25;
    camState.targetDist = 12.2 / 1.25;
  }

  function triggerUpgradeFx(plotIdOrBldg, isLv3) {
    const D = window.SHIN_DATA;
    const p = (D.VILLAGE_PLOTS || []).find(x => x.id === plotIdOrBldg);
    const bp = BLDG_POS[p ? p.defaultBldg : plotIdOrBldg] || { x: 0, y: 0.2, z: 0 };
    if (!burstGroup) return;
    const cnt = isLv3 ? 28 : 16;
    for (let i = 0; i < cnt; i++) {
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(isLv3 ? 0.14 : 0.10, 0),
        new THREE.MeshBasicMaterial({ color: (isLv3 && i % 2) ? 0x64f5b0 : 0xffe46b, transparent: true, opacity: 1 })
      );
      const a = (Math.PI * 2 * i) / cnt;
      const spd = 1.4 + Math.random() * 1.8;
      mesh.position.set(bp.x, bp.y + 1.0, bp.z);
      burstGroup.add(mesh);
      upgradeBursts.push({ mesh, vx: Math.cos(a) * spd, vy: 2.2 + Math.random() * 2.0, vz: Math.sin(a) * spd, life: 1.15 });
    }
  }

  function render(canvas, state, timeSec, opts) {
    if (!initRenderer(canvas)) return false;

    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(260, Math.floor(rect.width));
    const ch = Math.max(240, Math.floor(rect.height));
    const dpr = (opts && opts.powerSaver) ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(cw, ch, false);
    }

    applyDayNight(state.daySec || 70);
    ensureBuildingObjects(state);
    syncDogs(state, timeSec);

    // Animate clouds, Lv.3 building auras, petals/fireflies, upgrade bursts
    if (cloudGroup) cloudGroup.rotation.y = timeSec * 0.035;
    for (const rec of bldgMap.values()) {
      if (rec.lv3Aura.visible) rec.lv3Aura.rotation.z = timeSec * 0.55;
    }
    if (particlePoints && particleGeom && !(opts && opts.powerSaver)) {
      const arr = particleGeom.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(timeSec * 0.9 + i) * 0.008;
        arr[i + 1] -= 0.008;
        if (arr[i + 1] < 0.2) arr[i + 1] = 4.2;
      }
      particleGeom.attributes.position.needsUpdate = true;
    }
    for (let i = upgradeBursts.length - 1; i >= 0; i--) {
      const u = upgradeBursts[i];
      u.mesh.position.x += u.vx * 0.016;
      u.mesh.position.y += u.vy * 0.016;
      u.mesh.position.z += u.vz * 0.016;
      u.vy -= 4.5 * 0.016;
      u.life -= 0.016;
      u.mesh.material.opacity = Math.max(0, u.life);
      if (u.life <= 0) {
        burstGroup.remove(u.mesh);
        u.mesh.geometry.dispose();
        u.mesh.material.dispose();
        upgradeBursts.splice(i, 1);
      }
    }

    // Smooth camera orbit + aspect ratio auto-fit
    const aspect = cw / ch;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    camState.yaw += (camState.targetYaw - camState.yaw) * 0.12;
    camState.pitch += (camState.targetPitch - camState.pitch) * 0.12;
    camState.dist += (camState.targetDist - camState.dist) * 0.12;
    camState.focusX += (camState.targetFocusX - camState.focusX) * 0.12;
    camState.focusZ += (camState.targetFocusZ - camState.focusZ) * 0.12;

    const aspectBoost = aspect < 0.72 ? (0.82 / Math.max(0.45, aspect)) : (aspect < 1.0 ? 1.1 : 0.95);
    const effDist = camState.dist * aspectBoost;
    camera.position.set(
      camState.focusX + Math.sin(camState.yaw) * Math.cos(camState.pitch) * effDist,
      Math.sin(camState.pitch) * effDist,
      camState.focusZ + Math.cos(camState.yaw) * Math.cos(camState.pitch) * effDist
    );
    camera.lookAt(camState.focusX, 0.42, camState.focusZ);

    renderer.render(scene, camera);
    return true;
  }

  return { render, bindInteractions, zoomBy, resetCam, focusOnPlot, triggerUpgradeFx, isActive: () => !webglFailed && !!window.THREE };
})();
