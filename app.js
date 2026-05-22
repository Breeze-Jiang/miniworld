(function() {
  'use strict';

  // ===== 常量 =====
  var WORLD_SIZE = 8;
  var GROUND_THICKNESS = 0.08;

  var TERRAIN_CONFIG = {
    grass:     { groundColor: 0x6db84d, groundY: 0,      hasObjects: false },
    dirt_road: { groundColor: 0xc4a45a, groundY: 0,      hasObjects: false },
    water:     { groundColor: 0x4da6d9, groundY: -0.08,  hasObjects: false },
    stone:     { groundColor: 0x6db84d, groundY: 0,      hasObjects: true, objType: 'stone' },
    tree:      { groundColor: 0x6db84d, groundY: 0,      hasObjects: true, objType: 'tree' },
    house:     { groundColor: 0x6db84d, groundY: 0,      hasObjects: true, objType: 'house' }
  };

  var HOUSE_WALL_COLORS = [0xe8d5b0, 0xf0dcc0, 0xd4c5a0, 0xe0cfa8, 0xeeddbb, 0xdcc8a0];

  var TOOLS = [
    { action: 'place', terrain: 'grass',     emoji: '🌿', label: '草地' },
    { action: 'place', terrain: 'dirt_road', emoji: '🛤️', label: '土路' },
    { action: 'place', terrain: 'water',     emoji: '💧', label: '水' },
    { action: 'place', terrain: 'stone',     emoji: '🪨', label: '石头' },
    { action: 'place', terrain: 'tree',      emoji: '🌳', label: '树' },
    { action: 'place', terrain: 'house',     emoji: '🏠', label: '房子' },
    { action: 'erase',  terrain: null,       emoji: '🧹', label: '擦除' }
  ];

  // ===== DOM 引用 =====
  var app = document.getElementById('app');
  var toolbar = document.getElementById('toolbar');
  var minimapCanvas = document.getElementById('minimap');
  var minimapCtx = minimapCanvas.getContext('2d');
  var slotSelect = document.getElementById('slot-select');
  var btnReset = document.getElementById('btn-reset');
  var btnClear = document.getElementById('btn-clear');
  var tutorial = document.getElementById('tutorial');

  // ===== 场景初始化 =====
  var renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.zIndex = '0';
  app.insertBefore(renderer.domElement, app.firstChild);

  var scene = new THREE.Scene();

  var camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 60);
  camera.position.set(7.8, 8.8, 7.8);
  camera.lookAt(0, 0, 0);

  var spherical = new THREE.Spherical();
  spherical.setFromVector3(camera.position);

  // ===== 光照 =====
  var hemiLight = new THREE.HemisphereLight(0xddeeff, 0x889966, 0.45);
  scene.add(hemiLight);

  var ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
  scene.add(ambientLight);

  var sunLight = new THREE.DirectionalLight(0xfff5e6, 1.1);
  sunLight.position.set(10, 14, 5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 50;
  sunLight.shadow.camera.left = -12;
  sunLight.shadow.camera.right = 12;
  sunLight.shadow.camera.top = 12;
  sunLight.shadow.camera.bottom = -12;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  // ===== 场景分组 =====
  var groundGroup = new THREE.Group();
  var objectsGroup = new THREE.Group();
  scene.add(groundGroup);
  scene.add(objectsGroup);

  // 高亮网格
  var highlightGeo = new THREE.BoxGeometry(1.02, 0.03, 1.02);
  var highlightMat = new THREE.MeshBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0.55, depthTest: true, depthWrite: false });
  var highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
  highlightMesh.visible = false;
  highlightMesh.renderOrder = 999;
  highlightMesh.material.depthTest = true;
  highlightMesh.material.depthWrite = false;
  scene.add(highlightMesh);

  // ===== 数据层 =====
  var allWorldData = [];
  var currentSlot = 0;
  var worldData = null;
  var cellMeshes = [];
  var _bulkOperation = false;

  function initCellMeshesArray() {
    for (var x = 0; x < WORLD_SIZE; x++) {
      cellMeshes[x] = [];
      for (var z = 0; z < WORLD_SIZE; z++) {
        cellMeshes[x][z] = { ground: null, objects: [] };
      }
    }
  }

  function initEmptyWorlds() {
    for (var s = 0; s < 3; s++) {
      allWorldData[s] = [];
      for (var x = 0; x < WORLD_SIZE; x++) {
        allWorldData[s][x] = [];
        for (var z = 0; z < WORLD_SIZE; z++) {
          allWorldData[s][x][z] = { terrain: 'grass', kind: 'grass' };
        }
      }
    }
  }

  function loadAllWorlds() {
    var raw = localStorage.getItem('miniworld_saves');
    if (raw) {
      try {
        var saveData = JSON.parse(raw);
        currentSlot = saveData.currentSlot || 0;
        for (var s = 0; s < 3; s++) {
          allWorldData[s] = [];
          var slotData = saveData.slots['slot' + s];
          for (var x = 0; x < WORLD_SIZE; x++) {
            allWorldData[s][x] = [];
            for (var z = 0; z < WORLD_SIZE; z++) {
              var t = (slotData && slotData[x] && slotData[x][z]) ? slotData[x][z] : 'grass';
              allWorldData[s][x][z] = { terrain: t, kind: t };
            }
          }
        }
      } catch (e) {
        initEmptyWorlds();
      }
    } else {
      initEmptyWorlds();
    }
    worldData = allWorldData[currentSlot];
  }

  function saveWorld() {
    try {
      var saveData = { currentSlot: currentSlot, slots: {} };
      for (var s = 0; s < 3; s++) {
        var slotArr = [];
        for (var x = 0; x < WORLD_SIZE; x++) {
          slotArr[x] = [];
          for (var z = 0; z < WORLD_SIZE; z++) {
            slotArr[x][z] = allWorldData[s][x][z].terrain;
          }
        }
        saveData.slots['slot' + s] = slotArr;
      }
      localStorage.setItem('miniworld_saves', JSON.stringify(saveData));
    } catch (e) { /* quota exceeded, ignore */ }
  }

  function setCell(x, z, terrain) {
    if (x < 0 || x >= WORLD_SIZE || z < 0 || z >= WORLD_SIZE) return;
    worldData[x][z] = { terrain: terrain, kind: terrain };
    clearCellMeshes(x, z);
    createCellMeshes(x, z, terrain);
    updateMinimap();
    if (!_bulkOperation) saveWorld();
  }

  // ===== 网格工厂 =====
  function posHash(x, z) {
    return Math.abs(Math.sin(x * 12.9898 + z * 78.233 + 437.585) * 43758.5453) % 1;
  }

  function disposeMesh(m) {
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) {
        m.material.forEach(function(mat) { mat.dispose(); });
      } else {
        m.material.dispose();
      }
    }
  }

  function clearCellMeshes(x, z) {
    var cell = cellMeshes[x][z];
    if (cell.ground) {
      groundGroup.remove(cell.ground);
      disposeMesh(cell.ground);
      cell.ground = null;
    }
    for (var i = 0; i < cell.objects.length; i++) {
      objectsGroup.remove(cell.objects[i]);
      disposeMesh(cell.objects[i]);
    }
    cell.objects = [];
  }

  function clearAllMeshes() {
    for (var x = 0; x < WORLD_SIZE; x++) {
      for (var z = 0; z < WORLD_SIZE; z++) {
        clearCellMeshes(x, z);
      }
    }
  }

  function createCellMeshes(x, z, terrain) {
    var cfg = TERRAIN_CONFIG[terrain];
    var worldX = x - (WORLD_SIZE - 1) / 2;
    var worldZ = z - (WORLD_SIZE - 1) / 2;

    // 地面
    var groundGeo = new THREE.BoxGeometry(0.98, GROUND_THICKNESS, 0.98);
    var groundMat = new THREE.MeshStandardMaterial({ color: cfg.groundColor, roughness: 0.65, metalness: 0.02 });
    var ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(worldX, cfg.groundY, worldZ);
    ground.receiveShadow = true;
    ground.castShadow = true;
    ground.userData = { x: x, z: z };
    groundGroup.add(ground);
    cellMeshes[x][z].ground = ground;

    // 物体
    if (cfg.hasObjects) {
      var objs = [];
      if (cfg.objType === 'stone') {
        objs = buildStone(x, z, worldX, worldZ);
      } else if (cfg.objType === 'tree') {
        objs = buildTree(x, z, worldX, worldZ);
      } else if (cfg.objType === 'house') {
        objs = buildHouse(x, z, worldX, worldZ);
      }
      for (var i = 0; i < objs.length; i++) {
        objectsGroup.add(objs[i]);
      }
      cellMeshes[x][z].objects = objs;
    }
  }

  function buildStone(x, z, wx, wz) {
    var objs = [];
    var count = Math.floor(posHash(x, z) * 3) + 1;
    for (var i = 0; i < count; i++) {
      var r = 0.12 + posHash(x + i, z) * 0.12;
      var geo = new THREE.IcosahedronGeometry(r, 1);
      var mat = new THREE.MeshStandardMaterial({ color: 0x909090, roughness: 0.45, metalness: 0.05 });
      var stone = new THREE.Mesh(geo, mat);
      stone.position.set(
        wx + (posHash(x, z + i) - 0.5) * 0.45,
        0.06 + r * 0.6,
        wz + (posHash(x + i, z + i) - 0.5) * 0.45
      );
      stone.castShadow = true;
      stone.receiveShadow = true;
      objs.push(stone);
    }
    return objs;
  }

  function buildTree(x, z, wx, wz) {
    var objs = [];
    var h = posHash(x, z);
    var trunkH = 0.5 + h * 0.35;
    var trunkGeo = new THREE.CylinderGeometry(0.07, 0.11, trunkH, 8);
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x8B6914, roughness: 0.6, metalness: 0.02 });
    var trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(wx, trunkH / 2 + 0.04, wz);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    objs.push(trunk);

    var coneCount = 3;
    for (var i = 0; i < coneCount; i++) {
      var cr = 0.32 - i * 0.07;
      var ch = 0.45 - i * 0.05;
      var coneGeo = new THREE.ConeGeometry(cr, ch, 8);
      var leafColor = new THREE.Color().setHSL(0.28 + h * 0.08, 0.7, 0.28 + i * 0.08);
      var coneMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.55, metalness: 0.02 });
      var cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(wx, trunkH + 0.04 + i * 0.32, wz);
      cone.castShadow = true;
      cone.receiveShadow = true;
      objs.push(cone);
    }
    return objs;
  }

  function buildHouse(x, z, wx, wz) {
    var objs = [];
    var h = posHash(x, z);
    var colorIdx = Math.floor(h * HOUSE_WALL_COLORS.length);
    var wallColor = HOUSE_WALL_COLORS[colorIdx];

    var wallGeo = new THREE.BoxGeometry(0.65, 0.55, 0.65);
    var wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.45, metalness: 0.03 });
    var walls = new THREE.Mesh(wallGeo, wallMat);
    walls.position.set(wx, 0.315, wz);
    walls.castShadow = true;
    walls.receiveShadow = true;
    objs.push(walls);

    var roofGeo = new THREE.ConeGeometry(0.5, 0.4, 4);
    var roofMat = new THREE.MeshStandardMaterial({ color: 0xcc4444, roughness: 0.4, metalness: 0.05 });
    var roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(wx, 0.77, wz);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    roof.receiveShadow = true;
    objs.push(roof);

    return objs;
  }

  function rebuildAllCells() {
    clearAllMeshes();
    for (var x = 0; x < WORLD_SIZE; x++) {
      for (var z = 0; z < WORLD_SIZE; z++) {
        createCellMeshes(x, z, worldData[x][z].terrain);
      }
    }
    updateMinimap();
  }

  // ===== 相机控制 =====
  var isDragging = false;
  var dragStart = { x: 0, y: 0 };
  var dragMoved = false;
  var prevMouse = { x: 0, y: 0 };

  function updateCamera() {
    spherical.phi = Math.max(0.15, Math.min(1.35, spherical.phi));
    spherical.radius = Math.max(6, Math.min(24, spherical.radius));
    camera.position.setFromSpherical(spherical);
    camera.lookAt(0, 0.2, 0);
  }

  // ===== 交互 =====
  var raycaster = new THREE.Raycaster();
  var mouse = new THREE.Vector2();
  var currentTool = TOOLS[0];
  var hoveredCell = null;

  function getIntersection(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    return raycaster.intersectObjects(groundGroup.children);
  }

  function getCellFromIntersect(intersects) {
    if (intersects.length > 0) {
      var ud = intersects[0].object.userData;
      if (ud && ud.x !== undefined) {
        return { x: ud.x, z: ud.z };
      }
    }
    return null;
  }

  function updateHighlight(cell) {
    if (cell) {
      var cfg = TERRAIN_CONFIG[worldData[cell.x][cell.z].terrain];
      var worldX = cell.x - (WORLD_SIZE - 1) / 2;
      var worldZ = cell.z - (WORLD_SIZE - 1) / 2;
      highlightMesh.position.set(worldX, cfg.groundY + GROUND_THICKNESS / 2 + 0.015, worldZ);
      highlightMesh.visible = true;
    } else {
      highlightMesh.visible = false;
    }
  }

  function isOnCanvas(event) {
    return event.target === renderer.domElement;
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    if (!isOnCanvas(event)) return;
    isDragging = true;
    dragMoved = false;
    dragStart.x = event.clientX;
    dragStart.y = event.clientY;
    prevMouse.x = event.clientX;
    prevMouse.y = event.clientY;
  }

  function onMouseMove(event) {
    if (isDragging) {
      var dx = event.clientX - prevMouse.x;
      var dy = event.clientY - prevMouse.y;
      if (Math.abs(event.clientX - dragStart.x) > 2 || Math.abs(event.clientY - dragStart.y) > 2) {
        dragMoved = true;
      }
      spherical.theta -= dx * 0.005;
      spherical.phi -= dy * 0.005;
      updateCamera();
      prevMouse.x = event.clientX;
      prevMouse.y = event.clientY;
    }
    // 悬停检测
    if (isOnCanvas(event)) {
      var intersects = getIntersection(event);
      var cell = getCellFromIntersect(intersects);
      if (cell && (!hoveredCell || hoveredCell.x !== cell.x || hoveredCell.z !== cell.z)) {
        hoveredCell = cell;
        updateHighlight(cell);
      } else if (!cell && hoveredCell) {
        hoveredCell = null;
        updateHighlight(null);
      }
    } else if (hoveredCell) {
      hoveredCell = null;
      updateHighlight(null);
    }
  }

  function onMouseUp(event) {
    if (!isDragging) return;
    isDragging = false;
    if (!dragMoved && isOnCanvas(event)) {
      var intersects = getIntersection(event);
      var cell = getCellFromIntersect(intersects);
      if (cell) {
        if (currentTool.action === 'place') {
          setCell(cell.x, cell.z, currentTool.terrain);
        } else if (currentTool.action === 'erase') {
          setCell(cell.x, cell.z, 'grass');
        }
      }
    }
  }

  function onWheel(event) {
    event.preventDefault();
    spherical.radius += event.deltaY * 0.01;
    updateCamera();
  }

  // ===== 工具栏 =====
  function buildToolbar() {
    for (var i = 0; i < TOOLS.length; i++) {
      (function(tool, index) {
        var card = document.createElement('div');
        card.className = 'tool-card' + (index === 0 ? ' active' : '');
        card.innerHTML = '<span class="tool-emoji">' + tool.emoji + '</span><span class="tool-label">' + tool.label + '</span>';
        card.addEventListener('click', function(e) {
          e.stopPropagation();
          currentTool = tool;
          var cards = toolbar.querySelectorAll('.tool-card');
          for (var j = 0; j < cards.length; j++) {
            cards[j].classList.remove('active');
          }
          card.classList.add('active');
        });
        toolbar.appendChild(card);
      })(TOOLS[i], i);
    }
  }

  // ===== 小地图 =====
  var MINIMAP_CELL = 16;
  var MINIMAP_OFFSET = 16;

  function getMinimapGroundColor(terrain) {
    var colors = {
      grass: '#6db84d',
      dirt_road: '#c4a45a',
      water: '#4da6d9',
      stone: '#6db84d',
      tree: '#6db84d',
      house: '#6db84d'
    };
    return colors[terrain] || '#6db84d';
  }

  function updateMinimap() {
    var ctx = minimapCtx;
    var size = minimapCanvas.width;
    ctx.clearRect(0, 0, size, size);

    // 半透明背景（配合 CSS 磨砂玻璃）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, 0, size, size);

    for (var x = 0; x < WORLD_SIZE; x++) {
      for (var z = 0; z < WORLD_SIZE; z++) {
        var px = MINIMAP_OFFSET + x * MINIMAP_CELL;
        var py = MINIMAP_OFFSET + z * MINIMAP_CELL;
        var terrain = worldData[x][z].terrain;

        // 地面色块
        ctx.fillStyle = getMinimapGroundColor(terrain);
        ctx.fillRect(px + 1, py + 1, MINIMAP_CELL - 2, MINIMAP_CELL - 2);

        // 物体剪影
        if (terrain === 'tree') {
          ctx.fillStyle = '#2d6b25';
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 2);
          ctx.lineTo(px + 2, py + 14);
          ctx.lineTo(px + 14, py + 14);
          ctx.closePath();
          ctx.fill();
        } else if (terrain === 'house') {
          ctx.fillStyle = '#cc4444';
          ctx.beginPath();
          ctx.moveTo(px + 8, py + 1);
          ctx.lineTo(px + 1, py + 8);
          ctx.lineTo(px + 15, py + 8);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#dcc8a0';
          ctx.fillRect(px + 4, py + 8, 8, 6);
        } else if (terrain === 'stone') {
          ctx.fillStyle = '#707070';
          ctx.beginPath();
          ctx.arc(px + 8, py + 8, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // ===== 程序化村庄生成 =====
  function generateVillage() {
    _bulkOperation = true;

    // 全部变草地
    for (var x = 0; x < WORLD_SIZE; x++) {
      for (var z = 0; z < WORLD_SIZE; z++) {
        setCell(x, z, 'grass');
      }
    }

    // 水塘
    var pondX = 1 + Math.floor(Math.random() * 5);
    var pondZ = 1 + Math.floor(Math.random() * 5);
    var pondW = Math.random() > 0.5 ? 3 : 2;
    var pondH = pondW === 3 ? 2 : (Math.random() > 0.5 ? 3 : 2);
    for (var dx = 0; dx < pondW; dx++) {
      for (var dz = 0; dz < pondH; dz++) {
        var px = pondX + dx;
        var pz = pondZ + dz;
        if (px < WORLD_SIZE && pz < WORLD_SIZE) {
          setCell(px, pz, 'water');
        }
      }
    }

    // 石堆
    var stoneGroups = 2 + Math.floor(Math.random() * 2);
    for (var sg = 0; sg < stoneGroups; sg++) {
      var tries = 0;
      while (tries < 30) {
        var sx = Math.floor(Math.random() * WORLD_SIZE);
        var sz = Math.floor(Math.random() * WORLD_SIZE);
        if (worldData[sx][sz].terrain === 'grass') {
          setCell(sx, sz, 'stone');
          if (Math.random() > 0.5) {
            var adj = [{dx:1,dz:0},{dx:-1,dz:0},{dx:0,dz:1},{dx:0,dz:-1}];
            var a = adj[Math.floor(Math.random() * 4)];
            var ax = sx + a.dx;
            var az = sz + a.dz;
            if (ax >= 0 && ax < WORLD_SIZE && az >= 0 && az < WORLD_SIZE && worldData[ax][az].terrain === 'grass') {
              setCell(ax, az, 'stone');
            }
          }
          break;
        }
        tries++;
      }
    }

    // 房子
    var houses = [];
    var houseCount = 3 + Math.floor(Math.random() * 3);
    var hAttempts = 0;
    while (houses.length < houseCount && hAttempts < 60) {
      var hx = 1 + Math.floor(Math.random() * 6);
      var hz = 1 + Math.floor(Math.random() * 6);
      if (worldData[hx][hz].terrain !== 'grass') { hAttempts++; continue; }
      var tooClose = false;
      for (var hi = 0; hi < houses.length; hi++) {
        var hh = houses[hi];
        if (Math.abs(hx - hh.x) + Math.abs(hz - hh.z) < 3) { tooClose = true; break; }
      }
      if (!tooClose) {
        setCell(hx, hz, 'house');
        houses.push({ x: hx, z: hz });
      }
      hAttempts++;
    }

    // 树
    var treeCount = 3 + Math.floor(Math.random() * 4);
    var tPlaced = 0;
    var tAttempts = 0;
    while (tPlaced < treeCount && tAttempts < 50) {
      var tx = Math.floor(Math.random() * WORLD_SIZE);
      var tz = Math.floor(Math.random() * WORLD_SIZE);
      if (worldData[tx][tz].terrain === 'grass') {
        var nearHouse = false;
        for (var thi = 0; thi < houses.length; thi++) {
          if (Math.abs(tx - houses[thi].x) + Math.abs(tz - houses[thi].z) < 2) { nearHouse = true; break; }
        }
        if (!nearHouse) {
          setCell(tx, tz, 'tree');
          tPlaced++;
        }
      }
      tAttempts++;
    }

    // 连通小路
    if (houses.length >= 2) {
      houses.sort(function(a, b) { return a.x - b.x || a.z - b.z; });
      for (var hi2 = 0; hi2 < houses.length - 1; hi2++) {
        connectPath(houses[hi2], houses[hi2 + 1]);
      }
    }

    _bulkOperation = false;
    saveWorld();
    updateMinimap();
  }

  function connectPath(a, b) {
    var horizontalFirst = Math.random() > 0.5;
    if (horizontalFirst) {
      pathH(a.x, b.x, a.z);
      pathV(a.z, b.z, b.x);
    } else {
      pathV(a.z, b.z, a.x);
      pathH(a.x, b.x, b.z);
    }
  }

  function pathH(x1, x2, z) {
    var from = Math.min(x1, x2);
    var to = Math.max(x1, x2);
    for (var x = from; x <= to; x++) {
      if (worldData[x][z].terrain === 'grass' || worldData[x][z].terrain === 'dirt_road') {
        setCell(x, z, 'dirt_road');
      }
    }
  }

  function pathV(z1, z2, x) {
    var from = Math.min(z1, z2);
    var to = Math.max(z1, z2);
    for (var z = from; z <= to; z++) {
      if (worldData[x][z].terrain === 'grass' || worldData[x][z].terrain === 'dirt_road') {
        setCell(x, z, 'dirt_road');
      }
    }
  }

  function clearWorld() {
    _bulkOperation = true;
    for (var x = 0; x < WORLD_SIZE; x++) {
      for (var z = 0; z < WORLD_SIZE; z++) {
        setCell(x, z, 'grass');
      }
    }
    _bulkOperation = false;
    saveWorld();
    updateMinimap();
  }

  // ===== 存档切换 =====
  function switchSlot(slot) {
    currentSlot = slot;
    worldData = allWorldData[currentSlot];
    rebuildAllCells();
    saveWorld();
    slotSelect.value = slot;
  }

  // ===== 渲染循环 =====
  function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
  }

  // ===== 事件绑定 =====
  function bindEvents() {
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', function() {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });
    window.addEventListener('contextmenu', function(e) { e.preventDefault(); });

    btnReset.addEventListener('click', function(e) {
      e.stopPropagation();
      generateVillage();
    });
    btnClear.addEventListener('click', function(e) {
      e.stopPropagation();
      clearWorld();
    });
    slotSelect.addEventListener('change', function(e) {
      switchSlot(parseInt(slotSelect.value, 10));
    });
    slotSelect.addEventListener('click', function(e) {
      e.stopPropagation();
    });
  }

  // ===== 教程 =====
  function showTutorial() {
    var shown = localStorage.getItem('miniworld_tutorial_shown');
    if (!shown) {
      tutorial.style.display = 'flex';
      setTimeout(function() {
        tutorial.classList.add('fade-out');
        setTimeout(function() {
          tutorial.style.display = 'none';
        }, 1000);
      }, 4000);
      localStorage.setItem('miniworld_tutorial_shown', '1');
    } else {
      tutorial.style.display = 'none';
    }
  }

  // ===== 启动 =====
  function init() {
    loadAllWorlds();
    initCellMeshesArray();
    rebuildAllCells();
    buildToolbar();
    bindEvents();
    updateMinimap();
    showTutorial();
    slotSelect.value = currentSlot;
    updateCamera();
    animate();
  }

  init();
})();
