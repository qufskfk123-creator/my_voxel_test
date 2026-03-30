import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createCelMaterial, createOutlineMaterial } from './shaders.js';


const loader = new GLTFLoader();
const exporter = new GLTFExporter();

// 디버깅: 현재 서버 기준 경로 출력
console.log('[fileManager] 현재 페이지 URL:', window.location.href);
console.log('[fileManager] GLB 로드 경로는 이 URL 기준 상대 경로로 결정됩니다.');

// 불러온 모델 목록 (export 시 사용)
const importedModels = [];

function applyCelShading(object) {
  // ★ 무한 루프 방지: traverse 도중 child.add()하면 새 자식도 순회되어
  //   재귀 폭발이 발생한다. 먼저 대상 메시를 배열로 수집한 뒤 처리한다.
  const meshes = [];
  object.traverse((child) => {
    // 이미 ShaderMaterial이 적용된 객체(아웃라인 포함)는 건너뛰기
    if (!child.isMesh) return;
    if (child.material && child.material.isShaderMaterial) return;
    if (child.userData.isOutline) return;
    meshes.push(child);
  });

  // 수집된 메시만 순회하며 재질 교체 + 아웃라인 추가
  for (const mesh of meshes) {
    // 기존 색상 추출 (map 텍스처가 있으면 흰색 기본, 없으면 material.color 사용)
    const origColor = mesh.material.color
      ? mesh.material.color.getHex()
      : 0xcccccc;

    mesh.material = createCelMaterial({ color: origColor });

    const outline = new THREE.Mesh(
      mesh.geometry,
      createOutlineMaterial({ thickness: 0.03 })
    );
    outline.userData.isOutline = true;
    mesh.add(outline);
  }
}

/**
 * assets/test.glb 를 씬 중앙(0,0,0)에 로드
 * Cel Shading 자동 적용, Bounding Box 반환 (Promise)
 *
 * 경로 정규화: './assets/test.glb' (현재 HTML 파일 기준 상대 경로)
 * 404 에러 시 콘솔에 구체적인 에러 객체가 출력됩니다.
 */
export function loadTestGlb(scene) {
  const glbPath = './assets/test.glb';
  console.log(`[loadTestGlb] GLB 로드 시도: "${glbPath}"`);
  console.log(`[loadTestGlb] 전체 URL: ${new URL(glbPath, window.location.href).href}`);

  return new Promise((resolve, reject) => {
    loader.load(
      glbPath,
      // onLoad: 로드 성공 콜백
      (gltf) => {
        console.log('[loadTestGlb] GLB 로드 성공!');
        const model = gltf.scene;

        // 바운딩 박스 계산
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());

        console.log(`[loadTestGlb] 모델 크기: ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}`);

        // 모델 중앙을 원점으로, 바닥을 y=0에 맞춤
        model.position.sub(center);
        model.position.y += size.y / 2;

        // Cel Shading 적용 (카툰 셰이더 + 아웃라인)
        applyCelShading(model);

        model.userData.isImported = true;
        scene.add(model);
        importedModels.push(model);

        resolve({ model, box, size });
      },
      // onProgress: 로딩 진행 상황
      (progress) => {
        if (progress.total > 0) {
          const pct = ((progress.loaded / progress.total) * 100).toFixed(1);
          console.log(`[loadTestGlb] 로딩 진행: ${pct}%`);
        }
      },
      // onError: 로드 실패 콜백 — 구체적 에러 출력
      (err) => {
        console.error('[loadTestGlb] GLB 로드 실패!');
        console.error('[loadTestGlb] 에러 객체:', err);
        console.error('[loadTestGlb] 시도한 경로:', new URL(glbPath, window.location.href).href);
        console.error('[loadTestGlb] 확인사항:');
        console.error('  1. assets/test.glb 파일이 존재하는지 확인');
        console.error('  2. 로컬 서버가 프로젝트 루트에서 실행 중인지 확인');
        console.error('  3. 파일명 대소문자가 정확한지 확인');
        reject(err);
      }
    );
  });
}

/**
 * GLB 모델을 로드한 뒤 복셀화
 * (loadTestGlb 내부에서 autoVoxelize가 이미 실행되므로 결과만 반환)
 */
export function voxelizeModel(scene) {
  return loadTestGlb(scene).then(({ model, size }) => {
    const sx = Math.max(1, Math.round(size.x));
    const sy = Math.max(1, Math.round(size.y));
    const sz = Math.max(1, Math.round(size.z));
    console.log(`[voxelizeModel] 복셀화 완료: ${sx}x${sy}x${sz} 영역`);
    return { sx, sy, sz };
  });
}

/**
 * 파일 선택 다이얼로그를 통한 Import
 */
export function setupImport(scene, onModelLoaded) {
  const input = document.getElementById('glb-input');
  const importBtn = document.getElementById('btn-import');

  importBtn.addEventListener('click', () => input.click());

  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    console.log(`[Import] 파일 선택됨: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);

    const url = URL.createObjectURL(file);
    loader.load(
      url,
      // onLoad 성공
      (gltf) => {
        const model = gltf.scene;

        // 바운딩 박스 계산 후 원점 정렬
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());

        model.position.sub(center);
        model.position.y += size.y / 2;

        // Cel Shading 적용
        applyCelShading(model);

        model.userData.isImported = true;
        scene.add(model);
        importedModels.push(model);

        URL.revokeObjectURL(url);
        console.log(`[Import] 모델 로드 완료: ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}`);

        // 외부 콜백으로 모델 참조 전달
        if (onModelLoaded) onModelLoaded(model);
      },
      undefined,
      // onError — 구체적 에러 출력
      (err) => {
        console.error('[Import] GLB 파일 로드 실패:', err);
        URL.revokeObjectURL(url);
      }
    );

    input.value = '';
  });
}

/**
 * 씬의 복셀 + 불러온 모델을 .glb로 내보내기
 */
export function setupExport(scene) {
  const exportBtn = document.getElementById('btn-export');

  exportBtn.addEventListener('click', () => {
    const exportScene = new THREE.Scene();

    scene.traverse((child) => {
      if (child.isInstancedMesh && child.material.uniforms?.uColor) {
        const color = child.material.uniforms.uColor.value;
        const mat = new THREE.MeshStandardMaterial({ color });
        const tempMatrix = new THREE.Matrix4();

        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, tempMatrix);
          const mesh = new THREE.Mesh(child.geometry.clone(), mat);
          mesh.applyMatrix4(tempMatrix);
          exportScene.add(mesh);
        }
      }
    });

    for (const model of importedModels) {
      const clone = model.clone(true);
      clone.traverse((child) => {
        if (!child.isMesh) return;
        if (child.userData.isOutline) {
          child.removeFromParent();
          return;
        }
        if (child.material.uniforms?.uColor) {
          const color = child.material.uniforms.uColor.value;
          child.material = new THREE.MeshStandardMaterial({ color });
        }
      });
      exportScene.add(clone);
    }

    exporter.parse(
      exportScene,
      (buffer) => {
        const blob = new Blob([buffer], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'voxel-scene.glb';
        a.click();
        URL.revokeObjectURL(url);
      },
      (error) => console.error('Export failed:', error),
      { binary: true }
    );
  });
}
