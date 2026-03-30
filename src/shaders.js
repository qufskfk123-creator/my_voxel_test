import * as THREE from 'three';

// ============================================================
//  공통 노이즈 함수 (GLSL)
// ============================================================

const glslNoise = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i),              hash(i+vec3(1,0,0)), f.x),
          mix(hash(i+vec3(0,1,0)),   hash(i+vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i+vec3(0,0,1)),   hash(i+vec3(1,0,1)), f.x),
          mix(hash(i+vec3(0,1,1)),   hash(i+vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    return noise(p) * 0.5 + noise(p * 2.0) * 0.3 + noise(p * 4.0) * 0.2;
  }
`;

// ============================================================
//  Cel Shading (Toon) Material
// ============================================================

const celVertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPosition;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const celFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uLightDir;
  uniform float uAmbient;
  uniform int uSteps;

  varying vec3 vNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 lightDir = normalize(uLightDir);

    float NdotL = dot(normal, lightDir);
    float intensity = max(NdotL, 0.0);

    float steps = float(uSteps);
    intensity = floor(intensity * steps + 0.5) / steps;
    intensity = uAmbient + (1.0 - uAmbient) * intensity;

    gl_FragColor = vec4(uColor * intensity, 1.0);
  }
`;

const celVertexShaderSingle = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPosition;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export function createCelMaterial({
  color = 0x00cc88,
  lightDir = new THREE.Vector3(10, 20, 10),
  ambient = 0.25,
  steps = 3,
  instanced = false,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uLightDir: { value: lightDir.clone().normalize() },
      uAmbient: { value: ambient },
      uSteps: { value: steps },
    },
    vertexShader: instanced ? celVertexShader : celVertexShaderSingle,
    fragmentShader: celFragmentShader,
  });
}

// ============================================================
//  Outline Material
// ============================================================

const outlineVertexShader = /* glsl */ `
  uniform float uThickness;

  void main() {
    vec3 expanded = position + normal * uThickness;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(expanded, 1.0);
  }
`;

const outlineVertexShaderSingle = /* glsl */ `
  uniform float uThickness;

  void main() {
    vec3 expanded = position + normal * uThickness;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(expanded, 1.0);
  }
`;

const outlineFragmentShader = /* glsl */ `
  uniform vec3 uOutlineColor;

  void main() {
    gl_FragColor = vec4(uOutlineColor, 1.0);
  }
`;

export function createOutlineMaterial({
  thickness = 0.04,
  color = 0x000000,
  instanced = false,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uOutlineColor: { value: new THREE.Color(color) },
    },
    vertexShader: instanced ? outlineVertexShader : outlineVertexShaderSingle,
    fragmentShader: outlineFragmentShader,
    side: THREE.BackSide,
  });
}

// ============================================================
//  Fire Material — 이글거리는 불꽃 (AdditiveBlending + 구형 페이드)
//
//  핵심 기법:
//  1) 정점 변위(noise displacement): 큐브 형태를 무너뜨려 유기적 모양
//  2) 구형 알파 페이드: 중심 밝고 가장자리 투명 → 인접 복셀과 매끄럽게 합쳐짐
//  3) AdditiveBlending: 겹치는 부분이 더 밝아져 발광 효과
// ============================================================

const fireVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;

  ${glslNoise}

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vLocalPos = position;  // -0.5 ~ +0.5

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);

    // 노이즈 기반 정점 변위 — 큐브 형태를 흐트러뜨림
    float disp = noise(worldPos.xyz * 5.0 + vec3(0.0, -uTime * 4.0, 0.0));
    worldPos.xyz += normal * disp * 0.12;
    // 위쪽으로 약간 솟구치는 효과
    worldPos.y += disp * 0.08;

    vWorldPosition = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const fireFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;

  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;

  ${glslNoise}

  void main() {
    vec3 p = vWorldPosition * 4.0 + vec3(0.0, -uTime * 3.5, 0.0);
    float n = fbm(p);

    // 불꽃 색상 그래디언트 — 더 밝고 강렬하게
    vec3 col;
    if (n > 0.6)      col = vec3(1.0, 0.98, 0.6);   // 백열
    else if (n > 0.45) col = vec3(1.0, 0.7, 0.15);   // 밝은 주황
    else if (n > 0.3)  col = vec3(1.0, 0.35, 0.05);   // 주황-적
    else if (n > 0.15) col = vec3(0.8, 0.12, 0.02);   // 어두운 적
    else               col = vec3(0.35, 0.05, 0.01);   // 암적

    // 발광 강도
    float glow = smoothstep(0.1, 0.7, n) * 0.7 + 0.3;
    float pulse = 0.75 + 0.25 * uPulse;

    // ★ 구형 알파 페이드: 중심→가장자리로 투명해짐
    float dist = length(vLocalPos) * 2.0;  // 0 중심, ~0.87 꼭짓점
    float sphereFade = 1.0 - smoothstep(0.2, 1.0, dist);

    // 노이즈로 알파 변조 → 불규칙한 가장자리
    float alphaNoize = smoothstep(0.1, 0.5, n);
    float alpha = sphereFade * alphaNoize * glow * pulse;

    col *= glow * pulse * 1.5; // HDR-like 밝기
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createFireMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime:  { value: 0 },
      uPulse: { value: 1 },
    },
    vertexShader: fireVertexShader,
    fragmentShader: fireFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ============================================================
//  Smoke Material — 뭉게뭉게 피어오르는 볼륨 연기
//
//  핵심 기법:
//  1) 구형 알파 페이드: 복셀 경계 완전 제거 → 뭉게구름 느낌
//  2) 여러 옥타브 노이즈: 불규칙한 밀도감
//  3) 높이에 따른 투명도 감소: 자연스러운 확산
//  4) AdditiveBlending: 겹치는 연기가 부드럽게 합산
// ============================================================

const smokeVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  ${glslNoise}

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vLocalPos = position;

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);

    // 부드러운 정점 변위 — 연기가 일렁이는 효과
    float disp = noise(worldPos.xyz * 2.5 + vec3(uTime * 0.3, uTime * 0.6, uTime * 0.2));
    worldPos.xyz += normal * disp * 0.1;

    vWorldPosition = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const smokeFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  ${glslNoise}

  void main() {
    // 천천히 올라가는 노이즈
    vec3 p = vWorldPosition * 2.0 + vec3(uTime * 0.15, uTime * 0.5, uTime * 0.1);
    float n = fbm(p);

    // 연기 색상: 밝은 회~어두운 회
    float brightness = 0.25 + n * 0.35;
    vec3 col = vec3(brightness, brightness * 0.97, brightness * 1.05);

    // ★ 구형 알파 페이드 — 복셀 경계 완전히 숨김
    float dist = length(vLocalPos) * 2.0;
    float sphereFade = 1.0 - smoothstep(0.0, 0.9, dist);
    sphereFade = sphereFade * sphereFade; // 더 부드러운 falloff

    // 노이즈 밀도 변조 (뭉게뭉게)
    float density = smoothstep(0.15, 0.6, n);

    // 높이에 따라 서서히 사라짐
    float heightFade = smoothstep(30.0, 0.0, vWorldPosition.y);

    float alpha = sphereFade * density * heightFade * 0.35;

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createSmokeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: smokeVertexShader,
    fragmentShader: smokeFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ============================================================
//  Water Material — 부드러운 유체 (유리막 느낌)
//
//  핵심 기법:
//  1) AdditiveBlending + 낮은 알파: 경계 없는 투명 유리막
//  2) 구형 페이드 약하게: 가장자리만 살짝 부드럽게
//  3) 파동 + 코스틱 애니메이션: 살아있는 물 표면
// ============================================================

const waterVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vLocalPos = position;

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const waterFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPosition;
  varying vec3 vLocalPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  ${glslNoise}

  void main() {
    vec3 baseColor = vec3(0.0, 0.29, 1.0);  // 0x0077ff 근사

    // 다중 주파수 파동
    float wave1 = sin(vWorldPosition.x * 6.0 + uTime * 2.5) * cos(vWorldPosition.z * 5.0 + uTime * 1.8);
    float wave2 = sin(vWorldPosition.x * 3.0 - uTime * 1.2) * cos(vWorldPosition.z * 4.0 + uTime * 2.0);
    float wave3 = sin(vWorldPosition.z * 8.0 + uTime * 3.5) * 0.3;
    float wave = (wave1 * 0.4 + wave2 * 0.3 + wave3 * 0.15) * 0.5 + 0.5;

    // 코스틱 (빛 반사 패턴)
    vec3 cp = vWorldPosition * 6.0 + vec3(uTime * 1.5, 0.0, uTime * 1.2);
    float caustic = noise(cp) * 0.5 + noise(cp * 2.0) * 0.3;
    caustic = smoothstep(0.3, 0.7, caustic);

    // 프레넬 (가장자리에서 밝게)
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal), vViewDir)), 3.0);

    vec3 col = baseColor * (0.5 + wave * 0.3);
    col += vec3(0.1, 0.2, 0.4) * caustic;  // 코스틱 하이라이트
    col += vec3(0.15, 0.3, 0.5) * fresnel;  // 프레넬 림

    // ★ 구형 알파 페이드 (약하게 — 물은 덩어리감 유지)
    float dist = length(vLocalPos) * 2.0;
    float sphereFade = 1.0 - smoothstep(0.5, 1.0, dist);

    float alpha = sphereFade * (0.35 + wave * 0.08 + fresnel * 0.1);

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: waterVertexShader,
    fragmentShader: waterFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ============================================================
//  Wall Material — 부드러운 에너지 필드
//  AdditiveBlending + 낮은 투명도로 레고 블록 느낌 제거
// ============================================================

export function createWallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xff2200) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec4 mvPos = viewMatrix * worldPos;
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vLocalPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // 가장자리(림)에서만 약간 빛나는 에너지 필드
        float rim = pow(1.0 - abs(dot(normalize(vNormal), vViewDir)), 2.0);
        vec3 col = uColor * (0.3 + rim * 0.7);

        // 구형 페이드
        float dist = length(vLocalPos) * 2.0;
        float sphereFade = 1.0 - smoothstep(0.3, 1.0, dist);

        float alpha = sphereFade * (0.12 + rim * 0.25);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
