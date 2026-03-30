import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { setupImport, setupExport, loadTestGlb } from './fileManager.js';
import { SpatialGrid } from './SpatialGrid.js';

const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9999);
const modelClipY = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9999);
const modelClipX = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 9999);
const modelClipZ = new THREE.Plane(new THREE.Vector3(0, 0, -1), 9999);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setClearColor(0xf8f9fa);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf8f9fa);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);
camera.position.set(10, 10, 10);
camera.lookAt(0, 0, 0);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.1;

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
new RGBELoader().load('./assets/env.hdr', (hdrTexture) => {
  hdrTexture.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmremGenerator.fromEquirectangular(hdrTexture).texture;
  hdrTexture.dispose(); pmremGenerator.dispose();
}, undefined, () => {
  const envScene = new THREE.Scene();
  envScene.add(new THREE.HemisphereLight(0xffffff, 0xd0c8c0, 0.8));
  const envDL = new THREE.DirectionalLight(0xfff0e6, 0.5);
  envDL.position.set(5, 10, 7); envScene.add(envDL);
  scene.environment = pmremGenerator.fromScene(envScene, 0.04).texture;
  pmremGenerator.dispose();
});

scene.add(new THREE.AmbientLight(0xffffff, 0.2));
const keyLight = new THREE.DirectionalLight(0xfff8f0, 0.4);
keyLight.position.set(8, 15, 10);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 0.5; keyLight.shadow.camera.far = 50;
keyLight.shadow.camera.left = -15; keyLight.shadow.camera.right = 15;
keyLight.shadow.camera.top = 15; keyLight.shadow.camera.bottom = -15;
scene.add(keyLight);
scene.add(new THREE.DirectionalLight(0xe0e8ff, 0.1).translateX(-6).translateY(8).translateZ(-8));
scene.add(new THREE.HemisphereLight(0xddeeff, 0xf5efe6, 0.1));
scene.add(new THREE.GridHelper(20, 20, 0xd0d5da, 0xe8ecf0));

function fixModelMaterials(model) {
  model.traverse(c => {
    if (!c.isMesh) return;
    if (c.material && c.material.isMeshStandardMaterial) {
      c.material.envMapIntensity = 0.25;
      c.material.metalness = Math.min(c.material.metalness, 0.1);
      c.material.roughness = Math.max(c.material.roughness, 0.6);
    }
  });
}

document.getElementById('panel-toggle').addEventListener('click', () => {
  document.getElementById('panel').classList.toggle('collapsed');
});

let loadedModel = null;
setupImport(scene, m => { loadedModel = m; fixModelMaterials(m); });
setupExport(scene);

document.getElementById('btn-load-glb').addEventListener('click', () => {
  loadTestGlb(scene)
    .then(({ model, size }) => {
      loadedModel = model;
      fixModelMaterials(model);
      console.log(`[UI] GLB ${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)}`);
    })
    .catch(() => alert('GLB 로드 실패'));
});

document.getElementById('btn-erase-wall').addEventListener('click', () => {
  if (simInterval) { alert('시뮬레이션 중에는 벽을 지울 수 없습니다.\nStop 후 사용하세요.'); return; }
  setMode('erasewall');
});

document.getElementById('btn-remove-voxel').addEventListener('click', () => {
  stopSim();
  if (spatialGrid) { spatialGrid.removeFromScene(); spatialGrid = null; }
  document.getElementById('voxel-size').value = '0.3';
});

document.getElementById('btn-remove-model').addEventListener('click', () => {
  stopSim();
  if (spatialGrid) { spatialGrid.removeFromScene(); spatialGrid = null; }
  if (loadedModel) { scene.remove(loadedModel); loadedModel = null; }
  setViewMode('normal'); origMats.clear();
});

let viewMode = 'normal';
const origMats = new Map();

function setViewMode(mode) {
  if (!loadedModel) return;
  if (viewMode !== 'normal') {
    loadedModel.traverse(c => {
      if (!c.isMesh) return;
      if (c.userData.isOutline) { c.visible = true; return; }
      const orig = origMats.get(c);
      if (orig) c.material = orig;
    });
  }
  viewMode = (viewMode === mode) ? 'normal' : mode;
  document.getElementById('btn-wireframe').classList.toggle('active', viewMode === 'wire');
  document.getElementById('btn-xray').classList.toggle('active', viewMode === 'xray');
  if (viewMode === 'normal') return;
  loadedModel.traverse(c => {
    if (!c.isMesh) return;
    if (c.userData.isOutline) { c.visible = false; return; }
    if (!origMats.has(c)) origMats.set(c, c.material);
    if (viewMode === 'wire') {
      c.material = new THREE.MeshBasicMaterial({color:0x44aaff,wireframe:true,transparent:true,opacity:0.3,depthWrite:false});
    } else if (viewMode === 'xray') {
      const col = origMats.get(c).uniforms?.uColor?.value?.clone() || origMats.get(c).color?.clone() || new THREE.Color(0xcccccc);
      c.material = new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.15,depthWrite:false,side:THREE.DoubleSide});
    }
  });
}

document.getElementById('btn-wireframe').addEventListener('click', () => setViewMode('wire'));
document.getElementById('btn-xray').addEventListener('click', () => setViewMode('xray'));

let spatialGrid = null;
let simInterval = null;

document.getElementById('btn-build-voxel').addEventListener('click', () => {
  if (!loadedModel) { alert('먼저 모델을 로드하세요.'); return; }
  stopSim();
  if (spatialGrid) spatialGrid.removeFromScene();
  const cellSize = Math.max(0.1, parseFloat(document.getElementById('voxel-size').value) || 0.3);
  document.getElementById('voxel-size').value = cellSize;
  loadedModel.updateMatrixWorld(true);
  const bs = new THREE.Box3().setFromObject(loadedModel).getSize(new THREE.Vector3());
  const gx = Math.max(1, Math.ceil(bs.x/cellSize)+20);
  const gy = Math.max(1, Math.ceil(bs.y/cellSize)+10);
  const gz = Math.max(1, Math.ceil(bs.z/cellSize)+20);
  spatialGrid = new SpatialGrid({gridX:gx,gridY:gy,gridZ:gz,cellSize});
  spatialGrid.markOccupancy(loadedModel);
  spatialGrid.renderToScene(scene);
  console.table([spatialGrid.stats()]);
});

let placementMode = 'fire';
function setMode(mode) {
  placementMode = mode;
  // 패널 버튼 동기화
  document.getElementById('btn-mode-fire').className = 'btn' + (mode==='fire' ? ' fire-active' : '');
  document.getElementById('btn-mode-water').className = 'btn' + (mode==='water' ? ' water-active' : '');
  document.getElementById('btn-mode-drain').className = 'btn' + (mode==='drain' ? ' active' : '');
  document.getElementById('btn-mode-vent').className = 'btn' + (mode==='vent' ? ' vent-active' : '');
  document.getElementById('btn-mode-erase').className = 'btn' + (mode==='erase' ? ' danger' : '');
  document.getElementById('btn-mode-dust').className = 'btn' + (mode==='dust' ? ' dust-active' : '');
  document.getElementById('btn-erase-wall').className = 'btn danger' + (mode==='erasewall' ? ' active' : '');
  // 플로팅 탭 버튼 동기화
  document.getElementById('st-mode-fire').className = 'btn btn-sm' + (mode==='fire' ? ' fire-active' : '');
  document.getElementById('st-mode-water').className = 'btn btn-sm' + (mode==='water' ? ' water-active' : '');
  document.getElementById('st-mode-drain').className = 'btn btn-sm' + (mode==='drain' ? ' active' : '');
  document.getElementById('st-mode-vent').className = 'btn btn-sm' + (mode==='vent' ? ' vent-active' : '');
  document.getElementById('st-mode-erase').className = 'btn btn-sm' + (mode==='erase' ? ' danger' : '');
  document.getElementById('st-mode-dust').className = 'btn btn-sm' + (mode==='dust' ? ' dust-active' : '');
  renderer.domElement.style.cursor = (mode==='erase') ? 'crosshair' : '';
}
// 패널 버튼
document.getElementById('btn-mode-fire').addEventListener('click', () => setMode('fire'));
document.getElementById('btn-mode-drain').addEventListener('click', () => setMode('drain'));
document.getElementById('btn-mode-vent').addEventListener('click', () => setMode('vent'));
document.getElementById('btn-mode-water').addEventListener('click', () => setMode('water'));
document.getElementById('btn-mode-erase').addEventListener('click', () => setMode('erase'));
document.getElementById('btn-mode-dust').addEventListener('click', () => setMode('dust'));
// 플로팅 탭 버튼
document.getElementById('st-mode-fire').addEventListener('click', () => setMode('fire'));
document.getElementById('st-mode-water').addEventListener('click', () => setMode('water'));
document.getElementById('st-mode-dust').addEventListener('click', () => setMode('dust'));
document.getElementById('st-mode-drain').addEventListener('click', () => setMode('drain'));
document.getElementById('st-mode-vent').addEventListener('click', () => setMode('vent'));
document.getElementById('st-mode-erase').addEventListener('click', () => setMode('erase'));

// ── 그리드 스냅 헬퍼: 월드 좌표를 그리드 셀 중심으로 스냅 ──
function snapToGrid(wp) {
  if (!spatialGrid) return wp;
  const cs = spatialGrid.cellSize;
  const o = spatialGrid.origin;
  return new THREE.Vector3(
    o.x + (Math.floor((wp.x - o.x) / cs) + 0.5) * cs,
    o.y + (Math.floor((wp.y - o.y) / cs) + 0.5) * cs,
    o.z + (Math.floor((wp.z - o.z) / cs) + 0.5) * cs
  );
}

// ── Erase 모드 하이라이트 ──
let _highlightedMesh = null;
let _highlightOrigColor = null;
const _eraseHighlightColor = new THREE.Color(0xff2222);

function clearEraseHighlight() {
  if (_highlightedMesh && _highlightOrigColor) {
    if (_highlightedMesh.material.color) _highlightedMesh.material.color.copy(_highlightOrigColor);
    _highlightedMesh = null; _highlightOrigColor = null;
  }
}

function updateEraseHighlight(ex, ey) {
  if (!spatialGrid || placementMode !== 'erase') { clearEraseHighlight(); return; }
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(((ex-rect.left)/rect.width)*2-1,-((ey-rect.top)/rect.height)*2+1);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(mouse, camera);
  clearEraseHighlight();
  const targets = [spatialGrid.getWallMesh(), spatialGrid._waterMesh, spatialGrid._fireMesh,
                   spatialGrid._drainFloorMesh, spatialGrid._drainWallMesh].filter(Boolean);
  for (const mesh of targets) {
    const hits = rc.intersectObject(mesh);
    if (hits.length > 0) {
      _highlightedMesh = mesh;
      _highlightOrigColor = mesh.material.color.clone();
      mesh.material.color.copy(_eraseHighlightColor);
      return;
    }
  }
}

function placeAtScreen(ex, ey) {
  if (!spatialGrid) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(((ex-rect.left)/rect.width)*2-1,-((ey-rect.top)/rect.height)*2+1);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(mouse, camera);
  const currentMode = placementMode;
  const cs = spatialGrid.cellSize;

  if (currentMode==='erase') {
    // 배수구/환기구 메쉬도 erase 대상
    const drainTargets = [spatialGrid._drainFloorMesh, spatialGrid._drainWallMesh].filter(Boolean);
    for (const mesh of drainTargets) {
      const hits = rc.intersectObject(mesh);
      if (hits.length > 0) { spatialGrid.eraseDrainAt(hits[0].point); return; }
    }
    for (const mesh of [spatialGrid.getWallMesh(), spatialGrid._waterMesh, spatialGrid._fireMesh].filter(Boolean)) {
      const hits = rc.intersectObject(mesh);
      if (hits.length > 0) { spatialGrid.eraseAt(hits[0].point); return; }
    }
    return;
  }
  if (currentMode==='erasewall') {
    const wm = spatialGrid.getWallMesh();
    if (wm) { const hits = rc.intersectObject(wm); if (hits.length > 0) { spatialGrid.eraseWallAt(hits[0].point); return; } }
    return;
  }

  const wm = spatialGrid.getWallMesh();
  if (wm) {
    const hits = rc.intersectObject(wm);
    if (hits.length > 0) {
      // 법선 방향으로 미세 보정 (0.01) + 셀 크기 절반 오프셋
      const normal = hits[0].face.normal.clone();
      const pos = hits[0].point.clone()
        .add(normal.clone().multiplyScalar(0.01))  // 표면 미세 보정
        .add(normal.clone().multiplyScalar(cs * 0.5)); // 셀 중심으로
      const snapped = snapToGrid(pos);

      if (currentMode==='fire') spatialGrid.ignite(snapped);
      else if (currentMode==='drain') spatialGrid.placeDrain(snapped);
      else if (currentMode==='vent') spatialGrid.placeVent(snapped);
      else if (currentMode==='dust') spatialGrid.placeDust(snapped);
      else spatialGrid.placeWater(snapped);
      return;
    }
  }
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0), 0);
  const pt = new THREE.Vector3();
  if (rc.ray.intersectPlane(plane, pt)) {
    pt.y += cs * 0.5;
    const snapped = snapToGrid(pt);
    if (currentMode==='fire') spatialGrid.ignite(snapped);
    else if (currentMode==='drain') spatialGrid.placeDrain(snapped);
    else if (currentMode==='vent') spatialGrid.placeVent(snapped);
    else if (currentMode==='dust') spatialGrid.placeDust(snapped);
    else spatialGrid.placeWater(snapped);
  }
}

let _pd = null, _painting = false;
renderer.domElement.addEventListener('pointerdown', e => {
  if (!spatialGrid) return;
  _pd = {x:e.clientX,y:e.clientY};
  if (e.shiftKey) { _painting = true; controls.enabled = false; placeAtScreen(e.clientX, e.clientY); }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (_painting) placeAtScreen(e.clientX, e.clientY);
  updateEraseHighlight(e.clientX, e.clientY);
});
renderer.domElement.addEventListener('pointerup', e => {
  if (_painting) { _painting = false; controls.enabled = true; _pd = null; return; }
  if (!spatialGrid || !_pd) return;
  const dx=e.clientX-_pd.x, dy=e.clientY-_pd.y; _pd=null;
  if (Math.sqrt(dx*dx+dy*dy) > 5) return;
  placeAtScreen(e.clientX, e.clientY);
});

function startSim() {
  if (!spatialGrid) { alert('Build Voxel 먼저 실행'); return; }
  if (simInterval) return;
  if (placementMode==='erasewall') setMode('fire');
  spatialGrid.startSim();
  const speed = Math.max(50, parseInt(document.getElementById('sim-speed').value)||150);
  simInterval = setInterval(() => {
    spatialGrid.stepSimulation();
  }, speed);
  document.getElementById('btn-start-sim').classList.add('active');
  document.getElementById('st-start-sim').classList.add('active');
}
function stopSim() {
  if (simInterval) { clearInterval(simInterval); simInterval=null; }
  if (spatialGrid) spatialGrid.stopSim();
  document.getElementById('btn-start-sim').classList.remove('active');
  document.getElementById('st-start-sim').classList.remove('active');
}
function resetSim() {
  stopSim(); if(spatialGrid) spatialGrid.resetSimulation();
  setMode('fire');
  // 패널+플로팅 슬라이더 동기 초기화
  const pairs=[
    ['fire-speed','fire-speed-val','st-fire-speed','st-fire-val',3],
    ['water-speed','water-speed-val','st-water-speed','st-water-val',1],
    ['drain-speed','drain-speed-val','st-drain-speed','st-drain-val',3],
    ['vent-speed','vent-speed-val','st-vent-speed','st-vent-val',3],
  ];
  for(const[pId,pLbl,sId,sLbl,dv]of pairs){
    document.getElementById(pId).value=dv;document.getElementById(pLbl).textContent=speedLabel(dv);
    document.getElementById(sId).value=dv;document.getElementById(sLbl).textContent=speedLabel(dv);
  }
  if(spatialGrid){spatialGrid._fireSpeed=3;spatialGrid._waterSpeed=1;spatialGrid._drainSpeed=3;spatialGrid._ventSpeed=3;spatialGrid._waterPaused=false;}
}
// 패널 sim 버튼
document.getElementById('btn-start-sim').addEventListener('click', startSim);
document.getElementById('btn-stop-sim').addEventListener('click', stopSim);
document.getElementById('btn-reset-sim').addEventListener('click', resetSim);
// 플로팅 sim 버튼
document.getElementById('st-start-sim').addEventListener('click', startSim);
document.getElementById('st-stop-sim').addEventListener('click', stopSim);
document.getElementById('st-reset-sim').addEventListener('click', resetSim);

function speedLabel(v){
  if(v===0)return'OFF';if(v<=2)return'매우느림';if(v<=4)return'느림';
  if(v<=6)return'보통';if(v<=8)return'빠름';return'매우빠름';
}

// 슬라이더 양방향 동기화 헬퍼
function syncSlider(panelId, panelLbl, floatId, floatLbl, applyFn) {
  const handler = (src, lbl, otherSlider, otherLbl) => {
    return e => {
      const v=parseInt(e.target.value);
      document.getElementById(lbl).textContent=speedLabel(v);
      document.getElementById(otherLbl).textContent=speedLabel(v);
      document.getElementById(otherSlider).value=v;
      applyFn(v);
    };
  };
  document.getElementById(panelId).addEventListener('input', handler(panelId, panelLbl, floatId, floatLbl));
  document.getElementById(floatId).addEventListener('input', handler(floatId, floatLbl, panelId, panelLbl));
}
syncSlider('fire-speed','fire-speed-val','st-fire-speed','st-fire-val', v=>{if(spatialGrid)spatialGrid._fireSpeed=v;});
syncSlider('water-speed','water-speed-val','st-water-speed','st-water-val', v=>{if(spatialGrid){spatialGrid._waterSpeed=v;spatialGrid._waterPaused=(v===0);}});
syncSlider('drain-speed','drain-speed-val','st-drain-speed','st-drain-val', v=>{if(spatialGrid)spatialGrid._drainSpeed=v;});
syncSlider('vent-speed','vent-speed-val','st-vent-speed','st-vent-val', v=>{if(spatialGrid)spatialGrid._ventSpeed=v;});

const mkToggle = (id, fn) => {
  let v = true;
  document.getElementById(id).addEventListener('click', () => {
    v = !v; if(spatialGrid) fn(v);
    document.getElementById(id).classList.toggle('active', v);
  });
};
mkToggle('btn-toggle-wall',  v => spatialGrid.toggleWall(v));
mkToggle('btn-toggle-fire',  v => spatialGrid.toggleFire(v));
mkToggle('btn-toggle-smoke', v => spatialGrid.toggleSmoke(v));
mkToggle('btn-toggle-water', v => spatialGrid.toggleWater(v));
mkToggle('btn-toggle-dust',  v => spatialGrid.toggleDust(v));
mkToggle('btn-toggle-box',   v => spatialGrid.toggleBoundary(v));

document.getElementById('btn-export-json').addEventListener('click', () => {
  if (!spatialGrid) { alert('Build Voxel 먼저 실행'); return; }
  const blob = new Blob([JSON.stringify(spatialGrid.stats(),null,2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'voxel-stats.json'; a.click();
});

document.getElementById('y-clip').addEventListener('input', e => {
  const ratio = parseInt(e.target.value) / 100;
  document.getElementById('clip-val').textContent = ratio >= 1 ? 'OFF' : Math.round(ratio*100)+'%';
  if (spatialGrid) {
    if (ratio >= 1) { spatialGrid._clipY = spatialGrid.gridY; spatialGrid._updateSimRender(); spatialGrid._rebuildWallMesh(); }
    else spatialGrid.setClipY(ratio);
  }
});

const _origMats = new Map();
function applyModelClips() {
  if (!loadedModel) return;
  const planes = [];
  if (modelClipY.constant < 9000) planes.push(modelClipY);
  if (modelClipX.constant < 9000) planes.push(modelClipX);
  if (modelClipZ.constant < 9000) planes.push(modelClipZ);
  const clipping = planes.length > 0;
  renderer.localClippingEnabled = clipping;
  loadedModel.traverse(c => {
    if (!c.isMesh || !c.material) return;
    if (c.userData.isOutline) { if (clipping) c.visible = false; return; }
    if (clipping) {
      if (!_origMats.has(c)) {
        _origMats.set(c, c.material);
        const col = c.material.uniforms?.uColor?.value?.clone() || c.material.color?.clone() || new THREE.Color(0xcccccc);
        c.material = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.25 });
      }
      c.material.clippingPlanes = planes;
      c.material.clipShadows = true;
      c.material.needsUpdate = true;
    } else {
      if (_origMats.has(c)) { c.material = _origMats.get(c); _origMats.delete(c); }
      if (c.userData.isOutline) c.visible = true;
    }
  });
  if (!clipping) loadedModel.traverse(c => { if (c.userData.isOutline) c.visible = true; });
}

function getModelBounds() {
  if (!loadedModel) return null;
  loadedModel.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(loadedModel);
}

document.getElementById('mclip-y').addEventListener('input', e => {
  const ratio = parseInt(e.target.value) / 100;
  document.getElementById('mclip-y-val').textContent = ratio >= 1 ? 'OFF' : Math.round(ratio*100)+'%';
  const box = getModelBounds();
  if (box) modelClipY.constant = ratio >= 1 ? 9999 : box.min.y + (box.max.y - box.min.y) * ratio;
  applyModelClips();
});

document.getElementById('mclip-x').addEventListener('input', e => {
  const ratio = parseInt(e.target.value) / 100;
  document.getElementById('mclip-x-val').textContent = ratio >= 1 ? 'OFF' : Math.round(ratio*100)+'%';
  const box = getModelBounds();
  if (box) modelClipX.constant = ratio >= 1 ? 9999 : box.min.x + (box.max.x - box.min.x) * ratio;
  applyModelClips();
});

document.getElementById('mclip-z').addEventListener('input', e => {
  const ratio = parseInt(e.target.value) / 100;
  document.getElementById('mclip-z-val').textContent = ratio >= 1 ? 'OFF' : Math.round(ratio*100)+'%';
  const box = getModelBounds();
  if (box) modelClipZ.constant = ratio >= 1 ? 9999 : box.min.z + (box.max.z - box.min.z) * ratio;
  applyModelClips();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  controls.update();
  if (spatialGrid) spatialGrid.tick(clock.getElapsedTime());
  renderer.render(scene, camera);
}
animate();
