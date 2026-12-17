/**
 * env.js — Handcrafted Golden-Hour Coastal Archipelago:
 * Vertex-colored mossy cliff terrain, weathered masonry, timber docks,
 * lighthouse with sweeping searchlight, radar outpost, crates, and warm mist.
 */
window.ShadowEnv = (() => {
  'use strict';

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function valueNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function fbm(x, y) {
    return (
      valueNoise(x, y) * 0.55 +
      valueNoise(x * 2.1, y * 2.1) * 0.28 +
      valueNoise(x * 4.3, y * 4.3) * 0.17
    );
  }

  // --- Procedural Realistic Surface Textures ---
  function createStoneTextures(scene, baseRgb, contrast = 32, scale = 6) {
    const size = 512;
    const albedoTex = new BABYLON.DynamicTexture(`stoneA_${Math.random()}`, size, scene, true);
    const bumpTex = new BABYLON.DynamicTexture(`stoneB_${Math.random()}`, size, scene, true);
    const aCtx = albedoTex.getContext();
    const bCtx = bumpTex.getContext();

    const aImg = aCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm(x * 0.032, y * 0.032);
        const grain = valueNoise(x * 0.22, y * 0.22);
        const v = n * 0.7 + grain * 0.3;
        const idx = (y * size + x) * 4;
        const delta = (v - 0.5) * contrast;

        aImg.data[idx] = Math.min(255, Math.max(0, baseRgb[0] + delta));
        aImg.data[idx + 1] = Math.min(255, Math.max(0, baseRgb[1] + delta));
        aImg.data[idx + 2] = Math.min(255, Math.max(0, baseRgb[2] + delta));
        aImg.data[idx + 3] = 255;

        const bv = Math.floor(v * 255);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    aCtx.putImageData(aImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    albedoTex.update();
    bumpTex.update();
    albedoTex.uScale = albedoTex.vScale = scale;
    bumpTex.uScale = bumpTex.vScale = scale;
    return { albedoTex, bumpTex };
  }

  function createWoodTextures(scene) {
    const size = 512;
    const albedoTex = new BABYLON.DynamicTexture('woodAlbedo', size, scene, true);
    const bumpTex = new BABYLON.DynamicTexture('woodBump', size, scene, true);
    const aCtx = albedoTex.getContext();
    const bCtx = bumpTex.getContext();

    aCtx.fillStyle = '#6c4f37';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);

    const plankH = 64;
    for (let row = 0; row < size / plankH; row++) {
      const y0 = row * plankH;
      const shade = (hash2(row, 3.1) - 0.5) * 24;
      aCtx.fillStyle = `rgb(${108 + shade}, ${79 + shade * 0.75}, ${55 + shade * 0.55})`;
      aCtx.fillRect(0, y0 + 2, size, plankH - 3);

      // Wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gy = y0 + 4 + Math.random() * (plankH - 8);
        aCtx.fillStyle = `rgba(38, 24, 14, ${0.08 + Math.random() * 0.1})`;
        aCtx.fillRect(0, gy, size, 1.5);
      }

      // Plank seam
      aCtx.fillStyle = '#2d1e12';
      aCtx.fillRect(0, y0, size, 3);
      bCtx.fillStyle = '#1a1a1a';
      bCtx.fillRect(0, y0, size, 4);
    }

    albedoTex.update();
    bumpTex.update();
    albedoTex.uScale = albedoTex.vScale = 2.5;
    bumpTex.uScale = bumpTex.vScale = 2.5;
    return { albedoTex, bumpTex };
  }

  function createEnvReflection(scene) {
    const size = 64;
    const makeFace = (topCol, botCol) => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, topCol);
      g.addColorStop(1, botCol);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return c.toDataURL('image/png');
    };
    const side = makeFace('#536c88', '#3e5361');
    const faces = [
      side, // +x
      side, // -x
      makeFace('#253957', '#536c88'), // +y (sky)
      makeFace('#1c2d38', '#0f1c24'), // -y (sea)
      makeFace('#d9936a', '#4a5f6d'), // +z (sunset glow)
      side, // -z
    ];
    return BABYLON.CubeTexture.CreateFromImages(faces, scene, true);
  }

  // Sculpted island elevation: flat walkable plateau in center, coastal cliffs, lagoon moat, outer ridges
  function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    const centerPlateau = Math.exp(-Math.pow(r / 15.5, 2));
    const n = fbm(x * 0.042 + 7.4, z * 0.042 - 3.2);
    const lagoonDip = Math.exp(-Math.pow((r - 27.5) / 6.8, 2)) * 3.1;
    const outerRidge = Math.max(0, (r - 34) * 0.24) * (0.65 + n);
    const gentleHills = (n - 0.36) * 4.0 * (1 - centerPlateau);
    const pierChannel = Math.exp(-Math.pow(x / 5.5, 2)) * (z > 14 && z < 34 ? 1.4 : 0);
    return Math.max(-2.8, gentleHills + outerRidge - lagoonDip - pierChannel);
  }

  function buildWorld(scene) {
    // --- Golden Hour Sky & Soft Coastal Mist ---
    scene.clearColor = new BABYLON.Color4(0.58, 0.49, 0.44, 1.0);
    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.0058;
    scene.fogColor = new BABYLON.Color3(0.56, 0.5, 0.46);

    scene.environmentTexture = createEnvReflection(scene);
    scene.environmentIntensity = 0.72;

    // Gradient Sunset Sky Dome
    const skyDome = BABYLON.MeshBuilder.CreateSphere('skyDome', { diameter: 340, segments: 24 }, scene);
    const skyMat = new BABYLON.StandardMaterial('skyMat', scene);
    skyMat.backFaceCulling = false;
    skyMat.disableLighting = true;
    const skyTex = new BABYLON.DynamicTexture('skyGrad', { width: 64, height: 512 }, scene, false);
    const sCtx = skyTex.getContext();
    const sg = sCtx.createLinearGradient(0, 0, 0, 512);
    sg.addColorStop(0.0, '#16243b');
    sg.addColorStop(0.32, '#3b5875');
    sg.addColorStop(0.46, '#c27d63');
    sg.addColorStop(0.51, '#f2b880');
    sg.addColorStop(0.56, '#7a7577');
    sg.addColorStop(1.0, '#1c2a38');
    sCtx.fillStyle = sg;
    sCtx.fillRect(0, 0, 64, 512);
    skyTex.update();
    skyMat.emissiveTexture = skyTex;
    skyDome.material = skyMat;
    skyDome.isPickable = false;

    // Low Golden Sun Disc
    const sunDisc = BABYLON.MeshBuilder.CreateDisc('sunDisc', { radius: 8.5, tessellation: 32 }, scene);
    sunDisc.position.set(-85, 28, -95);
    sunDisc.lookAt(BABYLON.Vector3.Zero());
    const sunMat = new BABYLON.StandardMaterial('sunMat', scene);
    sunMat.emissiveColor = new BABYLON.Color3(1.0, 0.85, 0.62);
    sunMat.disableLighting = true;
    sunDisc.material = sunMat;

    // --- Natural Lighting & Long Golden-Hour Shadows ---
    const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0, 1, 0), scene);
    hemi.intensity = 0.72;
    hemi.diffuse = new BABYLON.Color3(0.76, 0.84, 0.96);
    hemi.groundColor = new BABYLON.Color3(0.32, 0.25, 0.21);

    const sunLight = new BABYLON.DirectionalLight('sunLight', new BABYLON.Vector3(0.55, -0.38, 0.65).normalize(), scene);
    sunLight.position = new BABYLON.Vector3(-48, 36, -54);
    sunLight.intensity = 2.6;
    sunLight.diffuse = new BABYLON.Color3(1.0, 0.84, 0.64);
    sunLight.shadowMinZ = 10;
    sunLight.shadowMaxZ = 175;

    const shadowGen = new BABYLON.ShadowGenerator(2048, sunLight);
    shadowGen.usePercentageCloserFiltering = true;
    shadowGen.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;
    shadowGen.bias = 0.0007;
    shadowGen.normalBias = 0.02;

    // --- PBR Materials (Weathered Stone, Timber, Painted Steel, Brass) ---
    const cliffTex = createStoneTextures(scene, [132, 136, 128], 38, 18);
    const cliffMat = new BABYLON.PBRMaterial('cliffMat', scene);
    cliffMat.albedoTexture = cliffTex.albedoTex;
    cliffMat.bumpTexture = cliffTex.bumpTex;
    cliffMat.bumpTexture.level = 0.85;
    cliffMat.metallic = 0.02;
    cliffMat.roughness = 0.9;

    const masonryTex = createStoneTextures(scene, [174, 168, 156], 28, 2);
    const masonryMat = new BABYLON.PBRMaterial('masonryMat', scene);
    masonryMat.albedoTexture = masonryTex.albedoTex;
    masonryMat.bumpTexture = masonryTex.bumpTex;
    masonryMat.bumpTexture.level = 0.75;
    masonryMat.metallic = 0.04;
    masonryMat.roughness = 0.84;

    const whitewashMat = new BABYLON.PBRMaterial('whitewashMat', scene);
    whitewashMat.albedoColor = new BABYLON.Color3(0.86, 0.83, 0.77);
    whitewashMat.bumpTexture = masonryTex.bumpTex;
    whitewashMat.bumpTexture.level = 0.35;
    whitewashMat.metallic = 0.02;
    whitewashMat.roughness = 0.82;

    const rustRedMat = new BABYLON.PBRMaterial('rustRedMat', scene);
    rustRedMat.albedoColor = new BABYLON.Color3(0.56, 0.21, 0.17);
    rustRedMat.metallic = 0.25;
    rustRedMat.roughness = 0.68;

    const woodTex = createWoodTextures(scene);
    const woodMat = new BABYLON.PBRMaterial('woodMat', scene);
    woodMat.albedoTexture = woodTex.albedoTex;
    woodMat.bumpTexture = woodTex.bumpTex;
    woodMat.bumpTexture.level = 0.8;
    woodMat.metallic = 0.02;
    woodMat.roughness = 0.78;

    const steelMat = new BABYLON.PBRMaterial('steelMat', scene);
    steelMat.albedoColor = new BABYLON.Color3(0.24, 0.29, 0.34);
    steelMat.metallic = 0.78;
    steelMat.roughness = 0.42;

    const brassMat = new BABYLON.PBRMaterial('brassMat', scene);
    brassMat.albedoColor = new BABYLON.Color3(0.82, 0.64, 0.32);
    brassMat.metallic = 0.88;
    brassMat.roughness = 0.28;

    const warmLanternMat = new BABYLON.PBRMaterial('warmLantern', scene);
    warmLanternMat.albedoColor = new BABYLON.Color3(1.0, 0.85, 0.55);
    warmLanternMat.emissiveColor = new BABYLON.Color3(1.0, 0.74, 0.36);
    warmLanternMat.roughness = 0.2;

    const glassMat = new BABYLON.PBRMaterial('archGlass', scene);
    glassMat.albedoColor = new BABYLON.Color3(0.7, 0.82, 0.88);
    glassMat.metallic = 0.1;
    glassMat.roughness = 0.1;
    glassMat.alpha = 0.45;

    // --- Vertex-Colored Sculpted Terrain (Grass + Moss + Rock Cliffs) ---
    const terrain = BABYLON.MeshBuilder.CreateGround('terrain', {
      width: 156,
      height: 156,
      subdivisions: 92,
      updatable: true,
    }, scene);
    const positions = terrain.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    const colors = new Float32Array((positions.length / 3) * 4);

    for (let i = 0; i < positions.length; i += 3) {
      positions[i + 1] = getTerrainHeight(positions[i], positions[i + 2]);
    }
    terrain.updateVerticesData(BABYLON.VertexBuffer.PositionKind, positions);
    terrain.createNormals(true);

    const normals = terrain.getVerticesData(BABYLON.VertexBuffer.NormalKind);
    for (let i = 0, c = 0; i < positions.length; i += 3, c += 4) {
      const y = positions[i + 1];
      const ny = normals[i + 1]; // steepness indicator
      const noise = hash2(positions[i] * 0.4, positions[i + 2] * 0.4) * 0.08;

      if (y < -0.35) {
        // Wet coastal sand / slate gravel near waterline
        colors[c] = 0.42 + noise;
        colors[c + 1] = 0.39 + noise;
        colors[c + 2] = 0.34 + noise;
      } else if (ny > 0.82 && y > -0.1) {
        // Warm olive/sage coastal grass on gentle slopes
        colors[c] = 0.34 + noise;
        colors[c + 1] = 0.44 + noise;
        colors[c + 2] = 0.25 + noise * 0.5;
      } else {
        // Weathered grey-ochre cliff rock on steep faces
        colors[c] = 0.56 + noise;
        colors[c + 1] = 0.54 + noise;
        colors[c + 2] = 0.5 + noise;
      }
      colors[c + 3] = 1.0;
    }
    terrain.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
    terrain.material = cliffMat;
    terrain.receiveShadows = true;

    // --- Reflective Coastal Ocean ---
    const waterMesh = BABYLON.MeshBuilder.CreateGround('water', { width: 190, height: 190, subdivisions: 32 }, scene);
    waterMesh.position.y = -0.82;
    const waterMat = new BABYLON.WaterMaterial('waterMat', scene, new BABYLON.Vector2(512, 512));
    waterMat.bumpTexture = cliffTex.bumpTex;
    waterMat.windForce = -3.2;
    waterMat.waveHeight = 0.14;
    waterMat.bumpHeight = 0.1;
    waterMat.waveLength = 0.16;
    waterMat.colorBlendFactor = 0.45;
    waterMat.waterColor = new BABYLON.Color3(0.08, 0.22, 0.28);
    waterMat.waterColor2 = new BABYLON.Color3(0.16, 0.34, 0.4);
    waterMat.addToRenderList(skyDome);
    waterMat.addToRenderList(sunDisc);
    waterMat.addToRenderList(terrain);
    waterMesh.material = waterMat;

    const colliders = [];
    const jumpPads = [];
    const animatedProps = [];

    function registerBoxCollider(x, y, z, w, h, d) {
      colliders.push({
        type: 'box',
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    }

    // --- Helper: Weathered Stone Terrace ---
    function addStoneTerrace(x, y, z, radius, height = 1.6) {
      const base = BABYLON.MeshBuilder.CreateCylinder('terrace', {
        diameterTop: radius * 2,
        diameterBottom: radius * 2.25,
        height,
        tessellation: 18,
      }, scene);
      base.position.set(x, y - height / 2, z);
      base.material = masonryMat;
      base.receiveShadows = true;
      shadowGen.addShadowCaster(base);
      waterMat.addToRenderList(base);

      // Stone coping rim
      const rim = BABYLON.MeshBuilder.CreateTorus('rim', {
        diameter: radius * 1.98,
        thickness: 0.22,
        tessellation: 24,
      }, scene);
      rim.position.set(x, y - 0.08, z);
      rim.material = masonryMat;
      rim.receiveShadows = true;

      colliders.push({ type: 'cyl', x, z, maxY: y, minY: y - height, radius });
      return base;
    }

    // --- Helper: Timber Footbridge / Wooden Pier ---
    function addTimberBridge(x, y, z, length, width, rotY = 0) {
      const deck = BABYLON.MeshBuilder.CreateBox('woodDeck', { width, height: 0.36, depth: length }, scene);
      deck.position.set(x, y - 0.18, z);
      deck.rotation.y = rotY;
      deck.material = woodMat;
      deck.receiveShadows = true;
      shadowGen.addShadowCaster(deck);
      waterMat.addToRenderList(deck);

      // Wooden support pilings & railing posts
      const postCount = Math.max(2, Math.floor(length / 3.5));
      for (let i = 0; i <= postCount; i++) {
        const lz = -length / 2 + (i / postCount) * length;
        [-width / 2 + 0.15, width / 2 - 0.15].forEach((lx) => {
          const post = BABYLON.MeshBuilder.CreateCylinder('post', { diameter: 0.16, height: 1.5, tessellation: 8 }, scene);
          post.parent = deck;
          post.position.set(lx, 0.3, lz);
          post.material = woodMat;
          shadowGen.addShadowCaster(post);
        });
      }

      const cos = Math.abs(Math.cos(rotY));
      const sin = Math.abs(Math.sin(rotY));
      registerBoxCollider(x, y - 0.18, z, width * cos + length * sin, 0.36, width * sin + length * cos);
      return deck;
    }

    // --- Helper: Wooden Cargo Crate & Barrel Props ---
    function addCrateCluster(x, y, z) {
      const c1 = BABYLON.MeshBuilder.CreateBox('crate1', { size: 1.05 }, scene);
      c1.position.set(x, y + 0.525, z);
      c1.rotation.y = 0.28;
      c1.material = woodMat;
      c1.receiveShadows = true;
      shadowGen.addShadowCaster(c1);

      const c2 = BABYLON.MeshBuilder.CreateBox('crate2', { size: 0.8 }, scene);
      c2.position.set(x + 0.9, y + 0.4, z + 0.35);
      c2.rotation.y = -0.4;
      c2.material = woodMat;
      c2.receiveShadows = true;
      shadowGen.addShadowCaster(c2);

      const barrel = BABYLON.MeshBuilder.CreateCylinder('barrel', { diameter: 0.72, height: 1.0, tessellation: 12 }, scene);
      barrel.position.set(x - 0.85, y + 0.5, z + 0.4);
      barrel.material = rustRedMat;
      barrel.receiveShadows = true;
      shadowGen.addShadowCaster(barrel);
    }

    // --- Central Stone Courtyard & Coastal Lighthouse ---
    addStoneTerrace(0, 1.5, 0, 9.2, 2.2);

    // Stone entrance steps
    for (let s = 0; s < 3; s++) {
      const sy = 0.38 + s * 0.38;
      const sz = 10.6 - s * 1.1;
      const step = BABYLON.MeshBuilder.CreateBox(`step_${s}`, { width: 4.8, height: 0.38, depth: 1.2 }, scene);
      step.position.set(0, sy - 0.19, sz);
      step.material = masonryMat;
      step.receiveShadows = true;
      shadowGen.addShadowCaster(step);
      registerBoxCollider(0, sy - 0.19, sz, 4.8, 0.38, 1.2);
    }

    // Lighthouse Tower rising at the north edge of the courtyard
    const lhX = 0;
    const lhZ = -3.8;
    const lhBase = BABYLON.MeshBuilder.CreateCylinder('lhTower', {
      diameterTop: 3.1,
      diameterBottom: 4.4,
      height: 11.5,
      tessellation: 18,
    }, scene);
    lhBase.position.set(lhX, 1.5 + 5.75, lhZ);
    lhBase.material = whitewashMat;
    lhBase.receiveShadows = true;
    shadowGen.addShadowCaster(lhBase);
    waterMat.addToRenderList(lhBase);
    colliders.push({ type: 'cyl', x: lhX, z: lhZ, maxY: 13.0, minY: 1.5, radius: 2.15 });

    const lhBand = BABYLON.MeshBuilder.CreateCylinder('lhBand', {
      diameterTop: 3.4,
      diameterBottom: 3.7,
      height: 2.4,
      tessellation: 18,
    }, scene);
    lhBand.position.set(lhX, 1.5 + 7.2, lhZ);
    lhBand.material = rustRedMat;
    shadowGen.addShadowCaster(lhBand);

    // Gallery Deck + Lantern Room + Cupola Roof
    const gallery = BABYLON.MeshBuilder.CreateCylinder('lhGallery', { diameter: 4.3, height: 0.45, tessellation: 18 }, scene);
    gallery.position.set(lhX, 13.2, lhZ);
    gallery.material = steelMat;
    shadowGen.addShadowCaster(gallery);

    const lanternGlass = BABYLON.MeshBuilder.CreateCylinder('lhGlass', { diameter: 2.6, height: 2.0, tessellation: 16 }, scene);
    lanternGlass.position.set(lhX, 14.3, lhZ);
    lanternGlass.material = glassMat;

    const beaconLamp = BABYLON.MeshBuilder.CreateSphere('lhLamp', { diameter: 1.25, segments: 12 }, scene);
    beaconLamp.position.set(lhX, 14.3, lhZ);
    beaconLamp.material = warmLanternMat;

    const cupola = BABYLON.MeshBuilder.CreateCylinder('lhCupola', { diameterTop: 0.2, diameterBottom: 3.3, height: 1.8, tessellation: 16 }, scene);
    cupola.position.set(lhX, 16.2, lhZ);
    cupola.material = rustRedMat;
    shadowGen.addShadowCaster(cupola);

    // Rotating Soft Volumetric Searchlight Beam
    const beamPivot = new BABYLON.TransformNode('beamPivot', scene);
    beamPivot.position.set(lhX, 14.3, lhZ);
    const beamMat = new BABYLON.StandardMaterial('beamMat', scene);
    beamMat.emissiveColor = new BABYLON.Color3(1.0, 0.82, 0.5);
    beamMat.alpha = 0.095;
    beamMat.disableLighting = true;
    beamMat.backFaceCulling = false;
    const beam = BABYLON.MeshBuilder.CreateCylinder('lhBeam', {
      diameterTop: 9.5,
      diameterBottom: 0.8,
      height: 46,
      tessellation: 20,
    }, scene);
    beam.rotation.z = Math.PI / 2 + 0.14;
    beam.position.set(23, -3.2, 0);
    beam.material = beamMat;
    beam.parent = beamPivot;
    beam.isPickable = false;
    animatedProps.push({ mesh: beamPivot, speedY: 0.35 });

    // --- Outposts, Timber Bridges & Dock ---
    // North-West Radar Ridge (grounded stone bastion towers)
    addStoneTerrace(-17, 2.8, -15, 5.6, 5.5);
    addStoneTerrace(-17, 5.5, -27, 4.0, 8.2);
    addStoneTerrace(-6, 7.8, -27, 3.8, 10.5);
    addStoneTerrace(5, 9.8, -24, 4.2, 12.5);
    addTimberBridge(-9.5, 2.1, -8.2, 11.5, 2.8, Math.PI / 4);

    // Rotating Parabolic Radar Dish on NW Spire
    const radarPost = BABYLON.MeshBuilder.CreateCylinder('radarPost', { diameter: 0.5, height: 2.4, tessellation: 10 }, scene);
    radarPost.position.set(-17, 6.7, -27);
    radarPost.material = steelMat;
    const radarDish = BABYLON.MeshBuilder.CreateCylinder('radarDish', { diameterTop: 3.0, diameterBottom: 0.4, height: 1.0, tessellation: 16 }, scene);
    radarDish.position.set(-17, 8.1, -27);
    radarDish.rotation.x = Math.PI / 3;
    radarDish.material = whitewashMat;
    shadowGen.addShadowCaster(radarDish);
    animatedProps.push({ mesh: radarDish, speedY: 0.55 });

    // South-East Boathouse Terrace & Wooden Pier
    addStoneTerrace(18, 3.0, 14, 5.4, 5.8);
    addStoneTerrace(25, 5.6, 3, 4.0, 8.2);
    addStoneTerrace(23, 8.2, -9, 4.2, 10.8);
    addTimberBridge(10, 2.2, 7.5, 10.2, 2.8, -Math.PI / 3.4);
    addTimberBridge(0, 0.35, 22.5, 15.0, 3.4, 0); // Southern wooden harbor pier into the sea

    // South-West Watchtower Terrace
    addStoneTerrace(-21, 2.2, 17, 5.4, 5.0);
    addStoneTerrace(-29, 4.6, 17, 3.8, 7.4);

    // North-East Weather Station Terrace
    addStoneTerrace(18, 2.4, -18, 5.6, 5.2);

    // Crate Clusters around Courtyard & Pier
    addCrateCluster(4.8, 1.5, 3.5);
    addCrateCluster(-1.0, 0.35, 26.5);
    addCrateCluster(-15.5, 2.8, -16.5);
    addCrateCluster(16.8, 3.0, 15.5);

    // --- Pneumatic Launch Pads (Industrial Brass & Steel Lifts) ---
    function addJumpPad(x, y, z) {
      const base = BABYLON.MeshBuilder.CreateCylinder('liftBase', { diameter: 2.6, height: 0.28, tessellation: 16 }, scene);
      base.position.set(x, y + 0.14, z);
      base.material = steelMat;
      base.receiveShadows = true;

      const brassRing = BABYLON.MeshBuilder.CreateTorus('liftRing', { diameter: 2.1, thickness: 0.14, tessellation: 20 }, scene);
      brassRing.position.set(x, y + 0.28, z);
      brassRing.material = brassMat;

      const centerGlow = BABYLON.MeshBuilder.CreateCylinder('liftGlow', { diameter: 1.5, height: 0.08, tessellation: 16 }, scene);
      centerGlow.position.set(x, y + 0.29, z);
      centerGlow.material = warmLanternMat;

      jumpPads.push({ x, y, z, radius: 1.7 });
    }

    addJumpPad(0, 1.5, -7.2);
    addJumpPad(-17, 2.8, -19.2);
    addJumpPad(18, 3.0, 10.2);
    addJumpPad(-21, 2.2, 13.4);

    // --- Warm Iron Street Lanterns ---
    [
      [-5.5, 1.5, 6.2],
      [5.5, 1.5, 6.2],
      [1.4, 0.35, 28.5],
      [-14.5, 2.8, -13.0],
      [16.0, 3.0, 12.2],
    ].forEach(([lx, ly, lz], i) => {
      const pole = BABYLON.MeshBuilder.CreateCylinder(`pole_${i}`, { diameterTop: 0.14, diameterBottom: 0.22, height: 3.4, tessellation: 8 }, scene);
      pole.position.set(lx, ly + 1.7, lz);
      pole.material = steelMat;
      shadowGen.addShadowCaster(pole);

      const hood = BABYLON.MeshBuilder.CreateCylinder(`hood_${i}`, { diameterTop: 0.12, diameterBottom: 0.6, height: 0.35, tessellation: 8 }, scene);
      hood.position.set(lx, ly + 3.55, lz);
      hood.material = steelMat;

      const bulb = BABYLON.MeshBuilder.CreateSphere(`bulb_${i}`, { diameter: 0.36, segments: 10 }, scene);
      bulb.position.set(lx, ly + 3.3, lz);
      bulb.material = warmLanternMat;
    });

    // --- Organic Boulders & Wind-swept Coastal Pines ---
    const rockMaster = BABYLON.MeshBuilder.CreatePolyhedron('rockMaster', { type: 2, size: 1.45 }, scene);
    rockMaster.material = cliffMat;
    rockMaster.isVisible = false;

    const rockCoords = [
      [-13, 6], [13, 4], [-25, -4], [27, -22], [8, 22], [-10, -24],
      [33, 12], [-34, 8], [15, -31], [-28, -28], [32, -16], [-12, 27],
    ];
    rockCoords.forEach(([rx, rz], i) => {
      const inst = rockMaster.createInstance(`rock_${i}`);
      const ry = getTerrainHeight(rx, rz);
      inst.position.set(rx, ry + 0.35, rz);
      inst.scaling.set(1.3 + (i % 3) * 0.5, 0.7 + (i % 2) * 0.45, 1.1 + ((i + 1) % 3) * 0.5);
      inst.rotation.y = i * 1.15;
      inst.receiveShadows = true;
      shadowGen.addShadowCaster(inst);
    });

    const trunkMat = new BABYLON.PBRMaterial('trunkMat', scene);
    trunkMat.albedoColor = new BABYLON.Color3(0.28, 0.19, 0.13);
    trunkMat.roughness = 0.9;

    const foliageMat = new BABYLON.PBRMaterial('foliageMat', scene);
    foliageMat.albedoColor = new BABYLON.Color3(0.16, 0.27, 0.17);
    foliageMat.roughness = 0.85;
    foliageMat.metallic = 0.02;

    const treeCoords = [
      [-38, -10], [-42, 6], [-36, 26], [38, -6], [42, 16], [36, -26],
      [-14, -40], [12, -42], [-18, 39], [20, 38], [-11, 16], [12, -6],
    ];
    treeCoords.forEach(([tx, tz], i) => {
      const ty = getTerrainHeight(tx, tz);
      if (ty < -0.1) return;
      const tree = new BABYLON.TransformNode(`tree_${i}`, scene);
      tree.position.set(tx, ty, tz);

      const trunk = BABYLON.MeshBuilder.CreateCylinder('trunk', { diameterTop: 0.32, diameterBottom: 0.56, height: 2.4, tessellation: 8 }, scene);
      trunk.position.y = 1.2;
      trunk.material = trunkMat;
      trunk.parent = tree;
      shadowGen.addShadowCaster(trunk);

      for (let c = 0; c < 3; c++) {
        const cone = BABYLON.MeshBuilder.CreateCylinder('cone', {
          diameterTop: 0.06,
          diameterBottom: 3.5 - c * 0.75,
          height: 2.5,
          tessellation: 8,
        }, scene);
        cone.position.y = 2.7 + c * 1.45;
        cone.material = foliageMat;
        cone.parent = tree;
        shadowGen.addShadowCaster(cone);
      }
    });

    return {
      colliders,
      jumpPads,
      animatedProps,
      getTerrainHeight,
      waterMat,
      brassMat,
      warmLanternMat,
      shadowGen,
    };
  }

  return { buildWorld };
})();
