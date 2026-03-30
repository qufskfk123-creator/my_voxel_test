import * as THREE from 'three';
import { createCelMaterial, createOutlineMaterial } from './shaders.js';

// ── 설정 ──────────────────────────────────────────────
const MAX_VOXELS = 200000;
// 복셀 한 변의 월드 크기 (작을수록 정밀, 기본 0.1)
let voxelSize = 0.1;

// 단위 큐브(1×1×1) 지오메트리 — 인스턴스 행렬의 scale로 실제 크기 적용
const geometry = new THREE.BoxGeometry(1, 1, 1);
const celMaterial = createCelMaterial({ color: 0x00cc88, instanced: true });
// outline thickness는 로컬(단위큐브) 기준 → instanceMatrix scale이 곱해져 월드 크기가 됨
// 0.3 * 0.1(voxelSize) = 0.03 월드 단위
const outlineMaterial = createOutlineMaterial({ thickness: 0.3, instanced: true });

// key: "x,y,z" → instanceId
const voxelMap = new Map();

const instancedMesh = new THREE.InstancedMesh(geometry, celMaterial, MAX_VOXELS);
instancedMesh.count = 0;

const outlineMesh = new THREE.InstancedMesh(geometry, outlineMaterial, MAX_VOXELS);
outlineMesh.count = 0;
outlineMesh.raycast = () => {}; // 아웃라인은 Raycast 무시

// 바닥 평면 (클릭 배치 전용, 비가시)
const groundGeo = new THREE.PlaneGeometry(100, 100);
groundGeo.rotateX(-Math.PI / 2);
const groundPlane = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ visible: false }));
groundPlane.name = 'ground';

// 재사용 임시 객체
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scaleVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

// ── 유틸 ──────────────────────────────────────────────

// 부동소수점 키 충돌 방지용 반올림
function round(v) {
  return Math.round(v * 10000) / 10000;
}

function posToKey(x, y, z) {
  return `${round(x)},${round(y)},${round(z)}`;
}

// 좌표를 voxelSize 그리드 중앙에 스냅
function snapToGrid(val) {
  return Math.floor(val / voxelSize) * voxelSize + voxelSize / 2;
}

// ── 복셀 추가 / 제거 ─────────────────────────────────

function addVoxel(x, y, z) {
  const key = posToKey(x, y, z);
  if (voxelMap.has(key)) return false;
  if (instancedMesh.count >= MAX_VOXELS) return false;

  const idx = instancedMesh.count;
  // 위치 + voxelSize 스케일을 행렬에 합성
  _pos.set(x, y, z);
  _scaleVec.set(voxelSize, voxelSize, voxelSize);
  _mat4.compose(_pos, _quat, _scaleVec);

  instancedMesh.setMatrixAt(idx, _mat4);
  outlineMesh.setMatrixAt(idx, _mat4);

  voxelMap.set(key, idx);
  instancedMesh.count++;
  outlineMesh.count++;

  instancedMesh.instanceMatrix.needsUpdate = true;
  outlineMesh.instanceMatrix.needsUpdate = true;
  return true;
}

function removeVoxel(instanceId) {
  let targetKey = null;
  for (const [key, id] of voxelMap) {
    if (id === instanceId) { targetKey = key; break; }
  }
  if (!targetKey) return false;

  const lastIdx = instancedMesh.count - 1;

  if (instanceId !== lastIdx) {
    // swap-with-last: 마지막 인스턴스를 삭제 위치로 이동
    const lastMatrix = new THREE.Matrix4();
    instancedMesh.getMatrixAt(lastIdx, lastMatrix);
    instancedMesh.setMatrixAt(instanceId, lastMatrix);
    outlineMesh.setMatrixAt(instanceId, lastMatrix);

    for (const [key, id] of voxelMap) {
      if (id === lastIdx) { voxelMap.set(key, instanceId); break; }
    }
  }

  voxelMap.delete(targetKey);
  instancedMesh.count--;
  outlineMesh.count--;
  instancedMesh.instanceMatrix.needsUpdate = true;
  outlineMesh.instanceMatrix.needsUpdate = true;
  return true;
}

// ── 클릭으로 복셀 배치 / 삭제 ────────────────────────

function handleClick(event, camera, domElement) {
  const rect = domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(mouse, camera);

  const targets = [instancedMesh, groundPlane];
  const intersects = raycaster.intersectObjects(targets);
  if (intersects.length === 0) return;

  const hit = intersects[0];

  if (event.shiftKey) {
    // Shift+클릭: 복셀 삭제
    if (hit.object === instancedMesh) {
      removeVoxel(hit.instanceId);
    }
  } else {
    // 일반 클릭: 복셀 추가
    if (hit.object === groundPlane) {
      const x = snapToGrid(hit.point.x);
      const z = snapToGrid(hit.point.z);
      addVoxel(x, voxelSize / 2, z);
    } else if (hit.object === instancedMesh) {
      const normal = hit.face.normal.clone();
      const mat = new THREE.Matrix4();
      instancedMesh.getMatrixAt(hit.instanceId, mat);
      const pos = new THREE.Vector3().setFromMatrixPosition(mat);

      // 인접 복셀 위치 = 현재 위치 + 법선 × voxelSize
      const x = snapToGrid(pos.x + normal.x * voxelSize);
      const y = snapToGrid(pos.y + normal.y * voxelSize);
      const z = snapToGrid(pos.z + normal.z * voxelSize);
      addVoxel(x, y, z);
    }
  }
}

// ── 볼륨 채우기 (수동) ───────────────────────────────

export function generateVoxelVolume(sizeX, sizeY, sizeZ, origin = new THREE.Vector3(0, 0, 0)) {
  const ox = origin.x - (sizeX * voxelSize) / 2 + voxelSize / 2;
  const oy = origin.y + voxelSize / 2;
  const oz = origin.z - (sizeZ * voxelSize) / 2 + voxelSize / 2;

  for (let x = 0; x < sizeX; x++) {
    for (let y = 0; y < sizeY; y++) {
      for (let z = 0; z < sizeZ; z++) {
        addVoxel(
          round(ox + x * voxelSize),
          round(oy + y * voxelSize),
          round(oz + z * voxelSize)
        );
      }
    }
  }
}

// ── 전체 삭제 ─────────────────────────────────────────

export function clearAllVoxels() {
  voxelMap.clear();
  instancedMesh.count = 0;
  instancedMesh.instanceMatrix.needsUpdate = true;
  outlineMesh.count = 0;
  outlineMesh.instanceMatrix.needsUpdate = true;
  console.log('[Voxels] 모든 복셀이 제거되었습니다.');
}

// ── 디버그 시각화 관리 ────────────────────────────────

let debugBoxHelper = null;
const debugLines = [];        // 레이어 디버그 라인들
let _sceneRef = null;         // initVoxels에서 설정

// 안전 한계: 총 레이 발사 횟수가 이 값을 넘으면 중단
const SAFETY_RAY_LIMIT = 1_000_000;

export function showDebugBox(model) {
  removeDebugBox();
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  debugBoxHelper = new THREE.Box3Helper(box, 0xffff00);
  debugBoxHelper.userData.isDebug = true;
  if (_sceneRef) _sceneRef.add(debugBoxHelper);
  const size = box.getSize(new THREE.Vector3());
  console.log(`[Debug] BoundingBox 표시: ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}`);
  return box;
}

export function removeDebugBox() {
  if (debugBoxHelper && _sceneRef) {
    _sceneRef.remove(debugBoxHelper);
    debugBoxHelper.geometry?.dispose();
    debugBoxHelper = null;
  }
}

// 축별 레이어 스캔 영역을 Line으로 시각화
function addLayerLine(axisLabel, layerValue, min, max, color) {
  if (!_sceneRef) return;
  const points = [];
  // 해당 축의 고정 좌표에 사각형 프레임 그리기
  if (axisLabel === 'x') {
    points.push(new THREE.Vector3(layerValue, min.y, min.z));
    points.push(new THREE.Vector3(layerValue, max.y, min.z));
    points.push(new THREE.Vector3(layerValue, max.y, max.z));
    points.push(new THREE.Vector3(layerValue, min.y, max.z));
    points.push(new THREE.Vector3(layerValue, min.y, min.z));
  } else if (axisLabel === 'y') {
    points.push(new THREE.Vector3(min.x, layerValue, min.z));
    points.push(new THREE.Vector3(max.x, layerValue, min.z));
    points.push(new THREE.Vector3(max.x, layerValue, max.z));
    points.push(new THREE.Vector3(min.x, layerValue, max.z));
    points.push(new THREE.Vector3(min.x, layerValue, min.z));
  } else {
    points.push(new THREE.Vector3(min.x, min.y, layerValue));
    points.push(new THREE.Vector3(max.x, min.y, layerValue));
    points.push(new THREE.Vector3(max.x, max.y, layerValue));
    points.push(new THREE.Vector3(min.x, max.y, layerValue));
    points.push(new THREE.Vector3(min.x, min.y, layerValue));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.4 });
  const line = new THREE.Line(geo, mat);
  line.userData.isDebug = true;
  _sceneRef.add(line);
  debugLines.push(line);
}

export function clearDebugLines() {
  for (const line of debugLines) {
    if (_sceneRef) _sceneRef.remove(line);
    line.geometry?.dispose();
    line.material?.dispose();
  }
  debugLines.length = 0;
}

// ── 복셀 좌표 JSON 내보내기 ──────────────────────────

export function exportVoxelJSON() {
  if (voxelMap.size === 0) {
    alert('내보낼 복셀 데이터가 없습니다.');
    return;
  }

  const data = {
    voxelSize,
    count: voxelMap.size,
    voxels: [],
  };

  for (const key of voxelMap.keys()) {
    const [x, y, z] = key.split(',').map(Number);
    data.voxels.push({ x, y, z });
  }

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `voxels-${data.count}.json`;
  a.click();
  URL.revokeObjectURL(url);

  console.log(`[Export] ${data.count}개 복셀 좌표를 JSON으로 내보냈습니다.`);
}

// ── 6방향 표면 Raycaster 복셀화 (안정성 강화) ────────
//
// Step-by-Step 로깅:   각 단계별 소요 시간을 console.table로 출력
// Boundary Debugger:   축별 레이어 스캔 평면을 Line으로 시각화
// Error Boundary:      총 레이 수가 SAFETY_RAY_LIMIT(100만)을 넘으면 자동 중단
// Sampling Rate:       voxelSize가 곧 그리드 간격 — 작을수록 정밀
//
// @param {THREE.Object3D} model      - 복셀화할 3D 모델
// @param {number}         resolution - 복셀 크기 (default: 현재 voxelSize)
// @returns {number} 생성된 복셀 수 (-1이면 안전장치에 의해 중단됨)

export function autoVoxelize(model, resolution) {
  console.log('%c[autoVoxelize] ▶ Voxelizing 시작...', 'color:#0f0;font-weight:bold');
  const steps = [];  // console.table용 단계 기록
  const tTotal = performance.now();

  // ── Step 1: 설정 ──
  let t = performance.now();
  if (resolution !== undefined) {
    voxelSize = resolution;
    outlineMaterial.uniforms.uThickness.value = 0.3;
  }
  steps.push({ 단계: '① 설정 초기화', 소요시간: `${(performance.now() - t).toFixed(1)}ms`, 결과: `voxelSize=${voxelSize}` });

  // ── Step 2: 모델 분석 ──
  t = performance.now();
  model.updateMatrixWorld(true);
  clearDebugLines();
  const box = showDebugBox(model);
  const min = box.min;
  const max = box.max;
  const bboxSize = box.getSize(new THREE.Vector3());

  const meshes = [];
  let totalTriangles = 0;
  model.traverse((child) => {
    if (child.isMesh && !child.userData.isOutline && !child.userData.isDebug) {
      meshes.push(child);
      const idx = child.geometry.index;
      totalTriangles += idx ? idx.count / 3 : child.geometry.attributes.position.count / 3;
    }
  });

  if (meshes.length === 0) {
    steps.push({ 단계: '② 모델 분석', 소요시간: '-', 결과: '❌ 메시 없음' });
    console.table(steps);
    return 0;
  }
  steps.push({
    단계: '② 모델 분석',
    소요시간: `${(performance.now() - t).toFixed(1)}ms`,
    결과: `메시 ${meshes.length}개, 삼각형 ${totalTriangles.toLocaleString()}개, 크기 ${bboxSize.x.toFixed(2)}×${bboxSize.y.toFixed(2)}×${bboxSize.z.toFixed(2)}`,
  });

  // ── Step 3: 그리드 계산 + Safety Guard ──
  t = performance.now();
  const half = voxelSize / 2;
  const margin = voxelSize * 2;

  // 각 축별 그리드 셀 수 계산
  const gridX = Math.ceil((max.x - min.x) / voxelSize);
  const gridY = Math.ceil((max.y - min.y) / voxelSize);
  const gridZ = Math.ceil((max.z - min.z) / voxelSize);

  // 6방향 총 레이 수 추정: 2*(gridY*gridZ + gridX*gridZ + gridX*gridY)
  const totalRays = 2 * (gridY * gridZ + gridX * gridZ + gridX * gridY);

  steps.push({
    단계: '③ 그리드 생성',
    소요시간: `${(performance.now() - t).toFixed(1)}ms`,
    결과: `그리드 ${gridX}×${gridY}×${gridZ}, 예상 레이 ${totalRays.toLocaleString()}개`,
  });

  // ★ Error Boundary: 레이 수가 한계를 초과하면 중단
  if (totalRays > SAFETY_RAY_LIMIT) {
    const msg = `안전장치 발동!\n\n예상 레이 수: ${totalRays.toLocaleString()} (한계: ${SAFETY_RAY_LIMIT.toLocaleString()})\n그리드: ${gridX}×${gridY}×${gridZ}\nvoxelSize: ${voxelSize}\n\nvoxelSize를 더 크게 설정하세요.`;
    steps.push({ 단계: '⛔ 안전장치', 소요시간: '-', 결과: `❌ 레이 ${totalRays.toLocaleString()} > 한계 ${SAFETY_RAY_LIMIT.toLocaleString()}` });
    console.table(steps);
    console.error(`[autoVoxelize] ${msg}`);
    alert(msg);
    return -1;
  }

  // ── Step 4: 6방향 Raycast 충돌 검사 ──
  t = performance.now();
  const raycaster = new THREE.Raycaster();
  let count = 0;
  let raysFired = 0;

  const axes = [
    { dir: new THREE.Vector3( 1, 0, 0), u: 'y', v: 'z', w: 'x', sign:  1, label: '+X', color: 0xff4444 },
    { dir: new THREE.Vector3(-1, 0, 0), u: 'y', v: 'z', w: 'x', sign: -1, label: '-X', color: 0xff8888 },
    { dir: new THREE.Vector3( 0, 1, 0), u: 'x', v: 'z', w: 'y', sign:  1, label: '+Y', color: 0x44ff44 },
    { dir: new THREE.Vector3( 0,-1, 0), u: 'x', v: 'z', w: 'y', sign: -1, label: '-Y', color: 0x88ff88 },
    { dir: new THREE.Vector3( 0, 0, 1), u: 'x', v: 'y', w: 'z', sign:  1, label: '+Z', color: 0x4444ff },
    { dir: new THREE.Vector3( 0, 0,-1), u: 'x', v: 'y', w: 'z', sign: -1, label: '-Z', color: 0x8888ff },
  ];

  // 레이어 디버그 라인 샘플링 간격 (너무 많으면 느려지므로 최대 10개)
  const layerSampleInterval = Math.max(1, Math.floor(Math.max(gridX, gridY, gridZ) / 10));

  for (const { dir, u, v, w, sign, label, color } of axes) {
    const axisT = performance.now();
    let axisHits = 0;
    let layerIdx = 0;

    for (let a = min[u] + half; a <= max[u]; a += voxelSize) {
      for (let b = min[v] + half; b <= max[v]; b += voxelSize) {
        const origin = new THREE.Vector3();
        origin[u] = a;
        origin[v] = b;
        origin[w] = sign > 0 ? min[w] - margin : max[w] + margin;

        raycaster.set(origin, dir);
        const hits = raycaster.intersectObjects(meshes, true);
        raysFired++;

        for (const hit of hits) {
          const sx = snapToGrid(hit.point.x);
          const sy = snapToGrid(hit.point.y);
          const sz = snapToGrid(hit.point.z);
          if (addVoxel(sx, sy, sz)) { count++; axisHits++; }
        }
      }

      // Boundary Debugger: 일정 간격마다 레이어 라인 추가
      if (layerIdx % layerSampleInterval === 0) {
        addLayerLine(w, sign > 0 ? min[w] : max[w], min, max, color);
      }
      layerIdx++;
    }

    steps.push({
      단계: `④ 충돌 검사 [${label}]`,
      소요시간: `${(performance.now() - axisT).toFixed(1)}ms`,
      결과: `복셀 ${axisHits}개 생성`,
    });
  }

  const rayElapsed = performance.now() - t;
  steps.push({
    단계: '④ 충돌 검사 합계',
    소요시간: `${rayElapsed.toFixed(1)}ms`,
    결과: `레이 ${raysFired.toLocaleString()}발, 복셀 ${count}개`,
  });

  // ── Step 5: 마무리 ──
  t = performance.now();
  instancedMesh.instanceMatrix.needsUpdate = true;
  outlineMesh.instanceMatrix.needsUpdate = true;
  steps.push({
    단계: '⑤ GPU 업로드',
    소요시간: `${(performance.now() - t).toFixed(1)}ms`,
    결과: `InstancedMesh count=${instancedMesh.count}`,
  });

  // ── 최종 요약 ──
  const totalElapsed = ((performance.now() - tTotal) / 1000).toFixed(2);
  steps.push({
    단계: '✅ 완료',
    소요시간: `${totalElapsed}s`,
    결과: `총 ${count}개 복셀 (맵 ${voxelMap.size}개)`,
  });

  console.log('%c[autoVoxelize] 단계별 리포트:', 'color:#ff0;font-weight:bold');
  console.table(steps);

  return count;
}

// ── 복셀 크기 변경 ────────────────────────────────────

export function setVoxelSize(size) {
  voxelSize = size;
  console.log(`[Voxels] voxelSize → ${voxelSize}`);
}

export function getVoxelSize() {
  return voxelSize;
}

// ── 초기화 / 인터랙션 ────────────────────────────────

export function initVoxels(scene) {
  _sceneRef = scene;
  scene.add(instancedMesh);
  scene.add(outlineMesh);
  scene.add(groundPlane);
}

export function setupVoxelInteraction(camera, domElement) {
  let pointerDownPos = null;

  domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  domElement.addEventListener('pointerup', (e) => {
    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (Math.sqrt(dx * dx + dy * dy) < 5) {
      handleClick(e, camera, domElement);
    }
    pointerDownPos = null;
  });
}
