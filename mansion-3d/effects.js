/* ==========================================================================
   Atmosphere & Material FX:
   - Subsurface Scattering (lampshades, wax candles, sheer curtains, leaves, canvas)
   - Volumetric Light Shafts & Lamp Cones (procedural noise + Fresnel fade)
   - Dust Mote & Garden Firefly/Pollen Particle Systems
   - Baked Corner Vertex AO helper (for Low tier & grounded corners)
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

export function createSSSMaterial(kind, highTier = true, texTriplet = null) {
  const baseMaps = texTriplet
    ? { map: texTriplet.map, normalMap: texTriplet.normalMap, roughnessMap: texTriplet.roughnessMap }
    : {};

  if (kind === "lampshade") {
    if (highTier) {
      return new THREE.MeshPhysicalMaterial({
        ...baseMaps,
        color: 0xf7e7cf,
        roughness: 0.72,
        metalness: 0.0,
        transmission: 0.42,
        thickness: 0.55,
        attenuationColor: new THREE.Color(0xffb45c),
        attenuationDistance: 0.85,
        sheen: 0.35,
        sheenColor: new THREE.Color(0xffe0b2),
        emissive: new THREE.Color(0xffb664),
        emissiveIntensity: 0.55,
        side: THREE.DoubleSide,
      });
    }
    return new THREE.MeshStandardMaterial({
      ...baseMaps,
      color: 0xf7e7cf,
      roughness: 0.76,
      emissive: new THREE.Color(0xffb664),
      emissiveIntensity: 0.65,
      side: THREE.DoubleSide,
    });
  }

  if (kind === "wax") {
    if (highTier) {
      return new THREE.MeshPhysicalMaterial({
        color: 0xf5ead5,
        roughness: 0.38,
        metalness: 0.0,
        transmission: 0.48,
        thickness: 0.85,
        attenuationColor: new THREE.Color(0xff9c3e),
        attenuationDistance: 0.55,
        emissive: new THREE.Color(0xff9f40),
        emissiveIntensity: 0.35,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: 0xf5ead5,
      roughness: 0.42,
      emissive: new THREE.Color(0xff9f40),
      emissiveIntensity: 0.42,
    });
  }

  if (kind === "curtain") {
    if (highTier) {
      return new THREE.MeshPhysicalMaterial({
        ...baseMaps,
        color: 0xf3ece0,
        roughness: 0.88,
        metalness: 0.0,
        transmission: 0.55,
        thickness: 0.14,
        attenuationColor: new THREE.Color(0xfff1d6),
        attenuationDistance: 1.2,
        sheen: 0.45,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
    }
    return new THREE.MeshStandardMaterial({
      ...baseMaps,
      color: 0xf3ece0,
      roughness: 0.9,
      transparent: true,
      opacity: 0.68,
      emissive: new THREE.Color(0x4a4236),
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
  }

  if (kind === "canvas") {
    if (highTier) {
      return new THREE.MeshPhysicalMaterial({
        ...baseMaps,
        color: 0xf2e8d6,
        roughness: 0.84,
        transmission: 0.46,
        thickness: 0.3,
        attenuationColor: new THREE.Color(0xffdfa8),
        attenuationDistance: 1.0,
        emissive: new THREE.Color(0xd9b37c),
        emissiveIntensity: 0.32,
        side: THREE.DoubleSide,
      });
    }
    return new THREE.MeshStandardMaterial({
      ...baseMaps,
      color: 0xf2e8d6,
      roughness: 0.86,
      emissive: new THREE.Color(0xd9b37c),
      emissiveIntensity: 0.38,
      side: THREE.DoubleSide,
    });
  }

  // "leaf" (Garden tropical palms & ferns with warm backlit subsurface green)
  if (highTier) {
    return new THREE.MeshPhysicalMaterial({
      color: 0x3b6e3c,
      roughness: 0.46,
      metalness: 0.0,
      transmission: 0.28,
      thickness: 0.35,
      attenuationColor: new THREE.Color(0x7fd64a),
      attenuationDistance: 0.65,
      sheen: 0.3,
      sheenColor: new THREE.Color(0x88c968),
      emissive: new THREE.Color(0x2d5821),
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: 0x3e723f,
    roughness: 0.52,
    emissive: new THREE.Color(0x2d5821),
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  });
}

// Volumetric light shaft (window sunbeam or moonbeam) with procedural animated noise
export function createVolumetricShaft({ width = 1.6, length = 4.2, color = 0xffe4b8, opacity = 0.16 } = {}) {
  const geo = new THREE.PlaneGeometry(width, length, 1, 1);
  // Shift pivot to top of beam so rotation aims cleanly from window into room
  geo.translate(0, -length * 0.5, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        // Soft horizontal & vertical falloff
        float edgeX = sin(vUv.x * 3.14159265);
        edgeX = pow(max(edgeX, 0.0), 1.6);
        float topFade = smoothstep(1.0, 0.84, vUv.y);
        float botFade = smoothstep(0.0, 0.72, vUv.y);

        // Animated light-shaft dust streaks
        float streak = 0.65 + 0.35 * vnoise(vec2(vUv.x * 6.0, vUv.y * 2.2 - uTime * 0.08));
        float fine = 0.75 + 0.25 * vnoise(vec2(vUv.x * 14.0 + uTime * 0.03, vUv.y * 5.0));

        // Soften when viewed nearly edge-on
        float facing = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 0.65);

        float alpha = edgeX * topFade * botFade * streak * fine * facing * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.isVolumetric = true;
  mesh.userData.noAO = true;
  mesh.userData.baseOpacity = opacity;
  mesh.renderOrder = 4;
  return mesh;
}

// Volumetric lamp cone (pendant, desk lamp, or sconce halo)
export function createLampCone({ topRadius = 0.14, bottomRadius = 1.05, height = 2.2, color = 0xffcf88, opacity = 0.15 } = {}) {
  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, height, 20, 1, true);
  geo.translate(0, -height * 0.5, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float topFade = smoothstep(1.0, 0.86, vUv.y);
        float botFade = smoothstep(0.0, 0.78, vUv.y);
        float fresnel = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.35);
        float shimmer = 0.88 + 0.12 * sin(vUv.x * 18.84 + uTime * 0.45);
        float alpha = topFade * botFade * fresnel * shimmer * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.isVolumetric = true;
  mesh.userData.isLampCone = true;
  mesh.userData.noAO = true;
  mesh.userData.baseOpacity = opacity;
  mesh.renderOrder = 4;
  return mesh;
}

// GPU-driven dust motes (all interior rooms) or glowing fireflies/pollen (Garden)
export function createParticleSystem({ mode = "dust", bounds = [5, 3, 5], count = 90, reducedMotion = false } = {}) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  const [bx, by, bz] = bounds;
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * bx * 0.86;
    positions[i * 3 + 1] = 0.35 + Math.random() * (by - 0.65);
    positions[i * 3 + 2] = (Math.random() - 0.5) * bz * 0.86;

    seeds[i * 3] = Math.random() * Math.PI * 2;
    seeds[i * 3 + 1] = 0.35 + Math.random() * 0.85;
    seeds[i * 3 + 2] = Math.random();

    sizes[i] = mode === "garden" ? (10 + Math.random() * 14) : (6 + Math.random() * 9);
  }

  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 3));
  geo.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: reducedMotion ? 0 : 1 },
      uDpr: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      uColor: { value: new THREE.Color(mode === "garden" ? 0xd8f582 : 0xffe8c2) },
      uOpacity: { value: mode === "garden" ? 0.82 : 0.42 },
      uPulse: { value: mode === "garden" ? 1.0 : 0.15 },
    },
    vertexShader: `
      attribute vec3 aSeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uSpeed;
      uniform float uDpr;
      uniform float uPulse;
      varying float vAlpha;

      void main() {
        float t = uTime * uSpeed * aSeed.y;
        vec3 p = position;
        p.x += sin(t * 0.55 + aSeed.x) * 0.24;
        p.y += sin(t * 0.38 + aSeed.x * 1.7) * 0.18;
        p.z += cos(t * 0.48 + aSeed.x * 1.3) * 0.24;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uDpr * (3.2 / max(-mv.z, 0.8)), 1.5, 22.0);

        float twinkle = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 2.1 + aSeed.z * 6.28)), uPulse);
        vAlpha = twinkle;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 2.0);
        float a = soft * vAlpha * uOpacity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.userData.isParticles = true;
  points.userData.noAO = true;
  points.userData.particleMode = mode;
  points.renderOrder = 5;
  return points;
}

// Bake corner & floor/ceiling crevice AO into a subdivided PlaneGeometry's vertex colors
export function bakeWallVertexAO(planeGeo, width, height, strength = 0.42) {
  const pos = planeGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const hw = width * 0.5;
  const hh = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const edgeX = Math.abs(x) / Math.max(hw, 0.01);
    const edgeY = Math.abs(y) / Math.max(hh, 0.01);
    const corner = Math.pow(edgeX, 3.0) * 0.55 + Math.pow(edgeY, 3.2) * 0.45;
    const ao = Math.max(0.45, 1.0 - corner * strength);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  planeGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return planeGeo;
}
