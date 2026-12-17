(() => {
  'use strict';

  const canvas = document.getElementById('renderCanvas');
  const engine = new BABYLON.Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    antialias: true,
    powerPreference: 'high-performance',
  });

  const scene = new BABYLON.Scene(engine);

  // Subtle warm glow only for lighthouse lamp and lanterns
  const glowLayer = new BABYLON.GlowLayer('glow', scene, {
    mainTextureFixedSize: 512,
    blurKernelSize: 28,
  });
  glowLayer.intensity = 0.28;

  const camera = new BABYLON.ArcRotateCamera(
    'cam',
    -Math.PI / 2 + 0.42,
    1.18,
    19.0,
    new BABYLON.Vector3(0, 2.8, 6),
    scene
  );
  camera.attachControl(canvas, true);
  camera.lowerBetaLimit = 0.34;
  camera.upperBetaLimit = 1.48;
  camera.lowerRadiusLimit = 5.0;
  camera.upperRadiusLimit = 25.0;
  camera.wheelPrecision = 24;
  camera.panningSensibility = 0;
  camera.fov = 0.8;
  camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');

  const env = window.ShadowEnv.buildWorld(scene);
  const realShadowGen = env.shadowGen;

  // Natural Filmic Post-Processing (ACES tone mapping, subtle warm bloom, FXAA)
  const pipeline = new BABYLON.DefaultRenderingPipeline('defaultPipeline', true, scene, [camera]);
  pipeline.fxaaEnabled = true;
  pipeline.samples = 1;
  pipeline.bloomEnabled = true;
  pipeline.bloomThreshold = 0.84;
  pipeline.bloomWeight = 0.22;
  pipeline.bloomKernel = 40;
  pipeline.bloomScale = 0.5;
  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = true;
  pipeline.imageProcessing.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
  pipeline.imageProcessing.exposure = 1.06;
  pipeline.imageProcessing.contrast = 1.08;
  pipeline.imageProcessing.vignetteEnabled = true;
  pipeline.imageProcessing.vignetteWeight = 1.25;
  pipeline.imageProcessing.vignetteColor = new BABYLON.Color4(0.05, 0.04, 0.04, 1);

  function createSoftDustTexture() {
    const tex = new BABYLON.DynamicTexture('dustTex', 64, scene, false);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,244,214,0.95)');
    grad.addColorStop(0.45, 'rgba(245,215,165,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex.update();
    tex.hasAlpha = true;
    return tex;
  }
  const dustTex = createSoftDustTexture();

  // Warm sunlit pollen / coastal breeze motes
  const ambientPS = new BABYLON.ParticleSystem('breezeMotes', 120, scene);
  ambientPS.particleTexture = dustTex;
  ambientPS.emitter = new BABYLON.Vector3(0, 3, 0);
  ambientPS.minEmitBox = new BABYLON.Vector3(-36, -1, -36);
  ambientPS.maxEmitBox = new BABYLON.Vector3(36, 10, 36);
  ambientPS.color1 = new BABYLON.Color4(1.0, 0.9, 0.7, 0.45);
  ambientPS.color2 = new BABYLON.Color4(0.95, 0.85, 0.75, 0.25);
  ambientPS.minSize = 0.08;
  ambientPS.maxSize = 0.22;
  ambientPS.minLifeTime = 4.0;
  ambientPS.maxLifeTime = 7.0;
  ambientPS.emitRate = 18;
  ambientPS.direction1 = new BABYLON.Vector3(0.25, 0.08, 0.15);
  ambientPS.direction2 = new BABYLON.Vector3(0.6, 0.25, 0.35);
  ambientPS.minEmitPower = 0.15;
  ambientPS.maxEmitPower = 0.45;
  ambientPS.start();

  function createNameplate(labelText, accentHex, parentNode) {
    const plane = BABYLON.MeshBuilder.CreatePlane(`plate_${labelText}`, { width: 2.0, height: 0.42 }, scene);
    plane.position.y = 2.6;
    plane.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
    plane.parent = parentNode;
    plane.isPickable = false;

    const tex = new BABYLON.DynamicTexture(`plateTex_${labelText}`, { width: 256, height: 64 }, scene, true);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(24, 21, 18, 0.82)';
    ctx.beginPath();
    ctx.roundRect(18, 10, 220, 44, 10);
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillStyle = '#f3ede2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 128, 33);
    tex.update();
    tex.hasAlpha = true;

    const mat = new BABYLON.StandardMaterial(`plateMat_${labelText}`, scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.disableLighting = true;
    plane.material = mat;
    return plane;
  }

  // --- Handcrafted Stylized Coastal Explorer Character Rig ---
  function buildExplorerRig(name, coatHex, labelName = null) {
    const root = new BABYLON.TransformNode(name, scene);
    const body = new BABYLON.TransformNode(`${name}_body`, scene);
    body.parent = root;

    const coatMat = new BABYLON.PBRMaterial(`${name}_coat`, scene);
    coatMat.albedoColor = BABYLON.Color3.FromHexString(coatHex);
    coatMat.metallic = 0.04;
    coatMat.roughness = 0.84;

    const clothMat = new BABYLON.PBRMaterial(`${name}_cloth`, scene);
    clothMat.albedoColor = new BABYLON.Color3(0.18, 0.19, 0.21);
    clothMat.metallic = 0.02;
    clothMat.roughness = 0.9;

    const leatherMat = new BABYLON.PBRMaterial(`${name}_leather`, scene);
    leatherMat.albedoColor = new BABYLON.Color3(0.32, 0.21, 0.14);
    leatherMat.metallic = 0.05;
    leatherMat.roughness = 0.72;

    const skinMat = new BABYLON.PBRMaterial(`${name}_skin`, scene);
    skinMat.albedoColor = new BABYLON.Color3(0.84, 0.68, 0.56);
    skinMat.metallic = 0.0;
    skinMat.roughness = 0.65;

    const scarfMat = new BABYLON.PBRMaterial(`${name}_scarf`, scene);
    scarfMat.albedoColor = new BABYLON.Color3(0.76, 0.68, 0.55);
    scarfMat.metallic = 0.0;
    scarfMat.roughness = 0.92;

    // Weatherproof Parka Torso (tapered coat silhouette)
    const torso = BABYLON.MeshBuilder.CreateCylinder(`${name}_torso`, {
      diameterTop: 0.58,
      diameterBottom: 0.74,
      height: 0.88,
      tessellation: 14,
    }, scene);
    torso.position.y = 1.28;
    torso.scaling.z = 0.72;
    torso.material = coatMat;
    torso.parent = body;
    realShadowGen.addShadowCaster(torso);

    // Warm wool neck scarf / collar
    const collar = BABYLON.MeshBuilder.CreateTorus(`${name}_collar`, { diameter: 0.44, thickness: 0.14, tessellation: 14 }, scene);
    collar.position.set(0, 1.72, 0.02);
    collar.material = scarfMat;
    collar.parent = body;

    // Field Satchel Backpack + Rolled Canvas Bedroll
    const pack = BABYLON.MeshBuilder.CreateBox(`${name}_pack`, { width: 0.46, height: 0.54, depth: 0.24 }, scene);
    pack.position.set(0, 1.36, -0.28);
    pack.material = leatherMat;
    pack.parent = body;
    realShadowGen.addShadowCaster(pack);

    const bedroll = BABYLON.MeshBuilder.CreateCylinder(`${name}_roll`, { diameter: 0.2, height: 0.52, tessellation: 12 }, scene);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 1.66, -0.28);
    bedroll.material = scarfMat;
    bedroll.parent = body;

    // Head + Knit Beanie + Brass-Rimmed Goggles
    const headPivot = new BABYLON.TransformNode(`${name}_headPivot`, scene);
    headPivot.position.set(0, 1.96, 0);
    headPivot.parent = body;

    const head = BABYLON.MeshBuilder.CreateSphere(`${name}_head`, { diameter: 0.46, segments: 14 }, scene);
    head.scaling.set(0.95, 1.04, 0.98);
    head.material = skinMat;
    head.parent = headPivot;
    realShadowGen.addShadowCaster(head);

    const beanie = BABYLON.MeshBuilder.CreateSphere(`${name}_beanie`, { diameter: 0.49, segments: 12, slice: 0.56 }, scene);
    beanie.position.set(0, 0.04, -0.02);
    beanie.rotation.x = -0.22;
    beanie.material = coatMat;
    beanie.parent = headPivot;

    // Goggle strap / sunglasses bar
    const shades = BABYLON.MeshBuilder.CreateBox(`${name}_shades`, { width: 0.34, height: 0.09, depth: 0.08 }, scene);
    shades.position.set(0, 0.02, 0.2);
    shades.material = clothMat;
    shades.parent = headPivot;

    function makeArm(side) {
      const pivot = new BABYLON.TransformNode(`${name}_arm_${side}`, scene);
      pivot.position.set(side * 0.42, 1.62, 0);
      pivot.parent = body;

      const arm = BABYLON.MeshBuilder.CreateCapsule(`${name}_armMesh_${side}`, { radius: 0.095, height: 0.66, tessellation: 10 }, scene);
      arm.position.y = -0.32;
      arm.material = coatMat;
      arm.parent = pivot;
      realShadowGen.addShadowCaster(arm);

      const glove = BABYLON.MeshBuilder.CreateSphere(`${name}_glove_${side}`, { diameter: 0.16, segments: 8 }, scene);
      glove.position.y = -0.64;
      glove.material = leatherMat;
      glove.parent = pivot;

      return pivot;
    }

    function makeLeg(side) {
      const pivot = new BABYLON.TransformNode(`${name}_leg_${side}`, scene);
      pivot.position.set(side * 0.17, 0.88, 0);
      pivot.parent = body;

      const leg = BABYLON.MeshBuilder.CreateCapsule(`${name}_legMesh_${side}`, { radius: 0.11, height: 0.76, tessellation: 10 }, scene);
      leg.position.y = -0.38;
      leg.material = clothMat;
      leg.parent = pivot;
      realShadowGen.addShadowCaster(leg);

      const boot = BABYLON.MeshBuilder.CreateCapsule(`${name}_boot_${side}`, { radius: 0.125, height: 0.32, tessellation: 10 }, scene);
      boot.rotation.x = Math.PI / 2;
      boot.position.set(0, -0.76, 0.06);
      boot.material = leatherMat;
      boot.parent = pivot;
      realShadowGen.addShadowCaster(boot);

      return pivot;
    }

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    if (labelName) {
      createNameplate(labelName, coatHex, root);
    }

    return { root, body, headPivot, leftArm, rightArm, leftLeg, rightLeg, coatMat, pack };
  }

  function animateRig(rig, phaseObj, horizSpeed, grounded, sprinting, elapsed, dt) {
    if (!grounded) {
      rig.leftLeg.rotation.x = BABYLON.Scalar.Lerp(rig.leftLeg.rotation.x, 0.38, 0.18);
      rig.rightLeg.rotation.x = BABYLON.Scalar.Lerp(rig.rightLeg.rotation.x, -0.45, 0.18);
      rig.leftArm.rotation.x = BABYLON.Scalar.Lerp(rig.leftArm.rotation.x, -1.7, 0.18);
      rig.rightArm.rotation.x = BABYLON.Scalar.Lerp(rig.rightArm.rotation.x, -1.7, 0.18);
      rig.body.rotation.x = BABYLON.Scalar.Lerp(rig.body.rotation.x, 0.1, 0.15);
    } else if (horizSpeed > 0.5) {
      phaseObj.walkPhase += dt * horizSpeed * 1.45;
      const swing = Math.sin(phaseObj.walkPhase) * (sprinting ? 0.88 : 0.65);
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.8;
      rig.rightArm.rotation.x = swing * 0.8;
      rig.body.position.y = Math.abs(Math.cos(phaseObj.walkPhase)) * 0.075;
      rig.body.rotation.x = BABYLON.Scalar.Lerp(rig.body.rotation.x, sprinting ? 0.18 : 0.06, 0.15);
    } else {
      rig.leftLeg.rotation.x *= 0.82;
      rig.rightLeg.rotation.x *= 0.82;
      rig.leftArm.rotation.x *= 0.82;
      rig.rightArm.rotation.x *= 0.82;
      rig.body.position.y = Math.sin(elapsed * 2.2) * 0.02;
      rig.body.rotation.x *= 0.82;
    }
  }

  // --- Local Player ---
  const playerRig = buildExplorerRig('player', '#d97706');
  const player = {
    pos: new BABYLON.Vector3(0, 1.5, 14.5),
    vel: new BABYLON.Vector3(0, 0, 0),
    yaw: Math.PI,
    grounded: false,
    jumpsLeft: 2,
    walkPhase: 0,
    radius: 0.4,
    height: 2.15,
    sprinting: false,
  };
  playerRig.root.position.copyFrom(player.pos);
  env.waterMat.addToRenderList(...playerRig.root.getChildMeshes());

  // Subtle Footstep Dust Puff Particle System
  const stepPS = new BABYLON.ParticleSystem('stepDust', 40, scene);
  stepPS.particleTexture = dustTex;
  stepPS.emitter = playerRig.root;
  stepPS.minEmitBox = new BABYLON.Vector3(-0.2, 0.05, -0.2);
  stepPS.maxEmitBox = new BABYLON.Vector3(0.2, 0.15, 0.2);
  stepPS.color1 = new BABYLON.Color4(0.85, 0.78, 0.68, 0.4);
  stepPS.color2 = new BABYLON.Color4(0.7, 0.64, 0.56, 0.15);
  stepPS.minSize = 0.15;
  stepPS.maxSize = 0.4;
  stepPS.minLifeTime = 0.25;
  stepPS.maxLifeTime = 0.5;
  stepPS.emitRate = 0;
  stepPS.direction1 = new BABYLON.Vector3(-0.4, 0.4, -0.4);
  stepPS.direction2 = new BABYLON.Vector3(0.4, 1.0, 0.4);
  stepPS.start();

  // --- Collectible Clues: Brass Signal Lanterns & Field Cases ---
  const CLUE_LOCATIONS = [
    { x: 0, y: 1.5, z: 3.8, note: 'Keeper’s Ledger: Lighthouse relay was shut off manually at 00:42.' },
    { x: -17, y: 2.8, z: -15, note: 'Radar Log: Marcus’s maintenance key never left the radio shack.' },
    { x: -17, y: 5.5, z: -27, note: 'Dish Sensor: Offshore radio beacon was silent all midnight.' },
    { x: 5, y: 9.8, z: -24, note: 'Cliff Trail: Boot prints smeared with lighthouse lantern oil.' },
    { x: 18, y: 3.0, z: 14, note: 'Boathouse Log: Victor was cataloging tide charts until 01:30.' },
    { x: 23, y: 8.2, z: -9, note: 'East Ridge: Duplicate brass key cut in the workshop.' },
    { x: -29, y: 4.6, z: 17, note: 'West Watch: Lt. Priya confirmed zero boats crossed the channel.' },
    { x: 18, y: 2.4, z: -18, note: 'Weather Post: Dr. Vance’s coat sleeve smells of fresh lantern oil.' },
  ];

  const clues = [];
  CLUE_LOCATIONS.forEach((loc, i) => {
    const holder = new BABYLON.TransformNode(`clue_${i}`, scene);
    holder.position.set(loc.x, loc.y + 0.55, loc.z);

    // Brass lantern body + warm core + handle
    const cap = BABYLON.MeshBuilder.CreateCylinder(`lcap_${i}`, { diameterTop: 0.16, diameterBottom: 0.48, height: 0.18, tessellation: 10 }, scene);
    cap.position.y = 0.28;
    cap.material = env.brassMat;
    cap.parent = holder;

    const glass = BABYLON.MeshBuilder.CreateCylinder(`lglass_${i}`, { diameter: 0.34, height: 0.38, tessellation: 10 }, scene);
    glass.material = env.warmLanternMat;
    glass.parent = holder;

    const base = BABYLON.MeshBuilder.CreateCylinder(`lbase_${i}`, { diameter: 0.44, height: 0.12, tessellation: 10 }, scene);
    base.position.y = -0.24;
    base.material = env.brassMat;
    base.parent = holder;

    clues.push({ id: i, holder, baseY: loc.y + 0.55, note: loc.note, collected: false });
  });

  // --- 4 Witness Characters ---
  const SUSPECT_DATA = [
    { name: 'Dr. Vance (Cyan)', suit: '#1d4ed8', x: -5.8, z: 12.8, line: 'I was down by the harbor pier all night—never stepped inside the lighthouse!' },
    { name: 'Marcus (Amber)', suit: '#b45309', x: -17, yOverride: 2.8, z: -12.5, line: 'Someone duplicated my brass maintenance key while I was at the radar dish.' },
    { name: 'Lt. Priya (Violet)', suit: '#6d28d9', x: 18, yOverride: 2.4, z: -15.5, line: 'No radio signal went out. Whoever sabotaged the beacon walked right up.' },
    { name: 'Victor (Crimson)', suit: '#991b1b', x: 18, yOverride: 3.0, z: 16.5, line: 'Check Dr. Vance’s sleeve—that soot and lantern oil only comes from the tower.' },
  ];

  const npcs = SUSPECT_DATA.map((s, idx) => {
    const label = s.name.replace(/\s*\([^)]*\)/, '');
    const rig = buildExplorerRig(`npc_${idx}`, s.suit, label);
    const y = s.yOverride !== undefined ? s.yOverride : Math.max(0, env.getTerrainHeight(s.x, s.z));
    rig.root.position.set(s.x, y, s.z);
    env.waterMat.addToRenderList(...rig.root.getChildMeshes());
    return { ...s, y, rig, talked: false };
  });

  // --- Multiplayer State & Remote Avatars ---
  const mp = {
    active: false,
    code: null,
    playerId: null,
    name: 'Rowan',
    color: '#d97706',
    remotes: new Map(),
    myFragment: '',
    isIncomplete: false,
    lastChatCount: 0,
    syncInterval: null,
  };

  let gameStarted = false;
  let elapsed = 0;

  // No-op helper removed; HarborNet handles HTTP + P2P transparently.

  function beginSession(isMultiplayer, code = null, playerId = null) {
    gameStarted = true;
    elapsed = 0;
    document.getElementById('lobby-modal').classList.add('hidden');
    const intro = document.getElementById('intro-banner');
    intro.classList.remove('hidden');
    setTimeout(() => intro.classList.add('fade-out'), 2400);

    playerRig.coatMat.albedoColor = BABYLON.Color3.FromHexString(mp.color);

    if (isMultiplayer) {
      mp.active = true;
      mp.code = code;
      mp.playerId = playerId;
      document.getElementById('hud-room').textContent = `ROOM ${code}`;
      document.getElementById('hud-room').classList.remove('hidden');
      document.getElementById('btn-copy-invite').classList.remove('hidden');
      document.getElementById('btn-fragment').classList.remove('hidden');
      document.getElementById('btn-solve').classList.remove('hidden');
      document.getElementById('mp-chat').classList.remove('hidden');
      mp.syncInterval = setInterval(syncMultiplayer, 65);
      syncMultiplayer();
    }
  }

  function renderMpChat(chatList) {
    if (chatList.length === mp.lastChatCount) return;
    mp.lastChatCount = chatList.length;
    const box = document.getElementById('mp-chat-log');
    box.innerHTML = chatList
      .map((m) => `<div class="chat-line"><strong>${m.sender}:</strong> ${m.text.replace(/</g, '&lt;')}</div>`)
      .join('');
    box.scrollTop = box.scrollHeight;
  }

  async function syncMultiplayer() {
    if (!mp.active) return;
    try {
      const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
      const data = await window.HarborNet.sync({
        x: player.pos.x,
        y: player.pos.y,
        z: player.pos.z,
        yaw: player.yaw,
        speed: horizSpeed,
        grounded: player.grounded,
        sprinting: player.sprinting,
      });
      if (!data) return;

      const serverPlayers = data.players || {};
      const onlineCount = Object.keys(serverPlayers).length;
      document.getElementById('hud-players').textContent = `${onlineCount} Online`;

      const me = serverPlayers[mp.playerId];
      if (me && me.fragment) {
        mp.myFragment = me.fragment;
        mp.isIncomplete = !!me.isIncomplete;
        document.getElementById('secret-fragment-box').classList.remove('hidden');
        document.getElementById('secret-fragment-text').textContent =
          me.fragment + (me.isIncomplete ? ' (Partial note — compare with your team.)' : '');
      }

      for (const cid of data.collectedClues || []) {
        const c = clues[cid];
        if (c && !c.collected) {
          c.collected = true;
          c.holder.setEnabled(false);
          cluesFound++;
          if (!collectedNotes.includes(c.note)) collectedNotes.push(c.note);
          updateHUD();
        }
      }

      const activeIds = new Set();
      for (const [pid, rp] of Object.entries(serverPlayers)) {
        if (pid === mp.playerId) continue;
        activeIds.add(pid);
        let rem = mp.remotes.get(pid);
        if (!rem) {
          const rig = buildExplorerRig(`rem_${pid}`, rp.color || '#2563eb', rp.name);
          rig.root.position.set(rp.x, rp.y, rp.z);
          env.waterMat.addToRenderList(...rig.root.getChildMeshes());
          rem = {
            rig,
            targetPos: new BABYLON.Vector3(rp.x, rp.y, rp.z),
            targetYaw: rp.yaw,
            speed: rp.speed,
            grounded: rp.grounded,
            sprinting: rp.sprinting,
            walkPhase: 0,
          };
          mp.remotes.set(pid, rem);
        } else {
          rem.targetPos.set(rp.x, rp.y, rp.z);
          rem.targetYaw = rp.yaw;
          rem.speed = rp.speed;
          rem.grounded = rp.grounded;
          rem.sprinting = rp.sprinting;
        }
      }

      for (const [pid, rem] of mp.remotes.entries()) {
        if (!activeIds.has(pid)) {
          rem.rig.root.dispose();
          mp.remotes.delete(pid);
        }
      }

      renderMpChat(data.chat || []);

      if (data.verdict) {
        const resEl = document.getElementById('verdict-result');
        resEl.classList.remove('hidden');
        resEl.textContent = data.verdict.solved
          ? `CASE SOLVED by ${data.verdict.by}! (${data.verdict.guess})`
          : `${data.verdict.by} named ${data.verdict.guess} — alibi held up.`;
      }
    } catch {
      // Ignore transient poll errors
    }
  }

  // --- Lobby Events ---
  const urlRoom = new URLSearchParams(window.location.search).get('room');
  if (urlRoom) document.getElementById('lobby-code').value = urlRoom.toUpperCase();

  document.getElementById('btn-play-solo').addEventListener('click', () => {
    mp.name = document.getElementById('lobby-name').value.trim() || 'Rowan';
    mp.color = document.getElementById('lobby-color').value;
    beginSession(false);
  });

  document.getElementById('btn-create-room').addEventListener('click', async () => {
    mp.name = document.getElementById('lobby-name').value.trim() || 'Rowan';
    mp.color = document.getElementById('lobby-color').value;
    try {
      const res = await window.HarborNet.createRoom(mp.name, mp.color);
      beginSession(true, res.code, res.playerId);
    } catch (err) {
      const errEl = document.getElementById('lobby-err');
      errEl.textContent = `Could not create room (${err.message}).`;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('btn-join-room').addEventListener('click', async () => {
    mp.name = document.getElementById('lobby-name').value.trim() || 'Explorer';
    mp.color = document.getElementById('lobby-color').value;
    const code = document.getElementById('lobby-code').value.trim().toUpperCase();
    if (code.length !== 4) {
      const errEl = document.getElementById('lobby-err');
      errEl.textContent = 'Enter a 4-letter room code.';
      errEl.classList.remove('hidden');
      return;
    }
    try {
      const res = await window.HarborNet.joinRoom(code, mp.name, mp.color);
      beginSession(true, res.code, res.playerId);
    } catch (err) {
      const errEl = document.getElementById('lobby-err');
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('btn-copy-invite').addEventListener('click', async () => {
    const inviteUrl = `${window.location.origin}/?room=${mp.code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showDialogue('Invite Link Copied', `Share with friends: ${inviteUrl}`);
    } catch {
      showDialogue(`Room ${mp.code}`, `Have friends open: ${inviteUrl}`);
    }
  });

  document.getElementById('btn-fragment').addEventListener('click', () => {
    const text = mp.myFragment || 'Syncing observation...';
    showDialogue(mp.isIncomplete ? 'Personal Note (Incomplete)' : 'Personal Note', text);
  });

  document.getElementById('mp-chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('mp-chat-input');
    const text = input.value.trim();
    input.value = '';
    input.blur();
    if (!text || !mp.active) return;
    await window.HarborNet.sendChat(mp.name, text);
    syncMultiplayer();
  });

  function playTone(freq, dur = 0.14) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.02);
    } catch {
      // Ignore audio blocked
    }
  }

  function spawnPickupBurst(pos) {
    const ps = new BABYLON.ParticleSystem('pickupBurst', 24, scene);
    ps.particleTexture = dustTex;
    ps.emitter = pos.clone();
    ps.minEmitBox = new BABYLON.Vector3(-0.15, -0.15, -0.15);
    ps.maxEmitBox = new BABYLON.Vector3(0.15, 0.15, 0.15);
    ps.color1 = new BABYLON.Color4(1.0, 0.85, 0.55, 0.9);
    ps.color2 = new BABYLON.Color4(0.95, 0.65, 0.3, 0.6);
    ps.minSize = 0.14;
    ps.maxSize = 0.34;
    ps.minLifeTime = 0.25;
    ps.maxLifeTime = 0.55;
    ps.manualEmitCount = 24;
    ps.direction1 = new BABYLON.Vector3(-2, 1.5, -2);
    ps.direction2 = new BABYLON.Vector3(2, 4.5, 2);
    ps.gravity = new BABYLON.Vector3(0, -6, 0);
    ps.disposeOnStop = true;
    ps.start();
    setTimeout(() => ps.stop(), 100);
  }

  // --- Gameplay Controls & HUD ---
  const keys = new Set();
  const collectedNotes = [];
  let cluesFound = 0;
  let suspectsTalked = 0;
  let nearNpc = null;
  let dialogueFocus = false;

  function updateHUD() {
    document.getElementById('hud-clues').textContent = `${cluesFound}/${clues.length}`;
    document.getElementById('hud-suspects').textContent = `${suspectsTalked}/${npcs.length}`;
    if (cluesFound + suspectsTalked >= 3) {
      document.getElementById('btn-solve').classList.remove('hidden');
    }
  }

  function showDialogue(speaker, text) {
    document.getElementById('dlg-speaker').textContent = speaker;
    document.getElementById('dlg-text').textContent = text;
    document.getElementById('dialogue-box').classList.remove('hidden');
  }

  function openSolveModal() {
    const ul = document.getElementById('clue-notes');
    ul.innerHTML = collectedNotes.length
      ? collectedNotes.map((n) => `<li>${n}</li>`).join('')
      : '<li>No evidence gathered yet — explore the harbor or speak to witnesses (E).</li>';
    document.getElementById('solve-modal').classList.remove('hidden');
  }

  window.addEventListener('keydown', (e) => {
    const inInput = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (inInput || !gameStarted) return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && !keys.has('Space') && player.jumpsLeft > 0) {
      player.vel.y = player.jumpsLeft === 2 ? 12.6 : 11.4;
      player.grounded = false;
      player.jumpsLeft--;
      stepPS.emitRate = 55;
      setTimeout(() => {
        stepPS.emitRate = 0;
      }, 150);
      playTone(player.jumpsLeft === 1 ? 340 : 480, 0.12);
    }
    keys.add(e.code);

    if (e.key === 'e' || e.key === 'E') {
      if (nearNpc) {
        if (!nearNpc.talked) {
          nearNpc.talked = true;
          suspectsTalked++;
          collectedNotes.push(`${nearNpc.name}: "${nearNpc.line}"`);
          updateHUD();
        }
        dialogueFocus = true;
        showDialogue(nearNpc.name, nearNpc.line);
        playTone(580, 0.1);
      }
    } else if (e.key === 'v' || e.key === 'V') {
      openSolveModal();
    } else if ((e.key === 't' || e.key === 'T') && mp.active) {
      e.preventDefault();
      document.getElementById('mp-chat-input').focus();
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  document.getElementById('btn-reset').addEventListener('click', () => {
    player.pos.set(0, 1.8, 14.5);
    player.vel.set(0, 0, 0);
  });
  document.getElementById('dlg-close').addEventListener('click', () => {
    dialogueFocus = false;
    document.getElementById('dialogue-box').classList.add('hidden');
  });
  document.getElementById('btn-solve').addEventListener('click', openSolveModal);
  document.getElementById('modal-close').addEventListener('click', () => {
    document.getElementById('solve-modal').classList.add('hidden');
  });
  document.getElementById('btn-accuse').addEventListener('click', async () => {
    const guess = document.getElementById('accuse-select').value;
    const resEl = document.getElementById('verdict-result');
    resEl.classList.remove('hidden');
    if (mp.active) {
      await window.HarborNet.sendVerdict(guess, mp.name);
      syncMultiplayer();
    }
    if (guess === 'Dr. Vance (Cyan)') {
      resEl.textContent = `CASE SOLVED! Dr. Vance cut a duplicate key and disabled the lighthouse relay. Time: ${document.getElementById('hud-timer').textContent}`;
      playTone(740, 0.3);
    } else {
      resEl.textContent = `Not quite — ${guess} has a confirmed alibi. Check the lantern oil and key clues.`;
      playTone(220, 0.22);
    }
  });

  function shortestAngleDiff(a, b) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  // --- Main Render & Physics Loop ---
  let lastTime = performance.now();
  let lastFpsUpdate = 0;
  const fpsEl = document.getElementById('hud-fps');
  const camDesiredTarget = new BABYLON.Vector3();

  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now();
    const dt = Math.min(0.04, (now - lastTime) / 1000);
    lastTime = now;

    if (now - lastFpsUpdate >= 350) {
      fpsEl.textContent = `${Math.round(engine.getFps())} FPS`;
      lastFpsUpdate = now;
    }

    if (!gameStarted) {
      camera.alpha += dt * 0.12;
      for (const p of env.animatedProps) {
        if (p.speedY) p.mesh.rotation.y += dt * p.speedY;
      }
      return;
    }

    elapsed += dt;
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(elapsed % 60)).padStart(2, '0');
    document.getElementById('hud-timer').textContent = `${mins}:${secs}`;

    const forward = camera.target.subtract(camera.position);
    forward.y = 0;
    if (forward.lengthSquared() < 0.0001) forward.set(0, 0, 1);
    forward.normalize();
    const right = BABYLON.Vector3.Cross(BABYLON.Axis.Y, forward).normalize();

    let moveInX = 0;
    let moveInZ = 0;
    const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!typing) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveInZ += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveInZ -= 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveInX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveInX += 1;
    }

    player.sprinting = !typing && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const moveSpeed = player.sprinting ? 13.8 : 8.4;

    const wishDir = forward.scale(moveInZ).add(right.scale(moveInX));
    if (wishDir.lengthSquared() > 0.001) {
      wishDir.normalize();
      player.vel.x = BABYLON.Scalar.Lerp(player.vel.x, wishDir.x * moveSpeed, 0.2);
      player.vel.z = BABYLON.Scalar.Lerp(player.vel.z, wishDir.z * moveSpeed, 0.2);
      const targetYaw = Math.atan2(wishDir.x, wishDir.z);
      player.yaw += shortestAngleDiff(player.yaw, targetYaw) * 0.22;
      stepPS.emitRate = player.sprinting && player.grounded ? 16 : 0;
    } else {
      player.vel.x *= 0.78;
      player.vel.z *= 0.78;
      if (player.grounded) stepPS.emitRate = 0;
    }

    const desiredFov = player.sprinting && wishDir.lengthSquared() > 0.01 ? 0.9 : 0.8;
    camera.fov = BABYLON.Scalar.Lerp(camera.fov, desiredFov, 0.1);

    player.vel.y -= 28 * dt;
    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;

    for (const c of env.colliders) {
      if (player.pos.y + 0.22 >= c.maxY || player.pos.y + player.height <= c.minY) continue;
      if (c.type === 'cyl') {
        const dx = player.pos.x - c.x;
        const dz = player.pos.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minDist = c.radius + player.radius;
        if (dist < minDist && dist > 0.001) {
          player.pos.x = c.x + (dx / dist) * minDist;
          player.pos.z = c.z + (dz / dist) * minDist;
        }
      } else if (c.type === 'box') {
        if (
          player.pos.x + player.radius > c.minX &&
          player.pos.x - player.radius < c.maxX &&
          player.pos.z + player.radius > c.minZ &&
          player.pos.z - player.radius < c.maxZ
        ) {
          const dx1 = Math.abs(player.pos.x + player.radius - c.minX);
          const dx2 = Math.abs(c.maxX - (player.pos.x - player.radius));
          const dz1 = Math.abs(player.pos.z + player.radius - c.minZ);
          const dz2 = Math.abs(c.maxZ - (player.pos.z - player.radius));
          const m = Math.min(dx1, dx2, dz1, dz2);
          if (m === dx1) player.pos.x = c.minX - player.radius;
          else if (m === dx2) player.pos.x = c.maxX + player.radius;
          else if (m === dz1) player.pos.z = c.minZ - player.radius;
          else player.pos.z = c.maxZ + player.radius;
        }
      }
    }

    const prevY = player.pos.y;
    player.pos.y += player.vel.y * dt;
    player.grounded = false;

    const groundY = env.getTerrainHeight(player.pos.x, player.pos.z);
    if (player.pos.y <= groundY) {
      player.pos.y = groundY;
      player.vel.y = 0;
      player.grounded = true;
      player.jumpsLeft = 2;
    }

    for (const c of env.colliders) {
      let insideXZ = false;
      if (c.type === 'cyl') {
        insideXZ = Math.hypot(player.pos.x - c.x, player.pos.z - c.z) <= c.radius + player.radius * 0.65;
      } else if (c.type === 'box') {
        insideXZ =
          player.pos.x + player.radius > c.minX &&
          player.pos.x - player.radius < c.maxX &&
          player.pos.z + player.radius > c.minZ &&
          player.pos.z - player.radius < c.maxZ;
      }
      if (!insideXZ) continue;

      if (player.vel.y <= 0 && prevY >= c.maxY - 0.18 && player.pos.y <= c.maxY) {
        player.pos.y = c.maxY;
        player.vel.y = 0;
        player.grounded = true;
        player.jumpsLeft = 2;
      }
    }

    if (player.pos.y < -1.1 || Math.hypot(player.pos.x, player.pos.z) > 68) {
      player.pos.set(0, 1.8, 14.5);
      player.vel.set(0, 0, 0);
    }

    for (const pad of env.jumpPads) {
      if (Math.hypot(player.pos.x - pad.x, player.pos.z - pad.z) < pad.radius && Math.abs(player.pos.y - pad.y) < 0.85) {
        player.vel.y = 21.0;
        player.grounded = false;
        player.jumpsLeft = 1;
        stepPS.emitRate = 80;
        setTimeout(() => {
          stepPS.emitRate = 0;
        }, 250);
        playTone(620, 0.2);
      }
    }

    const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
    playerRig.root.position.copyFrom(player.pos);
    playerRig.root.rotation.y = player.yaw;
    animateRig(playerRig, player, horizSpeed, player.grounded, player.sprinting, elapsed, dt);

    for (const rem of mp.remotes.values()) {
      BABYLON.Vector3.LerpToRef(rem.rig.root.position, rem.targetPos, 0.25, rem.rig.root.position);
      rem.rig.root.rotation.y += shortestAngleDiff(rem.rig.root.rotation.y, rem.targetYaw) * 0.25;
      animateRig(rem.rig, rem, rem.speed, rem.grounded, rem.sprinting, elapsed, dt);
    }

    for (const p of env.animatedProps) {
      if (p.speedY) p.mesh.rotation.y += dt * p.speedY;
    }

    for (const c of clues) {
      if (c.collected) continue;
      c.holder.rotation.y += dt * 0.8;
      c.holder.position.y = c.baseY + Math.sin(elapsed * 2.2 + c.id) * 0.08;

      if (BABYLON.Vector3.Distance(player.pos, c.holder.position) < 1.65) {
        c.collected = true;
        c.holder.setEnabled(false);
        cluesFound++;
        collectedNotes.push(c.note);
        updateHUD();
        spawnPickupBurst(c.holder.position);
        showDialogue('Evidence Found', c.note);
        playTone(720, 0.18);
        if (mp.active) {
          window.HarborNet.collect(c.id, c.note, mp.name).catch(() => {});
        }
      }
    }

    nearNpc = null;
    for (const npc of npcs) {
      npc.rig.body.position.y = Math.sin(elapsed * 2.0 + npc.x) * 0.02;
      const toPlayer = player.pos.subtract(npc.rig.root.position);
      const targetNpcYaw = Math.atan2(toPlayer.x, toPlayer.z);
      npc.rig.root.rotation.y += shortestAngleDiff(npc.rig.root.rotation.y, targetNpcYaw) * 0.08;
      if (BABYLON.Vector3.Distance(player.pos, npc.rig.root.position) < 3.6) {
        nearNpc = npc;
      }
    }

    const promptEl = document.getElementById('interact-prompt');
    if (nearNpc) {
      document.getElementById('interact-name').textContent = nearNpc.name;
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
      if (dialogueFocus) dialogueFocus = false;
    }

    if (elapsed < 2.2) {
      camera.radius = BABYLON.Scalar.Lerp(camera.radius, 9.6, 0.04);
      camera.beta = BABYLON.Scalar.Lerp(camera.beta, 1.18, 0.04);
    }

    if (dialogueFocus && nearNpc) {
      const mid = player.pos.add(nearNpc.rig.root.position).scale(0.5);
      camDesiredTarget.set(mid.x, mid.y + 1.5, mid.z);
      camera.radius = BABYLON.Scalar.Lerp(camera.radius, 6.2, 0.08);
    } else {
      camDesiredTarget.set(player.pos.x, player.pos.y + 1.55, player.pos.z);
    }
    BABYLON.Vector3.LerpToRef(camera.target, camDesiredTarget, 0.14, camera.target);
  });

  updateHUD();
  engine.runRenderLoop(() => scene.render());
  window.addEventListener('resize', () => engine.resize());
})();
