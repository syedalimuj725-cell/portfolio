/* ==========================================================================
   2006 BMW 330i Binary Mesh Loader (19 material parts, ~167k triangles)
   - Credit: "2006 BMW 330i" by tonielpro520, CC BY 4.0
     https://sketchfab.com/3d-models/2006-bmw-330i-e0b76d9753fc4f458248c96c79021fdb
   - Finish: BMW Sparkling Graphite Metallic (A22) with high-tier procedural
     metallic micro-flake, full gloss-black chrome delete, dark headlamp
     housings with amber outer corner lenses, dark-steel exhausts, and
     silver-grey multi-spoke wheels.
   - Uses native fetch + typed arrays (Int16 positions, Int8 normals, Uint32
     indices) — zero loader library required.
   ========================================================================== */
import * as THREE from "../vendor/three/build/three.module.js";

// BMW Sparkling Graphite Metallic (A22) — rich dark graphite reading clearly graphite next to black mat, never silver
export const BMW_BODY_COLOR = 0x2b2e35;

const JSON_URL = "assets/garage/bmw-330i.json";
const BIN_URL = "assets/garage/bmw-330i.bin";

let rawCachePromise = null;

export function prefetchBmw() {
  if (!rawCachePromise) {
    rawCachePromise = Promise.all([
      fetch(JSON_URL).then((r) => {
        if (!r.ok) throw new Error(`BMW json ${r.status}`);
        return r.json();
      }),
      fetch(BIN_URL).then((r) => {
        if (!r.ok) throw new Error(`BMW bin ${r.status}`);
        return r.arrayBuffer();
      }),
    ])
      .then(([meta, buffer]) => ({ meta, buffer }))
      .catch(() => {
        rawCachePromise = null;
        return null;
      });
  }
  return rawCachePromise;
}

function makeBodyPaintMaterial(envMap, highTier) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: BMW_BODY_COLOR,
    metalness: 0.60,
    roughness: 0.23,
    clearcoat: highTier ? 0.90 : 0.48,
    clearcoatRoughness: 0.07,
    envMap: envMap || null,
    envMapIntensity: 0.72,
  });

  // High tier only: ultra-fine metallic flake invisible from the hero view, shimmering delicately up close (< 3 m)
  if (highTier) {
    mat.customProgramCacheKey = () => "m3d-bmw-sparkling-graphite-v3";
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vFlakeP;\nvarying vec3 vFlakeW;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvFlakeP = position * 1450.0;\nvFlakeW = (modelMatrix * vec4(position, 1.0)).xyz;"
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vFlakeP;\nvarying vec3 vFlakeW;")
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
           float m3dCamD = length(cameraPosition - vFlakeW);
           float m3dNear = smoothstep(3.0, 1.1, m3dCamD);
           if (m3dNear > 0.005) {
             vec3 m3dFc = floor(vFlakeP);
             float m3dFh = fract(sin(dot(m3dFc, vec3(127.1, 311.7, 74.7))) * 43758.5453);
             float m3dSparkle = smoothstep(0.91, 0.996, m3dFh) * 0.045 * m3dNear;
             diffuseColor.rgb += vec3(0.58, 0.62, 0.68) * m3dSparkle;
           }`
        );
    };
  }
  return mat;
}

function makePartMaterial(name, envMap, highTier, carEnvMats, carLightMats) {
  const env = envMap || null;

  function trackEnv(mat, lightI, darkI) {
    carEnvMats.push({ mat, lightI, darkI });
    return mat;
  }
  function trackLight(mat, lightE, darkE) {
    carLightMats.push({ mat, lightE, darkE });
    return mat;
  }

  switch (name) {
    case "body_color":
      // Sparkling Graphite Metallic (includes the front corner canards)
      return trackEnv(makeBodyPaintMaterial(env, highTier), 0.72, 0.56);

    case "logo_blue":
      // BMW roundel blue quadrants (bonnet, boot & wheel centres; NOT chrome-deleted)
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x1467c8,
          metalness: 0.14,
          roughness: 0.16,
          clearcoat: highTier ? 0.85 : 0.40,
          clearcoatRoughness: 0.08,
          envMap: env,
          envMapIntensity: 0.74,
        }),
        0.74,
        0.48
      );

    case "logo_white":
      // BMW roundel crisp white quadrants (bonnet, boot & wheel centres)
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0xf4f6f8,
          metalness: 0.06,
          roughness: 0.18,
          clearcoat: highTier ? 0.85 : 0.40,
          clearcoatRoughness: 0.08,
          envMap: env,
          envMapIntensity: 0.64,
        }),
        0.64,
        0.42
      );

    case "logo_silver":
      // BMW roundel satin-silver rings & lettering (bonnet, boot & wheel centres)
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0xd0d6de,
          metalness: 0.82,
          roughness: 0.22,
          clearcoat: highTier ? 0.45 : 0.20,
          clearcoatRoughness: 0.12,
          envMap: env,
          envMapIntensity: 0.84,
        }),
        0.84,
        0.54
      );

    case "glass_window1":
      // Tinted transparent automotive glass: crisp daylight reflection, non-glowing dark glass at night
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x0d151c,
          metalness: 0.08,
          roughness: 0.06,
          clearcoat: highTier ? 0.9 : 0.35,
          clearcoatRoughness: 0.04,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
          envMap: env,
          envMapIntensity: 1.05,
        }),
        1.05,
        0.28
      );

    case "glass_lamp":
      // Clear headlamp & round fog-light lens over dark inner housing
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0xdce6f0,
          metalness: 0.04,
          roughness: 0.05,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          envMap: env,
          envMapIntensity: 0.65,
        }),
        0.65,
        0.24
      );

    case "glass_lamp_fr":
      // clear corner lens: amber here made the whole lamp read tan by day
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0xe6e2da,
          metalness: 0.05,
          roughness: 0.08,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          envMap: env,
          envMapIntensity: 0.85,
        }),
        0.85,
        0.30
      );

    case "glass_lamp_rear":
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x8f1414,
          metalness: 0.04,
          roughness: 0.08,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          envMap: env,
          envMapIntensity: 0.72,
        }),
        0.72,
        0.25
      );

    case "light":
      // Main xenon headlights: restrained daytime DRL, bright warm-white glow in dark mode
      return trackLight(
        new THREE.MeshStandardMaterial({
          color: 0xb4bac2,
          emissive: 0xfff6e6,
          emissiveIntensity: 0.10,
          roughness: 0.16,
          metalness: 0.35,
        }),
        0.10,
        2.6
      );

    case "light2":
      // Amber front corner / marker emitters
      return trackLight(
        new THREE.MeshStandardMaterial({
          color: 0xffc870,
          emissive: 0xff9b26,
          emissiveIntensity: 0.40,
          roughness: 0.20,
          metalness: 0.05,
        }),
        0.40,
        2.1
      );

    case "light_red_1":
      // Rear tail & brake emitters: glow ruby-red in dark mode
      return trackLight(
        new THREE.MeshStandardMaterial({
          color: 0xd41c1c,
          emissive: 0xff2222,
          emissiveIntensity: 0.42,
          roughness: 0.18,
          metalness: 0.05,
        }),
        0.42,
        2.4
      );

    case "chrome":
      // Full chrome delete: gloss black kidney grilles, window surrounds, lower bars & trim
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x111316,
          metalness: 0.24,
          roughness: 0.12,
          clearcoat: highTier ? 0.95 : 0.40,
          clearcoatRoughness: 0.06,
          envMap: env,
          envMapIntensity: 0.92,
        }),
        0.92,
        0.44
      );

    case "chrome_or":
      // Chrome delete + smoked dark amber corner reflector accent
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x181512,
          metalness: 0.26,
          roughness: 0.14,
          clearcoat: highTier ? 0.85 : 0.35,
          envMap: env,
          envMapIntensity: 0.82,
        }),
        0.82,
        0.40
      );

    case "chrome_red":
      // Believable dark ruby tail lamp reflector behind red rear glass
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x8a1a1a,
          metalness: 0.72,
          roughness: 0.22,
          envMap: env,
          envMapIntensity: 0.75,
        }),
        0.75,
        0.42
      );

    case "aluminium":
      // Full chrome delete: gloss black exterior trim
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x14161a,
          metalness: 0.24,
          roughness: 0.15,
          clearcoat: highTier ? 0.85 : 0.35,
          envMap: env,
          envMapIntensity: 0.85,
        }),
        0.85,
        0.42
      );

    case "rims_1":
      // Mid silver-grey multi-spoke alloy wheels (never near-white)
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x767e88,
          metalness: 0.78,
          roughness: 0.26,
          envMap: env,
          envMapIntensity: 0.90,
        }),
        0.90,
        0.58
      );

    case "steel1":
      // Dark smoked steel exhaust tips & mechanical hardware
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x363a42,
          metalness: 0.82,
          roughness: 0.30,
          envMap: env,
          envMapIntensity: 0.80,
        }),
        0.80,
        0.48
      );

    case "tyre":
      return new THREE.MeshStandardMaterial({
        color: 0x191b1e,
        roughness: 0.88,
        metalness: 0.04,
      });

    case "black_gloss":
      // Dark inner headlight housings & gloss-black shadowline accents
      return trackEnv(
        new THREE.MeshPhysicalMaterial({
          color: 0x0f1114,
          roughness: 0.13,
          metalness: 0.20,
          clearcoat: highTier ? 0.90 : 0.35,
          envMap: env,
          envMapIntensity: 0.85,
        }),
        0.85,
        0.40
      );

    case "interior_1":
      return new THREE.MeshStandardMaterial({
        color: 0x22252a,
        roughness: 0.76,
        metalness: 0.04,
      });

    case "interior_2":
      return new THREE.MeshStandardMaterial({
        color: 0x36312c,
        roughness: 0.80,
        metalness: 0.02,
      });

    case "black_matt":
    default:
      return new THREE.MeshStandardMaterial({
        color: 0x1a1d21,
        roughness: 0.84,
        metalness: 0.06,
      });
  }
}

export async function loadBmwGroup({ carEnvMap, highTier, carEnvMats, carLightMats }) {
  const payload = await prefetchBmw();
  if (!payload || !payload.meta || !payload.buffer) return null;

  const { meta, buffer } = payload;
  const scale = Number(meta.scale) || 1;
  const parts = Array.isArray(meta.parts) ? meta.parts : [];
  const carGroup = new THREE.Group();
  carGroup.name = "bmw-330i";

  const fogCenters = { left: { sx: 0, sy: 0, sz: 0, n: 0 }, right: { sx: 0, sy: 0, sz: 0, n: 0 } };
  let hasFogReflectorSplit = false;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || !p.verts || !p.tris) continue;

    const vLen = p.verts * 3;
    const iLen = p.tris * 3;
    const i16 = new Int16Array(buffer, p.position, vLen);
    const i8 = new Int8Array(buffer, p.normal, vLen);
    const u32 = new Uint32Array(buffer, p.index, iLen);

    const posF32 = new Float32Array(vLen);
    const nrmF32 = new Float32Array(vLen);
    for (let k = 0; k < vLen; k++) {
      posF32[k] = i16[k] * scale;
      nrmF32[k] = i8[k] / 127;
    }

    // Preserve clear parabolic fog-lamp reflectors in the lower-front bumper (above canards)
    // so chrome delete does not black out the round fog lamps
    if (p.name === "chrome") {
      const mainIdx = [];
      const fogIdx = [];
      for (let t = 0; t < iLen; t += 3) {
        const a = u32[t], b = u32[t + 1], c = u32[t + 2];
        const cx = (posF32[a * 3] + posF32[b * 3] + posF32[c * 3]) / 3;
        const cy = (posF32[a * 3 + 1] + posF32[b * 3 + 1] + posF32[c * 3 + 1]) / 3;
        const cz = (posF32[a * 3 + 2] + posF32[b * 3 + 2] + posF32[c * 3 + 2]) / 3;
        if (cz < -1.80 && cy > 0.24 && cy < 0.52 && Math.abs(cx) > 0.42 && Math.abs(cx) < 0.86) {
          fogIdx.push(a, b, c);
          const side = cx < 0 ? fogCenters.left : fogCenters.right;
          side.sx += cx; side.sy += cy; side.sz += cz; side.n++;
        } else {
          mainIdx.push(a, b, c);
        }
      }
      if (fogIdx.length > 0) {
        hasFogReflectorSplit = true;
        const geoMain = new THREE.BufferGeometry();
        geoMain.setAttribute("position", new THREE.BufferAttribute(posF32, 3));
        geoMain.setAttribute("normal", new THREE.BufferAttribute(nrmF32, 3));
        geoMain.setIndex(mainIdx);
        geoMain.computeBoundingSphere();
        const meshMain = new THREE.Mesh(geoMain, makePartMaterial("chrome", carEnvMap, highTier, carEnvMats, carLightMats));
        meshMain.name = "chrome";
        meshMain.receiveShadow = true;
        carGroup.add(meshMain);

        const geoFog = new THREE.BufferGeometry();
        geoFog.setAttribute("position", new THREE.BufferAttribute(posF32.slice(), 3));
        geoFog.setAttribute("normal", new THREE.BufferAttribute(nrmF32.slice(), 3));
        geoFog.setIndex(fogIdx);
        geoFog.computeBoundingSphere();
        const fogRefMat = new THREE.MeshPhysicalMaterial({
          color: 0xdce4ee,
          metalness: 0.90,
          roughness: 0.14,
          emissive: 0xfff0d4,
          emissiveIntensity: 0.22,
          envMap: carEnvMap || null,
          envMapIntensity: 0.95,
        });
        carEnvMats.push({ mat: fogRefMat, lightI: 0.95, darkI: 0.65 });
        carLightMats.push({ mat: fogRefMat, lightE: 0.22, darkE: 1.55 });
        const meshFog = new THREE.Mesh(geoFog, fogRefMat);
        meshFog.name = "fog_reflector";
        meshFog.userData.noAO = true;
        carGroup.add(meshFog);
        continue;
      }
    }

    // Also record lower-front glass_lamp / light positions if fog lamps live there
    if (p.name === "glass_lamp" || p.name === "light") {
      for (let v = 0; v < p.verts; v++) {
        const vx = posF32[v * 3], vy = posF32[v * 3 + 1], vz = posF32[v * 3 + 2];
        if (vz < -1.80 && vy > 0.24 && vy < 0.52 && Math.abs(vx) > 0.42 && Math.abs(vx) < 0.86) {
          const side = vx < 0 ? fogCenters.left : fogCenters.right;
          side.sx += vx; side.sy += vy; side.sz += vz; side.n++;
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posF32, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nrmF32, 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(u32), 1));
    geo.computeBoundingSphere();

    const mat = makePartMaterial(p.name, carEnvMap, highTier, carEnvMats, carLightMats);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = p.name;

    const isGlass = p.name.startsWith("glass_");
    const isEmitter = p.name.startsWith("light");
    mesh.castShadow = !isGlass && !isEmitter && (p.name === "body_color" || p.name === "tyre" || p.name === "rims_1" || p.name === "black_matt");
    mesh.receiveShadow = !isGlass && !isEmitter;
    if (isGlass) {
      mesh.renderOrder = 2;
      mesh.userData.noAO = true;
    }
    if (isEmitter) {
      mesh.userData.noAO = true;
    }

    carGroup.add(mesh);
  }

  // Ensure clear round fog lamps in dark recessed housings are visibly crisp above the canards
  const fogHousingMat = new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.36, metalness: 0.25 });
  const fogInnerMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf4,
    metalness: 0.88,
    roughness: 0.14,
    emissive: 0xfff2d8,
    emissiveIntensity: 0.35,
  });
  const fogLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f9ff,
    metalness: 0.04,
    roughness: 0.05,
    transparent: true,
    opacity: 0.34,
    clearcoat: highTier ? 0.9 : 0.4,
    envMap: carEnvMap || null,
    envMapIntensity: 0.85,
  });
  carLightMats.push({ mat: fogInnerMat, lightE: 0.35, darkE: 1.95 });
  carEnvMats.push({ mat: fogLensMat, lightI: 0.85, darkI: 0.40 });

  [-1, 1].forEach((s) => {
    const rec = s < 0 ? fogCenters.left : fogCenters.right;
    // Use exact detected fog-pocket center when present, else OEM E90 lower-bumper position right above the canards
    const fx = rec.n > 0 ? rec.sx / rec.n : s * 0.635;
    const fy = rec.n > 0 ? rec.sy / rec.n : 0.365;
    const fz = rec.n > 0 ? rec.sz / rec.n - 0.012 : -2.125;

    const fogGrp = new THREE.Group();
    fogGrp.position.set(fx, fy, fz);
    fogGrp.rotation.y = -s * 0.22; // follow E90 front bumper corner sweep

    if (!hasFogReflectorSplit) {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.011, 8, 20), fogHousingMat);
      fogGrp.add(bezel);
    }
    const dish = new THREE.Mesh(new THREE.CircleGeometry(0.041, 20), fogInnerMat);
    dish.rotation.y = Math.PI; // face -Z (forward)
    dish.position.z = 0.004;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), fogLensMat);
    lens.rotation.x = -Math.PI / 2;
    lens.scale.set(1, 0.42, 1);
    lens.position.z = -0.002;
    lens.renderOrder = 3;
    lens.userData.noAO = true;
    fogGrp.add(dish, lens);
    carGroup.add(fogGrp);
  });

  return carGroup;
}
