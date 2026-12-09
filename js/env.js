/* Future Forests twin: atmosphere. A sky dome with drifting cloud, a sun glow in the light's direction, and a light wind in the plants.
   FFENV.install(scene, camera, opts) -> { theme(dark, horizonColor), tick(seconds) } */
(function () {
  "use strict";
  const T = THREE;
  const SKY_VERT = "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  const SKY_FRAG = [
    "varying vec3 vDir; uniform vec3 uHorizon, uZenith, uSunDir, uCloudCol; uniform float uTime, uCloud, uGlow;",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
    "float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }",
    "float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }",
    "void main(){ vec3 d = normalize(vDir); float h = max(d.y, 0.0);",
    "  vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));",
    "  float sd = max(dot(d, uSunDir), 0.0);",
    "  col += uGlow * (vec3(1.0, 0.95, 0.84) * pow(sd, 420.0) * 1.2 + vec3(1.0, 0.92, 0.78) * pow(sd, 10.0) * 0.16);",
    "  if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.14) * 1.25 + vec2(uTime * 0.006, uTime * 0.0025);",
    "    float c = fbm(uv), m = smoothstep(0.46, 0.76, c), fade = smoothstep(0.0, 0.2, d.y);",
    "    vec3 cc = mix(uCloudCol * 0.8, uCloudCol, smoothstep(0.52, 0.9, c));",
    "    col = mix(col, cc, m * fade * uCloud); }",
    "  gl_FragColor = vec4(col, 1.0); }"
  ].join("\n");

  function install(scene, camera, o) {
    o = o || {};
    const still = !!o.reduceMotion;
    const sunDir = new T.Vector3().fromArray(o.sunPos || [-34, 40, 30]).normalize();
    const U = { uHorizon: { value: new T.Color(0xdfe9ee) }, uZenith: { value: new T.Color(0x7ea4cb) }, uCloudCol: { value: new T.Color(0xffffff) }, uSunDir: { value: sunDir }, uTime: { value: 40 }, uCloud: { value: 0.85 }, uGlow: { value: 1 } };
    const dome = new T.Mesh(new T.SphereGeometry(820, 48, 24), new T.ShaderMaterial({ uniforms: U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: T.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false }));
    dome.renderOrder = -10; dome.frustumCulled = false; dome.matrixAutoUpdate = true; scene.add(dome);

    /* wind: a small bend that grows with height, phased by where the plant stands */
    const wind = { value: 0 }; let swayDone = false;
    function sway(mat, amp) {
      if (!mat || mat.userData.ffSway) return; mat.userData.ffSway = true;
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.uWind = wind; sh.uniforms.uSwayAmp = { value: amp };
        sh.vertexShader = "uniform float uWind; uniform float uSwayAmp;\n" + sh.vertexShader.replace("#include <begin_vertex>", [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "  vec3 swP = instanceMatrix[3].xyz;",
          "#else",
          "  vec3 swP = vec3(position.x, 0.0, position.z) * 0.6;",
          "#endif",
          "float swH = max(transformed.y, 0.0);",
          "float swA = sin(uWind * 1.6 + swP.x * 1.3 + swP.z * 0.9 + transformed.y * 0.7) + 0.45 * sin(uWind * 3.3 + swP.z * 2.1 + transformed.x * 2.6);",
          "float swB = cos(uWind * 1.2 + swP.x * 0.8 - swP.z * 1.1 + transformed.y * 0.9);",
          "transformed.x += swA * uSwayAmp * swH * swH; transformed.z += swB * uSwayAmp * 0.7 * swH * swH;"
        ].join("\n"));
      };
      mat.needsUpdate = true;
    }
    function findPlants() {
      swayDone = true; if (still || !window.FF || !FF.stdMat) return;
      scene.traverse(function (m) { if (m.isInstancedMesh && m.material && m.material.vertexColors) sway(m.material, 0.011); });
      try { sway(FF.stdMat("stand-leaf"), 0.0045); sway(FF.stdMat("stand-wood"), 0.0045); } catch (e) { /* the stand part is optional */ }
    }

    return {
      dome: dome,
      theme: function (dark, horizon) {
        U.uHorizon.value.copy(horizon);
        U.uZenith.value.set(dark ? 0x0b1116 : 0x7ea4cb); U.uCloudCol.value.set(dark ? 0x2a343a : 0xffffff);
        U.uCloud.value = dark ? 0.7 : 0.85; U.uGlow.value = dark ? 0.25 : 1;
      },
      tick: function (t) {
        if (!swayDone) findPlants();
        dome.position.copy(camera.position);
        if (!still) { U.uTime.value = 40 + t; wind.value = t; }
      }
    };
  }
  window.FFENV = { install: install };
})();
