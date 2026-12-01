// 3D minihra: garáž Kotlika → Vrbčany → kopec → státovka vlevo → odbočka do KM Prona → parkoviště a spánek (three.js)
(() => {
  const cv = document.getElementById('game'); if (!cv) return;
  const $ = id => document.getElementById(id), T = window.THREE;
  // Fotka spícího Kotlika: buď sem vlož "data:image/...;base64,...", nebo dej soubor kotlik-spi.jpg (nebo .png/.webp) vedle index.html.
  // Když fotka není, v autě spí 3D Kotlik, takže na konci hry je vždy co vidět.
  const SLEEP_IMG = "";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  function say(title, text, btn, win) {
    $('g-title').textContent = title; $('g-text').innerHTML = text; $('g-start').textContent = btn;
    const o = $('g-ov'); o.classList.remove('hide'); o.classList.toggle('g-win', !!win);
  }
  if (!T) { say('3D se nenačetlo', 'Hra potřebuje internet kvůli knihovně three.js. Obnov stránku.', 'OK'); return; }

  /* ---------- fotka spícího Kotlika (volitelná, v plném rozlišení) ---------- */
  const sleepBox = $('g-sleep'), sleepImg = $('g-sleep-img'); let photoOK = false;
  // fotka je vlevo dole; průhledné PNG se stínem (drop-shadow respektuje průhlednost, box-shadow by kreslil obdélník)
  sleepImg.style.cssText = 'display:none;width:100%;height:auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.7));image-rendering:auto;border-radius:0;box-shadow:none';
  Object.assign(sleepBox.style, { width: 'min(38%,460px)', left: '2%', bottom: '13%', transform: 'none', display: 'none' });
  // kdyby měla fotka černé pozadí natvrdo (ne průhlednost), černá spojená s okrajem obrázku se při načtení vyřízne
  function keyBlack(im) {
    try {
      const sc = Math.min(1, 1600 / im.naturalWidth), W = im.naturalWidth * sc | 0, Hh = im.naturalHeight * sc | 0, c = document.createElement('canvas'); c.width = W; c.height = Hh;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, W, Hh); const d = g.getImageData(0, 0, W, Hh), p = d.data;
      const dark = i => p[i * 4] < 22 && p[i * 4 + 1] < 22 && p[i * 4 + 2] < 22 && p[i * 4 + 3] > 200;
      if (!dark(0) || !dark(W - 1) || !dark((Hh - 1) * W)) return null;   // pozadí už je průhledné nebo není černé
      const stack = new Int32Array(W * Hh); let sp = 0; const seen = new Uint8Array(W * Hh), push = i => { if (!seen[i] && dark(i)) { seen[i] = 1; stack[sp++] = i; } };
      for (let x = 0; x < W; x++) { push(x); push((Hh - 1) * W + x); } for (let y = 0; y < Hh; y++) { push(y * W); push(y * W + W - 1); }
      while (sp) { const i = stack[--sp], x = i % W, y = i / W | 0; p[i * 4 + 3] = 0; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (y > 0) push(i - W); if (y < Hh - 1) push(i + W); }
      g.putImageData(d, 0, 0); return c.toDataURL('image/png');
    } catch (e) { return null; }   // např. při otevření z disku (file://) prohlížeč čtení pixelů zakáže
  }
  const photoLoaded = () => { photoOK = true; sleepImg.style.display = 'block'; };
  function showPhoto(src) { const im = new Image(); im.onload = () => { const k = keyBlack(im); sleepImg.onload = photoLoaded; sleepImg.src = k || src; }; im.src = src; }
  function tryPhoto(list) {
    if (!list.length) return;
    const im = new Image();
    im.onload = () => showPhoto(list[0]);
    im.onerror = () => tryPhoto(list.slice(1));
    im.src = list[0];
  }
  if (SLEEP_IMG) showPhoto(SLEEP_IMG);
  else tryPhoto(['kotlik-spi.png', 'kotlik-spi.webp', 'kotlik-spi.jpg', 'kotlik-spi.jpeg', 'img/kotlik-spi.png', 'img/kotlik-spi.webp', 'img/kotlik-spi.jpg']);

  /* ---------- uložená nastavení + rozlišení ---------- */
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('kotlikOpts') || 'null') || {}; } catch (e) { }
  const RES = { low: [1280, 720], high: [1920, 1080], ultra: [2560, 1440] };
  const coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  let resKey = (RES[saved.res] || saved.res === 'auto') ? saved.res : 'auto';
  function resDims(k) { if (k === 'auto') { const dpr = Math.min(window.devicePixelRatio || 1, 2), w = clamp(Math.round((cv.clientWidth || 960) * dpr), 960, 2560); return [w, Math.round(w * 9 / 16)]; } return RES[k]; }

  /* ---------- svět podle mapy: sever = -Z, východ = +X ---------- */
  const ZB = -609, HP = 30, SX = 340, BX = SX - 17.5, BZ = ZB - 21.5, ZV = ZB - 520;
  const at = (e, n) => [SX + e, ZB - n];   // e = metry na východ od středu benzinky, n = metry na sever od státovky
  const prof = z => HP * sm(ZV + 70, ZV + 450, z);
  const noise = (x, z) => Math.sin(x * .011 + 1.3) * Math.cos(z * .009) * 7 + Math.sin(x * .027 + z * .019) * 3 + Math.sin(z * .041 - x * .013) * 1.6;
  const distPath = (x, z, pts) => { let m = 1e9; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); if (d < m) m = d; } return m; };
  // TRASA: garáž (sever) → ulice na západ → dolů západní ulicí → hlavní ulice na východ → původní silnice k státovce
  // [x, z-relativně-k-ZB]; měřítko druhé mapy odhadnuto ~1,05 m/px. Body klidně upravuj.
  const CP = [
    [85, -962], [85, -946], [83, -940], [76, -936], [62, -935], [30, -936], [-10, -938], [-50, -939], [-80, -938], [-91, -933], [-96, -922],   // garáž + horní ulice
    [-97, -893], [-99, -850], [-99, -809], [-97, -775], [-95, -741], [-92, -708], [-88, -673], [-85, -636], [-82, -599], [-78, -575],         // západní ulice dolů
    [-72, -558], [-62, -542], [-47, -531], [-25, -526], [10, -524], [46, -523], [70, -522], [84, -516], [90, -500],                           // hlavní ulice na východ
    [96, -470], [70, -410], [62, -350], [40, -290], [34, -230], [12, -170], [-2, -110], [-4, -55], [0, -14], [0, 0]                           // původní trasa
  ];
  const curveA = new T.CatmullRomCurve3(CP.map(p => new T.Vector3(p[0], 0, ZB + p[1])), false, 'centripetal'), LA = curveA.getLength(), NA = Math.round(LA / 3), DS = LA / NA;
  const pathA = curveA.getSpacedPoints(NA).map(v => [v.x, prof(v.z), v.z]);
  const pathC = [[0, HP, ZB], [-3, HP, ZB + 35], [-12, HP, ZB + 75]];   // vedlejší silnice na jih
  const pathAt = s => { const f = clamp(s / DS, 0, NA - .001), i = Math.floor(f), t = f - i, a = pathA[i], b = pathA[i + 1], tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1; return { x: a[0] + tx * t, z: a[2] + tz * t, tx: tx / l, tz: tz / l }; };
  const nearestS = (x, z) => { let bi = 0, bd = 1e12; for (let i = 0; i < pathA.length; i++) { const d = (x - pathA[i][0]) ** 2 + (z - pathA[i][2]) ** 2; if (d < bd) { bd = d; bi = i; } } return bi * DS; };
  const S0 = nearestS(90, ZB - 500);   // vzdálenost po trase k hlavní ulici (začátek původní mapy)
  const wB = x => 7 + 3.5 * sm(SX - 190, SX - 155, x) * (1 - sm(SX + 55, SX + 90, x));   // státovka: u benzinky třípruh
  const laneOff = x => 1.75 + (wB(x) - 7) / 2;
  const dRoad = (x, z) => Math.min(distPath(x, z, pathA), Math.hypot(x - clamp(x, -220, 700), z - ZB), distPath(x, z, pathC));
  const dStat = (x, z) => Math.hypot(Math.max(Math.abs(x - SX) - 75, 0), Math.max(Math.abs(z - (ZB - 25)) - 27, 0));
  const H = (x, z) => prof(z) + noise(x, z) * sm(9, 70, dRoad(x, z)) * sm(10, 60, dStat(x, z));
  let seed = 11; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- renderer, nálada, obloha s mraky ---------- */
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  const AN = renderer.capabilities.getMaxAnisotropy();
  renderer.setPixelRatio(1); renderer.setSize(...resDims(resKey), false);
  renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(55, 16 / 9, .1, 1900);
  scene.fog = new T.FogExp2(0xffffff, .0036);
  const hemi = new T.HemisphereLight(0xaec8ff, 0x5a4a30, .62), sun = new T.DirectionalLight(0xffc48a, 3.1), moonL = new T.DirectionalLight(0x6f86d8, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 280 });
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .04; scene.add(hemi, sun, sun.target, moonL);
  const C = (r, g, b) => new T.Color(r, g, b), SUN = new T.Vector3();
  const MOODS = {
    golden: { top: C(.05, .22, .8), bot: C(.62, .76, .98), dir: [-.7, .35, .5], si: 3.0, fog: .0026, hemi: .8, exp: 1.1 },
    noon: { top: C(.04, .2, .85), bot: C(.55, .75, 1), dir: [-.3, .85, .3], si: 3.6, fog: .0016, hemi: .95, exp: 1.1 },
    fog: { top: C(.45, .5, .56), bot: C(.62, .65, .68), dir: [-.5, .35, .4], si: 1.1, fog: .011, hemi: .95, exp: 1.1 },
    rain: { top: C(.2, .23, .28), bot: C(.4, .43, .48), dir: [-.4, .5, .3], si: .7, fog: .0072, hemi: .9, exp: 1.12 }
  };
  let mood = 'golden', nightV = 0;
  const skyU = { top: { value: new T.Color() }, bot: { value: new T.Color() }, sun: { value: SUN }, moon: { value: new T.Vector3(.3, .55, .4).normalize() }, night: { value: 0 }, time: { value: 0 }, cloud: { value: 1 } };
  const skyMat = new T.ShaderMaterial({
    uniforms: skyU, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `#include <tonemapping_pars_fragment>
#include <encodings_pars_fragment>
uniform vec3 top,bot,sun,moon;
uniform float night,time,cloud;
varying vec3 v;
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hsh(i),hsh(i+vec2(1.0,0.0)),f.x),mix(hsh(i+vec2(0.0,1.0)),hsh(i+vec2(1.0,1.0)),f.x),f.y);}
float fb(vec2 p){float a=0.5;float s=0.0;for(int i=0;i<5;i++){s+=a*nz(p);p=p*2.03+vec2(1.7,9.2);a*=0.5;}return s;}
float cloudAt(vec2 p){return smoothstep(0.42-0.1*cloud,0.78-0.1*cloud,fb(p));}
void main(){
  vec3 dir=normalize(v);
  float y=dir.y;
  float h=clamp(y*1.4+0.12,0.0,1.0);
  vec3 col=mix(bot,top,pow(h,0.55));
  float sd=max(dot(dir,normalize(sun)),0.0);
  float haze=exp(-max(y,0.0)*5.0);
  col=mix(col,bot*1.1+vec3(0.05,0.035,0.02),haze*0.55);
  col+=vec3(1.0,0.6,0.3)*pow(sd,6.0)*haze*0.55*(1.0-night);
  col+=vec3(1.0,0.72,0.4)*(pow(sd,900.0)*4.0+pow(sd,14.0)*0.45+pow(sd,3.0)*0.12)*(1.0-night);
  float md=max(dot(dir,normalize(moon)),0.0);
  col+=vec3(0.8,0.85,1.0)*(pow(md,1500.0)*3.0+pow(md,40.0)*0.12)*night;
  float star=step(0.9975,fract(sin(dot(floor(dir*230.0),vec3(12.9898,78.233,37.719)))*43758.5453));
  col+=vec3(star)*night*step(0.1,y);
  if(y>0.02){
    vec2 cp=dir.xz/(y+0.18)*1.5+vec2(time*0.012,0.0);
    float d1=cloudAt(cp);
    vec2 toSun=normalize(sun.xz+vec2(0.0001))*0.07;
    float d2=cloudAt(cp+toSun);
    float lighting=clamp(0.62+(d1-d2)*3.2,0.0,1.0);
    vec3 cc=mix(vec3(0.5,0.56,0.7),vec3(1.0,0.97,0.92),lighting);
    cc=mix(cc,vec3(1.0,0.74,0.5),pow(sd,4.0)*0.65);
    cc*=mix(1.0,0.1,night);
    col=mix(col,cc,d1*0.9*smoothstep(0.02,0.25,y));
    vec2 cp2=dir.xz/(y+0.35)*vec2(0.6,2.2)+vec2(time*0.004,3.0);
    float ci=smoothstep(0.48,0.92,fb(cp2*2.0))*0.35*smoothstep(0.1,0.5,y)*(1.0-d1);
    col=mix(col,vec3(0.97,0.95,0.94)*mix(1.0,0.1,night),ci);
  }
  gl_FragColor=vec4(max(col,vec3(0.0)),1.0);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`
  });
  const sky = new T.Mesh(new T.SphereGeometry(950, 32, 20), skyMat); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  /* ---------- čas dne, slunce a počasí (open world) ---------- */
  const WT = { abs: 8 * 60, scale: 1.35, mul: 1, sleepFrom: 0, wakeAt: 0 };   // abs = minuty od začátku dne 1
  const hourOf = () => (WT.abs / 60) % 24, dayOf = () => Math.floor(WT.abs / 1440) + 1;
  const sunVec = new T.Vector3(); let elevNow = 1, weatherMode = 'auto'; const wx = { next: 0 };
  function timeSun() { const a = (hourOf() - 6) / 12 * Math.PI; elevNow = Math.sin(a); sunVec.set(Math.cos(a) * .85, elevNow, .45).normalize(); }
  function timeApply() { timeSun(); setNight(1 - sm(-.05, .16, elevNow)); }
  function weatherSet(w) { weatherMode = w; if (w !== 'auto') mood = ({ clear: 'golden', rain: 'rain', fog: 'fog' })[w] || 'golden'; else wx.next = 0; timeApply(); applyWeather(); }
  const nTop = C(0, .002, .02), nBot = C(.004, .008, .03), lit = [], carEnv = [];
  function setNight(n) {
    const m = MOODS[mood]; nightV = n; timeSun(); SUN.copy(sunVec); skyU.cloud.value = (mood === 'fog' || mood === 'rain') ? 1.7 : 1;
    skyU.night.value = n; skyU.top.value.copy(m.top).lerp(nTop, n); skyU.bot.value.copy(m.bot).lerp(nBot, n); (scene.background = scene.background || new T.Color()).copy(skyU.bot.value); scene.fog.color.copy(skyU.bot.value); scene.fog.density = m.fog * (1 + n * .6);
    sun.intensity = lerp(m.si, 0, n) * (.3 + .7 * sm(0, .4, elevNow)); sun.color.setRGB(1, lerp(.6, .93, sm(0, .5, elevNow)), lerp(.34, .86, sm(0, .5, elevNow))); moonL.intensity = n * .7; hemi.intensity = lerp(m.hemi, .2, n); renderer.toneMappingExposure = lerp(m.exp, 1.3, n);
    lit.forEach(l => { l.m.emissiveIntensity !== undefined ? l.m.emissiveIntensity = l.k * n : l.m.intensity = l.k * n; });
    carEnv.forEach(q => q.envMapIntensity = lerp(1, .12, n));
  }
  setNight(0);
  let envTex = null;
  try { const es = new T.Scene(); es.add(new T.Mesh(new T.SphereGeometry(100, 32, 16), skyMat)); envTex = new T.PMREMGenerator(renderer).fromScene(es).texture; } catch (e) { }
  // dodatečné efekty: bloom, filmový grading, vinětace, FXAA
  let composer = null, finalPass = null, fxPass = null, fxOn = true;
  (() => {
    try {
      if (!(T.EffectComposer && T.RenderPass && T.UnrealBloomPass && T.ShaderPass && T.FXAAShader && renderer.capabilities.isWebGL2)) return;
      const [W2, H2] = resDims(resKey);
      const rt = new T.WebGLRenderTarget(W2, H2, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      const cp = new T.EffectComposer(renderer, rt); cp.setSize(W2, H2); cp.addPass(new T.RenderPass(scene, camera));
      cp.addPass(new T.UnrealBloomPass(new T.Vector2(W2, H2), .55, .7, .86));
      finalPass = new T.ShaderPass({
        uniforms: { tDiffuse: { value: null }, exposure: { value: 1 }, sharp: { value: .4 }, time: { value: 0 }, res: { value: new T.Vector2(W2, H2) } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float exposure,time,sharp;uniform vec2 res;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 q0=vUv-.5;float ab=dot(q0,q0)*.0016;
vec2 px=1./res;vec3 cc=texture2D(tDiffuse,vUv).rgb;vec3 bl=(texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb)*.25;vec3 c=max(cc+(cc-bl)*sharp,0.)*exposure*.95;c=aces(c);float l=dot(c,vec3(.299,.587,.114));
c=mix(c,c*vec3(1.07,1.,.9),l);c=mix(vec3(l),c,1.14);c=pow(c,vec3(1./2.2));
vec2 q=vUv-.5;c*=mix(.72,1.,smoothstep(.9,.25,length(q*vec2(1.1,1.3))));
c+=(fract(sin(dot(vUv*res+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`
      }); cp.addPass(finalPass);
      fxPass = new T.ShaderPass(T.FXAAShader); fxPass.material.uniforms.resolution.value.set(1 / W2, 1 / H2); cp.addPass(fxPass);
      composer = cp; renderer.toneMapping = T.NoToneMapping;
    } catch (e) { composer = null; }
  })();
  function setFx(on) { fxOn = on; renderer.toneMapping = on && composer ? T.NoToneMapping : T.ACESFilmicToneMapping; }
  function setRes(k) {
    resKey = k; const [w, h] = resDims(k);
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const sh = w >= 1920 ? 4096 : 2048; sun.shadow.mapSize.set(sh, sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    if (composer) { composer.setSize(w, h); fxPass.material.uniforms.resolution.value.set(1 / w, 1 / h); finalPass.uniforms.res.value.set(w, h); }
  }

  /* ---------- vítr (tráva a koruny stromů se jemně kývají) ---------- */
  const windU = { value: 0 };
  function addWind(mat, body, key) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = windU;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip=vec3(0.);\n#ifdef USE_INSTANCING\nip=instanceMatrix[3].xyz;\n#endif\n' + body);
    };
    mat.customProgramCacheKey = () => key;
  }

  /* ---------- textury ---------- */
  const cvs = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  const tex = (c, rx = 1, ry = 1) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = AN; return t; };
  const label = (lines, w, h, bg, fg, fs = 54) => tex(cvs(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((s, i) => { g.font = `bold ${i ? fs * .55 : fs}px Arial, sans-serif`; g.fillText(s, w / 2, h * (lines.length === 1 ? .5 : .36 + i * .34)); });
  }));
  const std = o => new T.MeshStandardMaterial(o);
  const board = (t, w, h, emissive) => { const e = std({ color: 0x555a5e, roughness: .6 }), f = emissive ? new T.MeshBasicMaterial({ map: t }) : std({ map: t, roughness: .55 }); const m = new T.Mesh(new T.BoxGeometry(w, h, .1), [e, e, e, e, f, f]); m.castShadow = true; return m; };
  const speckle = (g, w, h, n, lo, hi, a) => { for (let i = 0; i < n; i++) { const v = lo + rnd() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v + 3},${a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1 + rnd() * 2.5); } };
  const roadTex = lanes => tex(cvs(512, 1024, (g, w, h) => {
    g.fillStyle = '#3a3c3f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 30000, 40, 105, .5);
    for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '25,25,27' : '70,72,75'},.28)`; g.fillRect(w * .08 + rnd() * w * .7, rnd() * h, 50 + rnd() * 120, 30 + rnd() * 140); }   // záplaty
    g.fillStyle = 'rgba(0,0,0,.16)'; for (const c of lanes === 2 ? [.25, .75] : [.17, .5, .83]) g.fillRect(w * c - 30, 0, 60, h);   // vyjeté koleje
    for (let i = 0; i < 46; i++) { g.strokeStyle = 'rgba(12,12,12,.45)'; g.lineWidth = 1 + rnd() * 1.4; g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - .5) * 30; y += rnd() * 36; g.lineTo(x, y); } g.stroke(); }   // praskliny
    g.fillStyle = '#d9d7cd'; g.fillRect(w * .04, 0, 10, h); g.fillRect(w * .96 - 10, 0, 10, h);
    if (lanes === 2) g.fillRect(w / 2 - 6, 0, 12, h * .45); else { g.fillRect(w / 3 - 6, 0, 12, h * .6); g.fillRect(w * 2 / 3 - 6, 0, 12, h * .6); }
    speckle(g, w, h, 5000, 150, 215, .22);   // otěr čar a zrnitost
  }));
  const plainAsph = tex(cvs(512, 512, (g, w, h) => { g.fillStyle = '#4d4f52'; g.fillRect(0, 0, w, h); speckle(g, w, h, 20000, 60, 125, .5); for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(20,20,22,.2)'; g.fillRect(rnd() * w, rnd() * h, 40 + rnd() * 90, 30 + rnd() * 90); } }), 30, 9);
  // štěrkové krajnice podél silnic
  const gravelTex = tex(cvs(256, 256, (g, w, h) => {
    g.fillStyle = '#7a7466'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 90 + rnd() * 100 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 18},.8)`; g.beginPath(); g.arc(rnd() * w, rnd() * h, .6 + rnd() * 1.8, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(60,80,30,.18)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 18, 0, 7); g.fill(); }
  }), 1, 1);
  const arrowTex = tex(cvs(128, 256, g => { g.strokeStyle = g.fillStyle = '#e9e9e4'; g.lineWidth = 24; g.lineCap = 'butt'; g.beginPath(); g.moveTo(70, 250); g.lineTo(70, 150); g.quadraticCurveTo(70, 100, 40, 96); g.stroke(); g.beginPath(); g.moveTo(10, 98); g.lineTo(52, 66); g.lineTo(52, 130); g.closePath(); g.fill(); }));
  const grassTex = tex(cvs(512, 512, (g, w, h) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const v = 205 + rnd() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v},.12)`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 14 + rnd() * 50, 0, 7); g.fill(); }
    for (let i = 0; i < 42000; i++) { const v = 150 + rnd() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},.36)`; g.fillRect(rnd() * w, rnd() * h, 1.2, 3 + rnd() * 4); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd() < .5 ? 255 : 90},${rnd() < .5 ? 255 : 90},${rnd() < .5 ? 255 : 90},.05)`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 26, 0, 7); g.fill(); }
  }), 190, 190);
  // omítka domů: světlá základna (barvu dává instance), dešťové šmouhy, vlhkost u země
  const plaster = tex(cvs(256, 256, (g, w, h) => {
    g.fillStyle = '#f2efe8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = 190 + rnd() * 60 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 10},.28)`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let i = 0; i < 22; i++) { const gr = g.createLinearGradient(0, 0, 0, 1); g.fillStyle = `rgba(80,72,58,${.03 + rnd() * .05})`; g.fillRect(rnd() * w, rnd() * h * .5, 2 + rnd() * 5, 40 + rnd() * 160); }
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(120,110,90,.05)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 10 + rnd() * 30, 0, 7); g.fill(); }
  }), 1, 1);
  // pálená taška: řady s posunem, každá taška trochu jinak vybarvená, stín pod hranou
  const tiles = tex(cvs(128, 128, (g, w, h) => {
    g.fillStyle = '#5a2a1c'; g.fillRect(0, 0, w, h);
    const rh = 16, tw = 21;
    for (let r = 0; r < h / rh; r++) for (let c = -1; c < w / tw + 1; c++) {
      const x = c * tw + (r % 2) * tw / 2, y = r * rh, k = rnd() * .22 - .11;
      const gr = g.createLinearGradient(0, y, 0, y + rh);
      gr.addColorStop(0, `rgb(${(214 + k * 90) | 0},${(128 + k * 70) | 0},${(98 + k * 60) | 0})`); gr.addColorStop(.75, `rgb(${(178 + k * 80) | 0},${(88 + k * 60) | 0},${(62 + k * 50) | 0})`); gr.addColorStop(1, '#3e1b11');
      g.fillStyle = gr; g.fillRect(x + 1, y, tw - 2, rh - 1);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + tw - 3, y, 2, rh);
      if (rnd() < .12) { g.fillStyle = 'rgba(70,95,50,.25)'; g.fillRect(x + 2, y + 2, tw - 5, rh - 5); }
    }
  }), 1, 1);
  const solar = tex(cvs(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1b2a4d'); gr.addColorStop(1, '#0f1a35'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(150,170,210,.6)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); }
  }), 3, 3);
  // tráva: stébla s přechodem od tmavého kořene ke světlé špičce
  const tuftTex = tex(cvs(128, 192, g => {
    for (let i = 0; i < 70; i++) {
      const x = 14 + rnd() * 100, hgt = 70 + rnd() * 115, l = 60 + rnd() * 80 | 0, bend = (rnd() - .5) * 56, wd = 2.5 + rnd() * 3;
      const gr = g.createLinearGradient(0, 192, 0, 192 - hgt); gr.addColorStop(0, `rgb(${l * .25 | 0},${l * .55 + 20 | 0},${l * .15 | 0})`); gr.addColorStop(1, `rgb(${l * .75 + 40 | 0},${l + 95 | 0},${l * .35 | 0})`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - wd, 192); g.quadraticCurveTo(x + bend * .2, 192 - hgt * .55, x + bend, 192 - hgt); g.quadraticCurveTo(x + bend * .2 + wd, 192 - hgt * .55, x + wd, 192); g.fill();
    }
  }));
  const flowTex = tex(cvs(64, 128, g => {
    g.strokeStyle = '#4a7a34'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 128); g.quadraticCurveTo(30, 90, 32, 52); g.stroke();
    g.fillStyle = '#4a7a34'; g.beginPath(); g.ellipse(24, 100, 9, 4, -.6, 0, 7); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.ellipse(32 + Math.cos(a) * 11, 34 + Math.sin(a) * 11, 8, 5, a, 0, 7); g.fill(); }
    g.fillStyle = '#e8b520'; g.beginPath(); g.arc(32, 34, 6, 0, 7); g.fill();
  }));
  // okna: tmavé sklo s odrazem oblohy, bílý kříž; v noci svítí teplým světlem a záclonami
  const winTex = tex(cvs(128, 160, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#6b8fb0'); gr.addColorStop(.45, '#1f3248'); gr.addColorStop(1, '#0d1824'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .55, 0); g.lineTo(0, h * .6); g.fill();
    g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7); g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h); g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h * .45, w, 6);
  }));
  const winEmit = tex(cvs(128, 160, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffcf80'); gr.addColorStop(1, '#ff9a3c'); g.fillStyle = gr; g.fillRect(8, 8, w - 16, h - 16);
    g.fillStyle = 'rgba(255,240,210,.55)'; g.fillRect(8, 8, 26, h - 16); g.fillRect(w - 34, 8, 26, h - 16);
    g.fillStyle = '#000'; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h * .45, w, 6);
  }));
  const winMat = std({ color: 0xffffff, map: winTex, roughness: .15, metalness: .35, envMap: envTex, envMapIntensity: .9, emissive: 0xffffff, emissiveMap: winEmit, emissiveIntensity: 0 }); lit.push({ m: winMat, k: 2.2 });
  const lampMat = std({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0, roughness: .2 }); lit.push({ m: lampMat, k: 3 });
  // materiály domů (barvu stěn a střech dává každá instance)
  const wallMat = std({ map: plaster, bumpMap: plaster, bumpScale: .8, vertexColors: true, roughness: .95 });
  const roofMat = std({ map: tiles, bumpMap: tiles, bumpScale: 1.4, vertexColors: true, roughness: .78, side: T.DoubleSide });

  /* ---------- pomocné: geometrie a slučování ---------- */
  const dm = new T.Object3D(), tc = new T.Color();
  const houseList = [], treePos = [], roadMats = [];
  const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new T.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const boxG = (w, h, d, x, y, z, col) => {   // box s UV podle metrů (omítka se neroztahuje)
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, sc = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * sc[f][0] / 3, uv.getY(k) * sc[f][1] / 3); }
    g.translate(x, y, z); return paint(g, col);
  };
  const polyG = (pts, uvs, col) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs.flat(), 2)); g.computeVertexNormals(); return paint(g, col); };
  const planeG = (w, h, x, y, z, ry) => { const g = new T.PlaneGeometry(w, h); g.translate(x, y, z); g.rotateY(ry); return g; };
  const mergeGeos = list => {
    const Pp = [], Nn = [], Uu = [], Cc = [];
    list.forEach(g0 => {
      const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
      for (let i = 0; i < p.count; i++) { Pp.push(p.getX(i), p.getY(i), p.getZ(i)); Nn.push(n.getX(i), n.getY(i), n.getZ(i)); Uu.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); Cc.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1); }
    });
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(Pp, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(Nn, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(Uu, 2)); o.setAttribute('color', new T.Float32BufferAttribute(Cc, 3)); return o;
  };
  const crossG = (w, h) => { const l = []; for (let i = 0; i < 3; i++) l.push(new T.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(i * Math.PI / 3)); return mergeGeos(l); };
  const addAll = (arr, gs, dx = 0, dy = 0, dz = 0, ry = 0) => gs.forEach(g => { if (ry) g.rotateY(ry); g.translate(dx, dy, dz); arr.push(g); });

  /* ---------- terén ---------- */
  const tg = new T.PlaneGeometry(1100, 1320, 300, 360); tg.rotateX(-Math.PI / 2); tg.translate(250, 0, -1060);
  const tp = tg.attributes.position, tcol = new Float32Array(tp.count * 3);
  const mixN = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i); tp.setY(i, H(x, z));
    const n = (Math.sin(x * .05) * Math.cos(z * .043) * .5 + .5) * .7 + sm(430, 520, -z) * .1 + (Math.sin(x * .21 + z * .17) * .5 + .5) * .08;
    const wheat = sm(14, 40, z - ZB) * .9, crop = sm(30, 70, x) * sm(40, 100, ZB - z) * sm(ZB - 380, ZB - 330, z) * .95 + sm(SX + 55, SX + 90, x) * sm(12, 40, ZB - z) * .9;
    let r = mixN(.08, .16, n), g = mixN(.3, .42, n), b = mixN(.03, .06, n);
    const pt = Math.sin(x * .013 + z * .007) * Math.sin(z * .017 - x * .005) * .5 + .5;   // velké louky: sušší a svěží pruhy
    r += (pt - .5) * .07; g += (pt - .5) * .06;
    r = mixN(r, .55, wheat); g = mixN(g, .42, wheat); b = mixN(b, .1, wheat);
    r = mixN(r, .07, crop); g = mixN(g, .32, crop); b = mixN(b, .04, crop);
    const row = crop > .5 ? Math.sin(x * 1.7) * .018 : 0;   // náznak brázd na polích
    const j = (Math.sin(x * 1.3) * Math.cos(z * 1.1)) * .012 + row; tcol.set([r + j, g + j, b + j * .5], i * 3);
  }
  tg.setAttribute('color', new T.BufferAttribute(tcol, 3)); tg.computeVertexNormals();
  const terrain = new T.Mesh(tg, std({ vertexColors: true, map: grassTex, bumpMap: grassTex, bumpScale: 1.6, roughness: 1 })); terrain.receiveShadow = true; scene.add(terrain);

  /* ---------- silnice ---------- */
  function ribbon(pts, W, mat, yo) {
    const pos = [], uv = [], idx = []; let d = 0;
    pts.forEach((p, i) => {
      const w = typeof W === 'function' ? W(p[0]) : W;
      if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
      const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)]; let tx = q[0] - o[0], tz = q[2] - o[2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      pos.push(p[0] - tz * w / 2, p[1] + yo, p[2] + tx * w / 2, p[0] + tz * w / 2, p[1] + yo, p[2] - tx * w / 2); uv.push(0, d / 12, 1, d / 12);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
  }
  const rmat = (map, f) => { const m = std({ map, roughness: .93, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f }); roadMats.push(m); return m; };
  const road2 = rmat(roadTex(2), -2), road3 = rmat(roadTex(3), -4), plainMat = rmat(plainAsph, -3), shoulderMat = rmat(gravelTex, -1);
  const line = (x0, x1, st0) => { const a = []; for (let x = x0; x <= x1 + .1; x += st0) a.push([x, HP, ZB]); return a; };
  ribbon(pathA, 9.8, shoulderMat, .05);                                   // štěrková krajnice vesnické silnice
  ribbon(line(-220, 700, 6), x => wB(x) + 2.8, shoulderMat, .06);         // krajnice státovky
  ribbon(pathA, 7, road2, .07);
  ribbon(line(-220, SX - 190, 6), 7, rmat(roadTex(2), -3), .09); ribbon(line(SX - 190, SX + 90, 3), wB, road3, .1); ribbon(line(SX + 90, 700, 6), 7, rmat(roadTex(2), -3), .09);
  ribbon(pathC, 6, plainMat, .08);
  // šipky odbočení vlevo ve středním pruhu před vjezdem
  for (const dx of [18, 42]) { const g0 = new T.PlaneGeometry(1.5, 3.8).rotateX(-Math.PI / 2), m = new T.Mesh(g0, new T.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); m.rotation.y = -Math.PI / 2; m.position.set(SX + dx, HP + .12, ZB); scene.add(m); }
  const slipDef = [[[62, 0], [62.5, 6], [59, 12], [52, 17.5], [44, 21.5], [36, 24.5]], [[-62, 0], [-62.5, 6], [-59, 12], [-52, 17.5], [-44, 21.5], [-36, 24.5]]];
  const slips = slipDef.map(d => new T.CatmullRomCurve3(d.map(p => { const w = at(p[0], p[1]); return new T.Vector3(w[0], HP, w[1]); })).getPoints(28).map(v => [v.x, v.y, v.z]));
  slips.forEach(p => ribbon(p, 6.5, plainMat, .07));
  const apron = new T.Mesh(new T.PlaneGeometry(110, 31), plainMat); apron.rotation.x = -Math.PI / 2; { const a = at(-3, 32.5); apron.position.set(a[0], HP + .05, a[1]); } apron.receiveShadow = true; scene.add(apron);
  const onApron = (x, z) => x > SX - 58 && x < SX + 52 && z < ZB - 17 && z > ZB - 48;
  const onB = (x, z) => x > -220 && x < 700 && Math.abs(z - ZB) < wB(x) / 2;
  const roadAt = (x, z) => (z < ZB + 4 && distPath(x, z, pathA) < 3.6) || onB(x, z) || onApron(x, z) || (z > ZB && distPath(x, z, pathC) < 3) || (x > SX + 20 && z < ZB + 3 && distPath(x, z, slips[0]) < 3.4) || (x < SX - 20 && z < ZB + 3 && distPath(x, z, slips[1]) < 3.4);
  const ground = (x, z) => H(x, z) + (onB(x, z) ? .09 : roadAt(x, z) ? .07 : 0);
  // směrové sloupky podél státovky
  { const pm = new T.InstancedMesh(new T.BoxGeometry(.12, 1, .12), std({ color: 0xf0f0f0, roughness: .6 }), 60), dm0 = new T.Object3D(); let k = 0;
    for (let x = 0; x < 700 && k < 60; x += 46) for (const s of [-1, 1]) { if (k >= 60) break; const z = ZB + s * (wB(x) / 2 + 1.6); dm0.position.set(x, HP + .5, z); dm0.updateMatrix(); pm.setMatrixAt(k++, dm0.matrix); }
    pm.count = k; pm.castShadow = true; pm.frustumCulled = false; scene.add(pm); }

  /* ---------- domy: šest typů se sedlovou střechou, okny s rámy a parapety, dveřmi, komínem ---------- */
  const coneG = new T.ConeGeometry(.7071, 1, 4).rotateY(Math.PI / 4);
  // sedlová střecha s převisem: vrací tašky + štíty
  function gableGeo(w, d, h, rh, ov) {
    const x0 = -w / 2 - ov, x1 = w / 2 + ov, zf = d / 2 + ov, zb = -d / 2 - ov, sl = rh / (d / 2), ye = h - ov * sl, yr = h + rh, Lx = (x1 - x0) / 1.7, Ls = Math.hypot(zf, yr - ye) / 1.1;
    const A = [x0, ye, zf], B = [x1, ye, zf], Cc = [x1, yr, 0], D = [x0, yr, 0], A2 = [x1, ye, zb], B2 = [x0, ye, zb], C2 = [x0, yr, 0], D2 = [x1, yr, 0];
    const uvq = [[0, 0], [Lx, 0], [Lx, Ls], [0, 0], [Lx, Ls], [0, Ls]];
    const roof = [polyG([A, B, Cc, A, Cc, D], uvq, 0xffffff), polyG([A2, B2, C2, A2, C2, D2], uvq, 0xffffff), boxG(w + 2 * ov + .1, .14, .22, 0, yr + .02, 0, 0x8a5848)];
    const gab = [];
    for (const sx of [1, -1]) { const xs = sx * w / 2, a = [xs, h, d / 2], b = [xs, h, -d / 2], c = [xs, yr, 0]; gab.push(polyG(sx > 0 ? [a, b, c] : [b, a, c], [[0, 0], [d / 3, 0], [d / 6, rh / 3]], 0xffffff)); }
    return { roof, gab };
  }
  const HT = [
    { w: 8.6, d: 7, h: 3.7, rh: 2.6, fl: 1, shut: false, annex: false },
    { w: 10.5, d: 8, h: 4, rh: 3, fl: 1, shut: true, annex: false },
    { w: 9, d: 8, h: 6.4, rh: 3.4, fl: 2, shut: true, annex: false },
    { w: 12.5, d: 7.2, h: 3.8, rh: 2.6, fl: 1, shut: false, annex: false },
    { w: 9.5, d: 7.6, h: 3.9, rh: 2.8, fl: 1, shut: true, annex: true },
    { w: 11, d: 9, h: 6.2, rh: 3.8, fl: 2, shut: false, annex: true }
  ];
  function houseGeos(t) {
    const { w, d, h, rh, fl, shut, annex } = t, wall = [], roof = [], glass = [], gt = gableGeo(w, d, h, rh, .55);
    roof.push(...gt.roof); wall.push(...gt.gab);
    wall.push(boxG(w, h + 1.5, d, 0, (h - 1.5) / 2, 0, 0xffffff), boxG(w + .14, 1.1, d + .14, 0, .35, 0, 0x9a9690));   // stěna + sokl
    wall.push(boxG(.7, rh * .7 + .9, .7, w * .24, h + rh * .65 + .45, -.5, 0xa8624a), boxG(.9, .1, .9, w * .24, h + rh + .95, -.5, 0x55504e));   // komín
    const shCol = [0x56704a, 0x6a4a32, 0x3f5a78][Math.floor(w * 3) % 3];
    function win(lx, ly, dist, ry, ww = .95, hh = 1.2, sh = false) {
      const ps = [boxG(ww + .2, hh + .2, .08, lx, ly, dist + .02, 0xf4f2ea), boxG(ww + .38, .07, .22, lx, ly - hh / 2 - .13, dist + .08, 0xcfc8ba)];
      if (sh) { ps.push(boxG(.4, hh + .1, .05, lx - ww / 2 - .32, ly, dist + .05, shCol), boxG(.4, hh + .1, .05, lx + ww / 2 + .32, ly, dist + .05, shCol)); }
      ps.forEach(g => { if (ry) g.rotateY(ry); wall.push(g); });
      const gl = planeG(ww, hh, lx, ly, dist + .07, ry); glass.push(gl);
    }
    const fx = w > 12 ? [-.38, -.19, .19, .38].map(k => k * w) : [-.3 * w, .3 * w];
    for (let f = 0; f < fl; f++) {
      const yy = 1.75 + f * 3.1;
      (f ? fx.concat(0) : fx).forEach(lx => win(lx, yy, d / 2, 0, .95, 1.2, shut));
      [.3 * w, -.3 * w].forEach(lx => win(lx, yy, -d / 2, Math.PI, .95, 1.2, false));
      for (const sx of [1, -1]) (d > 7.5 ? [-d * .22, d * .22] : [0]).forEach(lz => win(lz, yy, w / 2, sx * Math.PI / 2, .95, 1.2, false));
    }
    if (fl === 1) for (const sx of [1, -1]) win(0, h + rh * .3, w / 2, sx * Math.PI / 2, .6, .7, false);   // okénko ve štítu
    // dveře: rám, křídlo, schod, stříška
    const door = [boxG(1.3, 2.3, .1, 0, 1.15, d / 2 + .02, 0xf4f2ea), boxG(1, 2.12, .06, 0, 1.06, d / 2 + .06, 0x5b3a26), boxG(.06, .06, .05, .32, 1.05, d / 2 + .1, 0xd8c070), boxG(1.9, .22, .7, 0, .05, d / 2 + .34, 0x9c9a94), boxG(1.9, .1, 1, 0, 2.62, d / 2 + .46, 0x5a3a2e), boxG(.08, .35, .08, -.8, 2.42, d / 2 + .85, 0xe9e5d8), boxG(.08, .35, .08, .8, 2.42, d / 2 + .85, 0xe9e5d8)];
    door.forEach(g => wall.push(g));
    if (annex) {
      const aw = w * .42, ah = h * .72, ad = d * .8, ar = rh * .6, ax = w / 2 + aw / 2 - .1, az = -d * .05, ag = gableGeo(aw, ad, ah, ar, .4);
      wall.push(boxG(aw, ah + 1.5, ad, ax, (ah - 1.5) / 2, az, 0xf0ece2), boxG(aw * .72, ah * .82, .08, ax, ah * .41, az + ad / 2 + .03, 0x6a6e73));
      [...ag.roof, ...ag.gab].forEach((g, i) => { g.translate(ax, 0, az); (i < 3 ? roof : wall).push(g); });
    }
    return { wall: mergeGeos(wall), roof: mergeGeos(roof), glass: mergeGeos(glass) };
  }
  const houseQ = HT.map(() => []);
  function house(x, z, w, d, h, col, roofCol, facing) {   // jen zařadí dům; vykreslí se najednou přes InstancedMesh
    const t = clamp(Math.floor((w - 8) * 1.5), 0, 5), T0 = HT[t], sc = .94 + ((Math.abs(Math.sin(x * 12.9 + z * 7.3)) * 43758.5) % 1) * .14;
    houseQ[t].push({ x, y: H(x, z) - .12, z, f: facing, col, rc: roofCol, s: sc });
    const aw = T0.annex ? T0.w * .42 : 0, hw = (T0.w / 2 + (aw ? (aw - .1) / 2 : 0)) * sc, cx = aw ? (aw - .1) / 2 * sc : 0, hd = T0.d / 2 * sc, dz = (T0.d / 2 + 1.7) * sc;
    houseList.push({ x, z, f: facing, hw, hd, cx, r2: (hw + hd + 4) ** 2, door: [x + Math.sin(facing) * dz, z + Math.cos(facing) * dz], num: houseList.length * 3 + 7 });
  }
  function buildHouses() {
    houseQ.forEach((arr, ti) => {
      if (!arr.length) return;
      const gg = houseGeos(HT[ti]), n = arr.length;
      const mk = (geo, mat, cast) => { const m = new T.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
      const mw = mk(gg.wall, wallMat, true), mr = mk(gg.roof, roofMat, true), mg = mk(gg.glass, winMat, false);
      arr.forEach((q, i) => {
        dm.position.set(q.x, q.y, q.z); dm.rotation.set(0, q.f, 0); dm.scale.setScalar(q.s); dm.updateMatrix();
        mw.setMatrixAt(i, dm.matrix); mr.setMatrixAt(i, dm.matrix); mg.setMatrixAt(i, dm.matrix);
        tc.setHex(q.col); mw.setColorAt(i, tc); tc.setHex(q.rc); mr.setColorAt(i, tc);
      });
      [mw, mr, mg].forEach(m => m.instanceMatrix.needsUpdate = true); mw.instanceColor.needsUpdate = mr.instanceColor.needsUpdate = true;
    });
  }
  const walls = [0xf2e4c4, 0xe6cfa6, 0xd5e0c8, 0xedcdc6, 0xe8e4da, 0xf0d9a8], roofs = [0xffffff, 0xd9bcb0, 0x8b7f7c];
  for (let s = 26, i = 0; s < LA - 75; s += 30 + rnd() * 10, i++) for (const side of [-1, 1]) {
    if (rnd() < .18) continue; const p = pathAt(s), off = (10 + rnd() * 4) * side, x = p.x - p.tz * off, z = p.z + p.tx * off;
    if (distPath(x, z, pathA) < Math.abs(off) * .85) continue;   // v zatáčkách by dům ležel na jiné silnici
    house(x, z, 8 + rnd() * 4, 7 + rnd() * 3, 4 + rnd() * 1.5, walls[(i + (side > 0 ? 2 : 0)) % 6], roofs[i % 3], Math.atan2(p.x - x, p.z - z));
  }
  // Kotlikova garáž + dům (tady se začíná)
  const GP = pathAt(0), GX = GP.x - GP.tz * 1.75, GZ = GP.z + GP.tx * 1.75; let garageHide = [];
  (() => {
    const g = new T.Group(); g.position.set(GX, H(GX, GZ) - .05, GZ); g.rotation.y = Math.atan2(GP.tx, GP.tz);
    const wm = std({ color: 0xd8d4cc, map: plaster, roughness: .95 }), rm = std({ color: 0x5b5f63, roughness: .55, metalness: .5 }), fl = std({ color: 0x8c8f92, roughness: .9 });
    const add = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(7.2, .12, 9.4, fl, 0, .06, .6);
    add(.3, 3.2, 8, wm, -3.35, 1.6, 0); add(.3, 3.2, 8, wm, 3.35, 1.6, 0);
    garageHide.push(add(7, 3.2, .3, wm, 0, 1.6, -4), add(7.4, .3, 8.4, rm, 0, 3.35, 0));
    add(7, .55, .3, rm, 0, 2.95, 4);   // schránka s vyvinutou rolovací bránou
    for (let k = 0; k < 4; k++) add(6.6, .06, .05, rm, 0, 3.2 - k * .12, 4.1);
    scene.add(g);
    house(GX + 11, GZ - 1, 10, 8, 4.5, 0xedcdc6, 0xd9bcb0, 0);
  })();
  // kostel: nave se sedlovou střechou, štíty, vysoká okna, věž s jehlancem a křížem
  (() => {
    const p = pathAt(S0 + 40), x = p.x + p.tz * 26, z = p.z - p.tx * 26, g = new T.Group(); g.position.set(x, H(x, z) - .1, z); g.rotation.y = Math.atan2(p.x - x, p.z - z) + Math.PI / 2;
    const m = std({ color: 0xf0e8d8, map: plaster, roughness: .95 }), plinthM = std({ color: 0x8a867e, roughness: 1 });
    const nave = new T.Mesh(new T.BoxGeometry(9, 9, 16), m); nave.position.y = 3; const tw = new T.Mesh(new T.BoxGeometry(4.4, 20, 4.4), m); tw.position.set(0, 8.5, 9);
    const sp = new T.Mesh(new T.ConeGeometry(3.2, 8, 4).rotateY(Math.PI / 4), std({ color: 0x4a3f3a, roughness: .7 })); sp.position.set(0, 22.5, 9);
    const cr = new T.Mesh(new T.BoxGeometry(.25, 2.4, .25), std({ color: 0x222222 })); cr.position.set(0, 28, 9); const cr2 = new T.Mesh(new T.BoxGeometry(1.4, .25, .25), cr.material); cr2.position.set(0, 28.4, 9);
    const base = new T.Mesh(new T.BoxGeometry(9.3, 1.2, 16.3), plinthM); base.position.set(0, .1, 0);
    const gr = gableGeo(16.4, 9, 7.5, 4.3, .6); const rg = mergeGeos(gr.roof).rotateY(Math.PI / 2), gb = mergeGeos(gr.gab).rotateY(Math.PI / 2);
    const rf = new T.Mesh(rg, roofMat); rf.material = roofMat; const gbm = new T.Mesh(gb, m);
    const rfI = new T.Mesh(rg, std({ map: tiles, vertexColors: true, color: 0xd9bcb0, roughness: .8, side: T.DoubleSide }));
    [nave, tw, sp, rfI, cr, cr2, gbm, base].forEach(o => { o.castShadow = true; g.add(o); });
    for (const sx of [1, -1]) for (const zz of [-5, 0, 5]) { const w1 = new T.Mesh(new T.PlaneGeometry(1.3, 3.4), winMat); w1.position.set(sx * 4.52, 3.6, zz); w1.rotation.y = sx * Math.PI / 2; g.add(w1); }
    const tw1 = new T.Mesh(new T.PlaneGeometry(1.1, 2.6), winMat); tw1.position.set(0, 13.5, 9 + 2.21); g.add(tw1);
    scene.add(g);
  })();
  // ploty podél vesnických ulic
  { const fm = new T.InstancedMesh(new T.BoxGeometry(3, .9, .1), std({ color: 0xcfc6b0, roughness: .9 }), 900), fd = new T.Object3D(); let k = 0;
    for (let s = 30; s < LA - 140 && k < 900; s += 3.1) { const p = pathAt(s); for (const side of [-1, 1]) {
      if (rnd() < .22) continue; const off = 4.9 * side, x = p.x - p.tz * off, z = p.z + p.tx * off; if (distPath(x, z, pathA) < 4.5) continue;
      fd.position.set(x, H(x, z) + .45, z); fd.rotation.set(0, Math.atan2(-p.tz, p.tx), 0); fd.updateMatrix(); fm.setMatrixAt(k++, fd.matrix); } }
    fm.count = k; fm.castShadow = true; fm.frustumCulled = false; scene.add(fm); }
  // pouliční lampy (v noci svítí)
  { const pg = new T.InstancedMesh(new T.CylinderGeometry(.07, .09, 6, 8), std({ color: 0x555a5e, metalness: .7, roughness: .5 }), 60), hg = new T.InstancedMesh(new T.BoxGeometry(1.1, .16, .4), lampMat, 60), ld = new T.Object3D(); let k = 0, sd = 1;
    for (let s = 40; s < LA - 110 && k < 60; s += 46) { const p = pathAt(s), off = 4.1 * sd, x = p.x - p.tz * off, z = p.z + p.tx * off; sd = -sd; if (distPath(x, z, pathA) < 3.9) continue;
      ld.position.set(x, H(x, z) + 3, z); ld.rotation.set(0, 0, 0); ld.updateMatrix(); pg.setMatrixAt(k, ld.matrix);
      ld.position.set(x - p.tz * .5 * -sd, H(x, z) + 6.05, z + p.tx * .5 * -sd); ld.rotation.set(0, Math.atan2(-p.tz, p.tx), 0); ld.updateMatrix(); hg.setMatrixAt(k++, ld.matrix); }
    pg.count = hg.count = k; pg.castShadow = true; pg.frustumCulled = hg.frustumCulled = false; scene.add(pg, hg); }

  /* ---------- stromy: hrbolaté koruny, barevný přechod, kmen s větvemi (dub, buk, borovice, bříza) ---------- */
  const crownG = new T.IcosahedronGeometry(1, 2);   // používají keře u benzinky
  const hash3 = (x, y, z) => { const q = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return q - Math.floor(q); };
  const vnoise = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi,
      u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), l = (a, b2, t) => a + (b2 - a) * t;
    return l(l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
      l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
  };
  const weld = g0 => {
    const p = g0.attributes.position, map = new Map(), pos = [], idx = [];
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 1000) + ',' + Math.round(p.getY(i) * 1000) + ',' + Math.round(p.getZ(i) * 1000); let j = map.get(k);
      if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j);
    }
    return { pos, idx };
  };
  const mix3 = (a, b2, t) => [a[0] + (b2[0] - a[0]) * t, a[1] + (b2[1] - a[1]) * t, a[2] + (b2[2] - a[2]) * t];
  const mkPart = (V, Cl, Ix) => (g0, colFn) => {
    const base = V.length / 3, p = g0.attributes.position, ix = g0.index;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = colFn(x, y, z); V.push(x, y, z); Cl.push(c[0], c[1], c[2]); }
    for (let i = 0; i < ix.count; i++) Ix.push(base + ix.getX(i));
  };
  const finishTree = (V, Cl, Ix) => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V, 3)); g.setAttribute('color', new T.Float32BufferAttribute(Cl, 3));
    g.setIndex(Ix); g.computeVertexNormals(); return g;
  };
  const barkCol = (x, y, z) => { const n = .7 + .5 * vnoise(x * 9, y * 3, z * 9) + .25 * vnoise(x * 30, y * 8, z * 30); return [.17 * n, .105 * n, .06 * n]; };
  const birchBark = (x, y, z) => { const n = vnoise(x * 16, y * 5, z * 16), b = (n > .64 ? .1 : .8) + .06; return [b, b * .98, b * .93]; };
  function makeOak(blobs, trunkH, seedv, dark, light, bark = barkCol, branchC = [.15, .095, .055], tr0 = .15, tr1 = .34) {
    const V = [], Cl = [], Ix = [], part = mkPart(V, Cl, Ix);
    let lo = 1e9, hi = -1e9; blobs.forEach(b2 => { lo = Math.min(lo, b2[1] - b2[4]); hi = Math.max(hi, b2[1] + b2[4]); });
    const tr = new T.CylinderGeometry(tr0, tr1, trunkH, 8, 4).translate(0, trunkH / 2, 0), tpos = tr.attributes.position;
    for (let i = 0; i < tpos.count; i++) { const f = 1 + Math.max(0, 1 - tpos.getY(i) / .6) * .7; tpos.setX(i, tpos.getX(i) * f); tpos.setZ(i, tpos.getZ(i) * f); }
    part(tr, bark);
    blobs.slice(1, 4).forEach(b2 => {   // větve vedoucí do koruny
      const d = new T.Vector3(b2[0] * .8, b2[1] - trunkH * .7, b2[2] * .8), len = d.length(); d.normalize();
      const g0 = new T.CylinderGeometry(.04, .1, len, 5).translate(0, len / 2, 0);
      g0.applyMatrix4(new T.Matrix4().compose(new T.Vector3(0, trunkH * .7, 0), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d), new T.Vector3(1, 1, 1)));
      part(g0, () => branchC);
    });
    blobs.forEach((b2, bi) => {
      const g0 = weld(new T.IcosahedronGeometry(1, 2)), base = V.length / 3, sd = seedv + bi * 3.7;
      for (let i = 0; i < g0.pos.length; i += 3) {
        let x = g0.pos[i], y = g0.pos[i + 1], z = g0.pos[i + 2]; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
        const n1 = vnoise(x * 1.8 + sd, y * 1.8 + sd * .7, z * 1.8 + sd * 1.3), n2 = vnoise(x * 5 + sd, y * 5 - sd, z * 5), n3 = vnoise(x * 4.2 - sd, y * 4.2 + sd * .3, z * 4.2 + sd);
        const r = .72 + .42 * n1 + .16 * n2 + .08 * n3, wy = b2[1] + y * b2[4] * r;
        V.push(b2[0] + x * b2[3] * r, wy, b2[2] + z * b2[5] * r);
        const t = clamp((wy - lo) / (hi - lo) * .85 + (n2 - .5) * .5 + (n1 - .5) * .25 + (n3 - .5) * .3 + y * .1, 0, 1), c = mix3(dark, light, t);
        Cl.push(c[0], c[1], c[2]);
      }
      g0.idx.forEach(j => Ix.push(base + j));
    });
    return finishTree(V, Cl, Ix);
  }
  function makePine(seedv) {
    const V = [], Cl = [], Ix = [], part = mkPart(V, Cl, Ix), dark = [.015, .075, .035], light = [.07, .27, .1];
    part(new T.CylinderGeometry(.14, .28, 3, 7).translate(0, 1.5, 0), barkCol);
    [[2.3, 2.6, 1.5], [1.95, 2.4, 2.9], [1.6, 2.2, 4.2], [1.25, 2.0, 5.4], [.85, 1.8, 6.5]].forEach(([r, h, y0], k) => {
      const g0 = new T.ConeGeometry(r, h, 11, 2).translate(0, y0 + h / 2, 0), p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), yy = p.getY(i);
        if (Math.hypot(x, z) > .01) { const f = .82 + .36 * vnoise(x * 2.5 + k * 5 + seedv, yy * 2, z * 2.5); p.setX(i, x * f); p.setZ(i, z * f); }
      }
      part(g0, (x, y, z) => { const tt = (y - y0) / h, n = vnoise(x * 3 + seedv, y * 3, z * 3); return mix3(dark, light, clamp(.12 + .4 * tt + (y0 - 1.5) / 6.5 * .35 + (n - .5) * .4, 0, 1)); });
    });
    return finishTree(V, Cl, Ix);
  }
  const NT = 1200, treeMat = std({ vertexColors: true, roughness: .92 });
  addWind(treeMat, 'float hh=max(position.y-2.5,0.);float wv=sin(uTime*1.1+ip.x*.2+ip.z*.17);transformed.x+=wv*hh*hh*.006;transformed.z+=wv*.5*hh*hh*.004;', 'treeWind');
  const oakDark = [.035, .14, .03], oakLight = [.17, .44, .07];
  const oakA = makeOak([[0, 6.2, 0, 2.9, 2.4, 2.9], [1.6, 5.2, .6, 2.1, 1.8, 2.1], [-1.5, 5.4, -.7, 2.2, 1.9, 2.2], [.4, 4.7, -1.6, 1.9, 1.6, 1.9], [-.2, 7.6, .3, 1.9, 1.6, 1.9], [.7, 5.0, 1.7, 1.8, 1.5, 1.8]], 3.6, 1.3, oakDark, oakLight);
  const oakB = makeOak([[0, 6.8, 0, 2.2, 3.0, 2.2], [1.1, 5.2, .3, 1.7, 1.9, 1.7], [-1.0, 5.6, -.4, 1.8, 2.0, 1.8], [0, 8.6, 0, 1.4, 1.7, 1.4], [.2, 4.3, -.9, 1.5, 1.4, 1.5]], 3.2, 7.7, [.03, .13, .04], [.14, .4, .09]);
  const birch = makeOak([[0, 7.2, 0, 1.5, 2.8, 1.5], [.5, 5.6, .2, 1.2, 1.7, 1.2], [-.5, 6.2, -.3, 1.2, 1.9, 1.2], [.1, 8.9, 0, .95, 1.3, .95]], 4.4, 4.2, [.06, .22, .05], [.28, .55, .14], birchBark, [.7, .68, .64], .08, .17);
  const pineGeo = makePine(3.1);
  const mkInst = g0 => { const m = new T.InstancedMesh(g0, treeMat, NT); m.castShadow = true; m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
  const treeM = [mkInst(oakA), mkInst(oakB), mkInst(pineGeo), mkInst(birch)], treeN = [0, 0, 0, 0];
  for (let k = 0; k < 26000 && treeN[0] + treeN[1] + treeN[2] + treeN[3] < NT; k++) {
    const x = -290 + rnd() * 1080, z = -1700 + rnd() * 1290, dr = dRoad(x, z);
    if (dr < (z < ZB - 60 ? 22 : 13) || dStat(x, z) < 12 || (x > SX + 55 && x < SX + 85 && z > ZB - 40 && z < ZB + 5)) continue;
    if (Math.hypot(x - GX, z - GZ) < 30) continue;
    const forest = x < 10 && z < ZB - 40 ? .5 : 0;
    if (Math.sin(x * .03) * Math.cos(z * .025) + rnd() * .8 + forest < .1) continue;
    const y = H(x, z), s = .8 + rnd() * .9, rk = rnd(), kind = rk < .28 ? 2 : rk < .42 ? 3 : rk < .71 ? 0 : 1, n = treeN[kind]++;
    dm.position.set(x, y - .1, z); dm.rotation.set((rnd() - .5) * .08, rnd() * 6.28, (rnd() - .5) * .08);
    dm.scale.set(s * (.9 + rnd() * .25), s * (kind === 2 ? 1 + rnd() * .4 : kind === 3 ? 1 + rnd() * .3 : .9 + rnd() * .35), s * (.9 + rnd() * .25)); dm.updateMatrix();
    treeM[kind].setMatrixAt(n, dm.matrix);
    treePos.push([x, z, .5 * s]);
    const au = (kind === 0 || kind === 1 || kind === 3) && rnd() < .08;   // občas podzimní strom
    tc.setRGB(au ? 1.9 : .85 + rnd() * .4, au ? 1.0 : .88 + rnd() * .3, au ? .5 : .85 + rnd() * .3); treeM[kind].setColorAt(n, tc);
  }
  houseList.forEach(h => { for (let k = 0; k < 2; k++) {   // zahradní stromy za domy
    if (treeN[1] >= NT - 2) break; const ox = (k ? 1 : -1) * (h.hw + 2.5 + rnd() * 2), oz = -(h.hd + 1 + rnd() * 3), c = Math.cos(h.f), sn = Math.sin(h.f), x = h.x + ox * c + oz * sn, z = h.z - ox * sn + oz * c;
    if (dRoad(x, z) < 7) continue; const sc = .5 + rnd() * .3, n = treeN[1]++; dm.position.set(x, H(x, z) - .1, z); dm.rotation.set(0, rnd() * 6.28, 0); dm.scale.set(sc, sc, sc); dm.updateMatrix();
    treeM[1].setMatrixAt(n, dm.matrix); tc.setRGB(.9 + rnd() * .3, .95, .8 + rnd() * .2); treeM[1].setColorAt(n, tc); treePos.push([x, z, .35]); } });
  treeM.forEach((m, i) => { m.count = treeN[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });

  /* ---------- tráva a luční kvítí (kývají se ve větru) ---------- */
  const NG = 24000, tuftG = crossG(.8, .9), tuftM = std({ map: tuftTex, alphaTest: .45, side: T.DoubleSide, roughness: 1 });
  addWind(tuftM, 'float wv=sin(uTime*1.6+ip.x*.35+ip.z*.27)+.5*sin(uTime*2.9+ip.x*.8);transformed.x+=wv*position.y*position.y*.1;transformed.z+=wv*position.y*position.y*.06;', 'tuftWind');
  const tu1 = new T.InstancedMesh(tuftG, tuftM, NG); let gi = 0;
  const notRoad = (x, z) => !(onApron(x, z) || onB(x, z) || distPath(x, z, slips[0]) < 5 || distPath(x, z, slips[1]) < 5 || distPath(x, z, pathA) < 3.8);
  const scatter = () => {
    const r = rnd();
    if (r < .55) { const p = pathAt(rnd() * LA), off = (rnd() < .5 ? -1 : 1) * (4.5 + rnd() * 12); return [p.x - p.tz * off, p.z + p.tx * off]; }
    if (r < .85) return [-200 + 900 * rnd(), ZB + (rnd() < .5 ? -1 : 1) * (6 + rnd() * 14)];
    return [-150 + 800 * rnd(), ZB - 20 - 420 * rnd()];
  };
  for (let k = 0; k < 90000 && gi < NG; k++) {
    const [x, z] = scatter(); if (!notRoad(x, z) || dStat(x, z) < 2) continue;
    const y = H(x, z), s = .7 + rnd() * .9; tc.setRGB(.7 + rnd() * .5, .8 + rnd() * .4, .6 + rnd() * .3);
    dm.position.set(x, y - .02, z); dm.rotation.set(0, rnd() * 3, 0); dm.scale.set(s, s * (.8 + rnd() * .5), s); dm.updateMatrix(); tu1.setMatrixAt(gi, dm.matrix); tu1.setColorAt(gi, tc); gi++;
  }
  tu1.count = gi; tu1.frustumCulled = false; scene.add(tu1);
  { const NF = 7000, fl1 = new T.InstancedMesh(crossG(.28, .55), std({ map: flowTex, alphaTest: .5, side: T.DoubleSide, roughness: 1 }), NF); let f = 0;
    const pal = [[1, 1, 1], [1, .85, .2], [1, .55, .72], [.72, .55, 1], [1, .2, .15], [.95, .95, .7]];
    addWind(fl1.material, 'float wv=sin(uTime*1.9+ip.x*.5+ip.z*.4);transformed.x+=wv*position.y*position.y*.18;', 'flowWind');
    for (let k = 0; k < 40000 && f < NF; k++) {
      const [x, z] = scatter(); if (!notRoad(x, z) || dStat(x, z) < 2 || Math.sin(x * .05 + z * .03) < -.1) continue;
      const c = pal[Math.floor(rnd() * pal.length)], s = .7 + rnd() * .7; tc.setRGB(c[0], c[1], c[2]);
      dm.position.set(x, H(x, z) - .02, z); dm.rotation.set(0, rnd() * 3, 0); dm.scale.set(s, s, s); dm.updateMatrix(); fl1.setMatrixAt(f, dm.matrix); fl1.setColorAt(f, tc); f++;
    }
    fl1.count = f; fl1.frustumCulled = false; scene.add(fl1); }
  buildHouses();
  const bushM = std({ color: 0x1f4a22, roughness: 1 });
  for (let k = 0; k < 4; k++) for (let j = 0; j < 8; j++) { const b = new T.Mesh(crownG, bushM); b.scale.set(3, 2.4, 3); b.position.set(-12 + j * 3.6, HP + 1, ZB + 28 + (j % 2) * 2 + k * .01); b.castShadow = true; scene.add(b); }

  /* ---------- cedule, sloupy, billboard ---------- */
  function signPost(t, x, z, ry, w, h, yTop) {
    const y = H(x, z), b = board(t, w, h); b.position.set(x, y + yTop, z); b.rotation.y = ry;
    const p = new T.Mesh(new T.CylinderGeometry(.06, .06, yTop, 8), std({ color: 0x777c80, metalness: .8, roughness: .4 })); p.position.set(x, y + yTop / 2, z); p.castShadow = true; scene.add(b, p);
  }
  { const p = pathAt(S0 + 6); signPost(label(['VRBČANY'], 512, 160, '#f4f4f4', '#111', 80), p.x - p.tz * 5.5 + 0, p.z + p.tx * 5.5, Math.atan2(-p.tx, -p.tz) + Math.PI, 2.6, .8, 2.4); }
  { const p = pathAt(LA - 75); signPost(label(['KM PRONA', '← státovka'], 512, 256, '#1b4fa3', '#fff', 78), p.x - p.tz * 5.8, p.z + p.tx * 5.8, Math.atan2(-p.tx, -p.tz) + Math.PI, 3.4, 1.7, 3.2); }
  signPost(label(['KM PRONA', '→ 150 m'], 512, 256, '#1b4fa3', '#fff', 78), SX - 150, ZB + 9, -Math.PI / 2, 3.4, 1.7, 3.2);
  const bb = board(label(['KOTLIK', 'kotle • záchody • elektro'], 1024, 400, '#ffd21f', '#17262a', 170), 10, 3.9);
  bb.position.set(100, HP + 6, ZB + 12); bb.rotation.y = -Math.PI / 2; scene.add(bb);
  [-5.5, 5.5].forEach(o => { const p = new T.Mesh(new T.CylinderGeometry(.15, .15, 6, 8), std({ color: 0x555555 })); p.position.set(100 + .1, HP + 3, ZB + 12 + o); scene.add(p); });
  const wires = [], poleM = std({ color: 0x4a3a2c, roughness: 1 });
  for (let x = 20; x < 650; x += 50) {
    const p = new T.Mesh(new T.CylinderGeometry(.13, .17, 9, 7), poleM); p.position.set(x, HP + 4.5, ZB + 9); p.castShadow = true; scene.add(p);
    const a = new T.Mesh(new T.BoxGeometry(.2, .2, 3), poleM); a.position.set(x, HP + 8.6, ZB + 9); scene.add(a);
    for (const o of [-1.3, 0, 1.3]) for (let s = 0; s < 8; s++) {
      const f = k => { const t = k / 8; return [x + 50 * t, HP + 8.5 - Math.sin(Math.PI * t) * 1.3, ZB + 9 + o]; };
      wires.push(...f(s), ...f(s + 1));
    }
  }
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); scene.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x0a0a0a })));

  /* ---------- benzinka KM Prona (podle leteckého snímku) ---------- */
  const white = std({ color: 0xe9edf2, roughness: .6 }), blue = std({ color: 0x1c3f86, roughness: .5, metalness: .2 }), glow = std({ color: 0xfff1d0, emissive: 0xffe2a8, emissiveIntensity: 0 }); lit.push({ m: glow, k: 1.5 });
  const put = (m, e, n, y) => { const w = at(e, n); m.position.set(w[0], HP + y, w[1]); m.castShadow = true; scene.add(m); return m; };
  const box = (w, h, d, mat, e, n, y) => put(new T.Mesh(new T.BoxGeometry(w, h, d), mat), e, n, y);
  const wall = std({ color: 0xaeb8c0, roughness: .85 }); box(16.5, 4.6, 11, wall, -3.7, 33.5, 2.3); box(16.8, .3, 11.3, std({ color: 0x4b5258, roughness: .9 }), -3.7, 33.5, 4.75);
  for (const [w, d, e, n] of [[17.4, .5, -3.7, 28], [17.4, .5, -3.7, 39], [.5, 11.5, 5, 33.5], [.5, 11.5, -12.4, 33.5]]) box(w, .7, d, blue, e, n, 4.9);
  const shopWin = new T.Mesh(new T.PlaneGeometry(12, 2.2), std({ color: 0x1c2a34, roughness: .2, metalness: .4, emissive: 0xffb85c, emissiveIntensity: 0 })); lit.push({ m: shopWin.material, k: 2.4 }); put(shopWin, -3.7, 27.9, 2.3); shopWin.castShadow = false;
  const shopSign = board(label(['KM PRONA'], 1024, 160, '#1c3f86', '#fff', 110), 9, 1.4); put(shopSign, -3.7, 27.8, 4.1);
  box(9, 3.4, 6, std({ color: 0x6b7a8c, roughness: .8 }), -30.5, 30, 1.7); box(9.4, .3, 6.4, std({ color: 0x3c4a60 }), -30.5, 30, 3.5);
  function canopy(e, n, w, d) {
    box(w, .6, d, white, e, n, 5.6);
    const sp = new T.Mesh(new T.PlaneGeometry(w - 1, d - 1), std({ map: solar, roughness: .25, metalness: .6, envMap: envTex })); sp.rotation.x = -Math.PI / 2; put(sp, e, n, 5.92); sp.castShadow = false;
    const un = new T.Mesh(new T.PlaneGeometry(w - .6, d - .6), glow); un.rotation.x = Math.PI / 2; put(un, e, n, 5.28); un.castShadow = false;
    for (const [px, pz] of [[-w / 2 + .5, -d / 2 + .5], [w / 2 - .5, -d / 2 + .5], [-w / 2 + .5, d / 2 - .5], [w / 2 - .5, d / 2 - .5]]) box(.5, 5.4, .5, white, e + px, n + pz, 2.7);
    for (const px of [-w / 4, w / 4]) {
      box(2, .3, 6, std({ color: 0xaaaaa4 }), e + px, n, .15); box(.9, 2.2, .8, std({ color: 0xd8372b, roughness: .4 }), e + px, n, 1.3);
      const sc = new T.Mesh(new T.PlaneGeometry(.55, .5), std({ color: 0x1c2a34, emissive: 0xffb85c, emissiveIntensity: 0 })); lit.push({ m: sc.material, k: 2.4 }); put(sc, e + px, n - .41, 1.8); sc.castShadow = false;
    }
    const L = new T.PointLight(0xffd9a0, 0, 42, 1.6); const wp = at(e, n); L.position.set(wp[0], HP + 5, wp[1]); scene.add(L); lit.push({ m: L, k: 5 });
  }
  canopy(17, 38, 10, 10); canopy(16, 27, 9, 9);
  put(board(label(['KM PRONA'], 1024, 160, '#1c3f86', '#fff', 110), 8, 1), 16, 22.4, 5.4).castShadow = false;
  box(.35, 12, .35, white, -50, 12, 6); { const ps = board(label(['KM PRONA', 'Nafta 36,90'], 512, 320, '#1c3f86', '#ffd21f', 100), 3.4, 2.1, true); put(ps, -50, 12, 11.5); }
  box(.08, 2.4, .08, white, -19.5, 19, 1.2); put(board(label(['P'], 256, 256, '#1b4fa3', '#fff', 200), .9, .9), -19.5, 19, 2.55);
  const lineM = new T.MeshBasicMaterial({ color: 0xf2f2f2 });
  for (const e of [-24, -20.5, -19, -16, -14.5, -11.5, -10.5, -7.5]) { const l = new T.Mesh(new T.BoxGeometry(.1, .02, 5.2), lineM); put(l, e, 21.5, .09); l.castShadow = false; }
  const bayG = new T.Group(); { const w = at(-17.5, 21.5); bayG.position.set(w[0], HP + .11, w[1]); } scene.add(bayG);
  const bayPl = new T.Mesh(new T.PlaneGeometry(3, 5.2), new T.MeshBasicMaterial({ color: 0x6ff09a, transparent: true, opacity: .3, depthWrite: false })); bayPl.rotation.x = -Math.PI / 2; bayG.add(bayPl);
  for (const [e, n, s] of [[-32, 14, 1.5], [-28, 15.5, 1.3], [-9, 15, 1.4], [-4, 16.5, 1.6], [-22, 12.5, 1.2], [30, 13, 1.5]]) { const b = new T.Mesh(crownG, bushM); b.scale.set(s, s * .9, s); put(b, e, n, s * .8); }
  for (const e of [-45, -20, 5, 30, 45]) { box(.2, 8, .2, std({ color: 0x777c80 }), e, 18.5, 4); const h = box(1.2, .25, .5, lampMat, e, 18.5, 8.1); h.castShadow = false; }
  (() => {
    const g = new T.Group(); const w = at(68, 12); g.position.set(w[0], HP, w[1]); g.rotation.y = .6;
    const cab = new T.Mesh(new T.BoxGeometry(2.4, 2.8, 2.2), std({ color: 0x244d96, roughness: .5 })); cab.position.set(0, 1.9, 0);
    const tr = new T.Mesh(new T.BoxGeometry(2.5, 2.4, 11), std({ color: 0x9a7b4f, roughness: .9 })); tr.position.set(0, 1.9, 6.8);
    [cab, tr].forEach(o => { o.castShadow = true; g.add(o); }); scene.add(g);
  })();

  /* ---------- auto: Škoda Octavia I Combi v reálných rozměrech (4,51 × 1,73 × 1,43 m, rozvor 2,51 m) ---------- */
  // model: délka = osa X (předek +X), výška = Y, šířka = Z (pravá strana +Z); celý model se otočí, aby předek mířil do -Z
  const baseBody = new T.MeshPhysicalMaterial({ color: 0xbfc4c8, metalness: .85, roughness: .3, clearcoat: 1, clearcoatRoughness: .1, envMap: envTex });
  const glassMat = new T.MeshPhysicalMaterial({ color: 0x07090b, metalness: .9, roughness: .05, envMap: envTex });
  const rimMat = new T.MeshStandardMaterial({ color: 0xc9ced2, metalness: 1, roughness: .25, envMap: envTex });
  const chrome = new T.MeshStandardMaterial({ color: 0xe4e8eb, metalness: 1, roughness: .15, envMap: envTex }); carEnv.push(baseBody, glassMat, rimMat, chrome);
  const trim = std({ color: 0x25282b, roughness: .65, metalness: .2 }), black = std({ color: 0x090a0b, roughness: .75 }), tireM = std({ color: 0x131415, roughness: .9 });
  const smoothGeo = g0 => {
    const p = g0.attributes.position, map = new Map(), pos = [], idx = [];
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000); let j = map.get(k);
      if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j);
    }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
  };
  const GEO = {};
  (() => {
    const mk = (pts, depth, bevel, arcs) => {
      const s = new T.Shape(); arcs ? arcs(s) : pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath();
      const g0 = new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 4, curveSegments: 32 });
      g0.translate(0, 0, -depth / 2); const p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); let z = p.getZ(i); z *= 1 - (x > 0 ? .3 : .16) * Math.pow(sm(.4, 1, Math.abs(x) / 2.3), 1.4); z *= 1 - .1 * sm(1, 1.46, y); p.setZ(i, z); }
      return smoothGeo(g0);
    };
    GEO.body = mk(null, 1.5, .1, s => { s.moveTo(-2.22, .3); s.absarc(-1.25, .3, .42, Math.PI, 0, true); s.absarc(1.25, .3, .42, Math.PI, 0, true); [[2.22, .3], [2.255, .5], [2.25, .66], [2.17, .8], [1.5, .9], [.95, .96], [.62, 1], [-2.2, 1], [-2.25, .8]].forEach(p => s.lineTo(p[0], p[1])); });
    GEO.cabin = mk([[-2.15, 1], [.62, 1], [.02, 1.43], [-1.98, 1.46]], 1.5, .04);
    GEO.glass = [[[-.15, 1.06], [.5, 1.06], [.06, 1.37], [-.15, 1.37]], [[-1.05, 1.06], [-.3, 1.06], [-.3, 1.38], [-1.05, 1.4]], [[-2, 1.06], [-1.2, 1.06], [-1.2, 1.41], [-1.88, 1.41]]].map(p => mk(p, 1.64, 0));
    const pl = (w, h, nx, ny, mx, my) => { const g0 = new T.PlaneGeometry(w, h); g0.rotateY(Math.PI / 2); g0.rotateZ(Math.atan2(ny, nx)); g0.translate(mx + nx * .012, my + ny * .012, 0); return g0; };
    GEO.ws = pl(1.3, .746, .577, .817, .32, 1.215); GEO.rw = pl(1.3, .49, -.939, .347, -2.065, 1.23);
    GEO.tire = new T.LatheGeometry([[.2, -.11], [.29, -.11], [.325, -.08], [.335, 0], [.325, .08], [.29, .11], [.2, .11]].map(p => new T.Vector2(p[0], p[1])), 40).rotateX(Math.PI / 2);
    GEO.rim = new T.CylinderGeometry(.21, .21, .2, 32).rotateX(Math.PI / 2); GEO.disc = new T.CylinderGeometry(.17, .17, .02, 32).rotateX(Math.PI / 2); GEO.hub = new T.CylinderGeometry(.05, .05, .02, 18).rotateX(Math.PI / 2);
    GEO.spoke = new T.BoxGeometry(.4, .055, .03); GEO.hs = new T.CylinderGeometry(.43, .43, 1.3, 24).rotateX(Math.PI / 2);
  })();
  const plateM = new T.MeshStandardMaterial({ map: tex(cvs(256, 56, (g0, w, h) => { g0.fillStyle = '#f2f2ee'; g0.fillRect(0, 0, w, h); g0.fillStyle = '#1b4fa3'; g0.fillRect(0, 0, 22, h); g0.fillStyle = '#111'; g0.font = 'bold 40px Arial'; g0.textAlign = 'center'; g0.fillText('KOTEL', w / 2 + 10, 42); })), roughness: .4 });
  const rustTex = tex(cvs(256, 256, g0 => { for (let i = 0; i < 140; i++) { const x = 128 + (rnd() - .5) * 180, y = 128 + (rnd() - .5) * 180, r = 3 + rnd() * 18; g0.fillStyle = `rgba(${120 + rnd() * 50 | 0},${50 + rnd() * 30 | 0},18,${.35 + rnd() * .5})`; g0.beginPath(); g0.arc(x, y, r, 0, 7); g0.fill(); } }));
  const rustM = new T.MeshStandardMaterial({ map: rustTex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const woltT = new T.MeshStandardMaterial({ map: tex(cvs(256, 80, (g0, w, h) => { g0.fillStyle = '#19a7e0'; g0.fillRect(0, 0, w, h); g0.fillStyle = '#fff'; g0.font = 'italic bold 58px Arial'; g0.textAlign = 'center'; g0.fillText('Wolt', w / 2, 60); })), roughness: .5 }), woltP = std({ color: 0x19a7e0, roughness: .5 });

  function buildCar(color, o = {}) {
    const car = new T.Group(), rig = new T.Group(), model = new T.Group(), detail = o.detail !== false;
    model.rotation.y = Math.PI / 2; rig.add(model); car.add(rig); scene.add(car);
    const bodyMat = baseBody.clone(); bodyMat.color.set(color); carEnv.push(bodyMat);
    const gm = o.interior ? glassMat.clone() : glassMat; if (o.interior) carEnv.push(gm);
    const mesh = (g0, mat) => { const m = new T.Mesh(g0, mat); m.castShadow = true; model.add(m); return m; };
    const bx = (w, h, d, x, y, z, mat = trim) => { const m = mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
    mesh(GEO.body, bodyMat); const cabinM = mesh(GEO.cabin, bodyMat); GEO.glass.forEach(g0 => mesh(g0, gm)); mesh(GEO.ws, gm).castShadow = false; mesh(GEO.rw, gm).castShadow = false;
    bx(3.7, .12, 1.78, -.05, .42, 0); bx(3.4, .07, 1.74, -.1, .66, 0); bx(.1, .14, .95, 2.24, .4, 0, black); bx(.12, .16, 1.15, -2.3, .42, 0); bx(.06, .18, .62, 2.3, .7, 0, black);
    const tail = std({ color: 0xa01610, emissive: 0xff1a0e, emissiveIntensity: .35, roughness: .3 }), indL = std({ color: 0xff9a1a, emissive: 0xff7a00, emissiveIntensity: 0, roughness: .3 }), indR = indL.clone();
    for (const s of [-1, 1]) {
      const hl = bx(.1, .22, .34, 2.2, .84, s * .46, lampMat); hl.rotation.y = -s * .45;
      bx(.07, .07, .16, 2.24, .67, s * .62, s < 0 ? indL : indR).rotation.y = -s * .6;
      bx(.09, .34, .26, -2.29, .93, s * .6, tail).rotation.y = s * .2; bx(.08, .09, .24, -2.3, .72, s * .6, s < 0 ? indL : indR).rotation.y = s * .2;
      if (detail) { bx(.06, .09, .16, -2.3, .46, s * .66, std({ color: 0xb01c14, roughness: .3 })); bx(.06, .08, .12, 2.25, .4, s * .56, lampMat); }
      bx(2.3, .05, .06, -.85, 1.5, s * .62);
      const mi = mesh(new T.SphereGeometry(.1, 14, 10), bodyMat); mi.scale.set(.8, .9, 1.25); mi.position.set(.55, 1.13, s * .98);
      if (detail) {
        bx(.08, .05, .08, .15, 1.47, s * .62); bx(.08, .05, .08, -1.8, 1.47, s * .62); bx(.16, .035, .03, -.05, .98, s * .858, chrome); bx(.16, .035, .03, -.95, .98, s * .858, chrome);
        for (const dx of [.55, -.45, -1.4]) bx(.012, .62, .012, dx, .83, s * .852, black);
        bx(2.6, .018, .018, -.8, 1.06, s * .83, chrome);   // chromový lem oken
      }
    }
    if (detail) {
      bx(.05, .22, .7, 2.28, .7, 0, chrome); bx(.04, .22, .64, 2.31, .7, 0, black);
      bx(.03, .025, .85, 2.29, .45, 0, chrome); bx(.03, .025, .85, 2.29, .37, 0, chrome);   // chromové lamely v dolním nasávání
      const b1 = mesh(new T.CylinderGeometry(.055, .055, .03, 24).rotateZ(Math.PI / 2), chrome); b1.position.set(2.33, .8, 0);
      const b2 = mesh(new T.CylinderGeometry(.04, .04, .035, 24).rotateZ(Math.PI / 2), std({ color: 0x1c7a3a, roughness: .4 })); b2.position.set(2.335, .8, 0);
      bx(.34, .05, 1.22, -2.03, 1.5, 0, bodyMat); bx(.03, .03, .9, -2.2, 1.49, 0, tail); bx(.02, .02, .34, -2.11, 1.1, .12, black);
      bx(.02, .02, .62, .58, 1.02, .28, black).rotation.y = .1; bx(.02, .02, .55, .58, 1.02, -.3, black).rotation.y = -.1;   // stěrače
      bx(.04, .16, .64, -2.33, .6, 0, black);
      const ant = mesh(new T.CylinderGeometry(.008, .01, .55, 6), black); ant.position.set(-1.55, 1.75, .45); ant.rotation.z = .45;
      const hook = mesh(new T.CylinderGeometry(.03, .03, .3, 8).rotateZ(Math.PI / 2), black); hook.position.set(-2.45, .36, .12); const ball = mesh(new T.SphereGeometry(.055, 12, 8), black); ball.position.set(-2.62, .36, .12);
      const ex = mesh(new T.CylinderGeometry(.045, .045, .14, 14).rotateZ(Math.PI / 2), chrome); ex.position.set(-2.36, .33, -.48);
    }
    const pr = new T.Mesh(new T.PlaneGeometry(.56, .12), plateM); pr.rotation.y = -Math.PI / 2; pr.position.set(-2.345, .6, 0); model.add(pr);
    const pf = new T.Mesh(new T.PlaneGeometry(.56, .12), plateM); pf.rotation.y = Math.PI / 2; pf.position.set(2.34, .46, 0); model.add(pf);
    if (o.rust !== false) [[-2.352, .66, -.36, -Math.PI / 2, .6], [-2.352, .5, .4, -Math.PI / 2, .5], [-1.5, .55, .862, 0, .5], [-1.5, .55, -.862, Math.PI, .5], [1.6, .5, .862, 0, .35], [-.3, .45, -.862, Math.PI, .4]].forEach(([x, y, z, ry, s]) => { const m = new T.Mesh(new T.PlaneGeometry(s, s), rustM); m.position.set(x, y, z); m.rotation.y = ry; model.add(m); });
    const woltBox = new T.Mesh(new T.BoxGeometry(.55, .32, 1.05), [woltT, woltT, woltP, woltP, woltP, woltP]); woltBox.position.set(-.7, 1.67, 0); woltBox.castShadow = true; woltBox.visible = !!o.wolt; model.add(woltBox);
    const wheels = [];
    for (const [wx, wz] of [[1.25, .8], [1.25, -.8], [-1.25, .8], [-1.25, -.8]]) {
      const w = new T.Group(), s = Math.sign(wz); w.position.set(wx, .32, wz); w.rotation.order = 'YZX'; model.add(w);
      const tire = new T.Mesh(GEO.tire, tireM); tire.castShadow = true; w.add(tire, new T.Mesh(GEO.rim, std({ color: 0x2a2c2e, metalness: .6, roughness: .4 })));
      if (detail) {
        const disc = new T.Mesh(GEO.disc, std({ color: 0x555a5e, metalness: .9, roughness: .5 })); disc.position.z = -s * .05; const hub = new T.Mesh(GEO.hub, chrome); hub.position.z = s * .105; w.add(disc, hub);
        for (let k = 0; k < 5; k++) { const sp = new T.Mesh(GEO.spoke, rimMat); sp.rotation.z = k * Math.PI / 5; sp.position.z = s * .09; w.add(sp); }
      }
      wheels.push({ g: w, front: wx > 0 });
      const hs = new T.Mesh(GEO.hs, black); hs.position.set(wx, .32, 0); hs.scale.set(.96, .96, 1); model.add(hs);
    }

    /* --- interiér a spící Kotlik (jen hráčovo auto; zobrazí se až při spaní, kdy se sundá střecha a sklo zprůhlední) --- */
    let sleepSet = null, dome = null, headRef = null;
    if (o.interior) {
      sleepSet = new T.Group(); sleepSet.visible = false; model.add(sleepSet);
      const sm2 = (c, r = .8) => std({ color: c, roughness: r }), B = (w, h, d) => new T.BoxGeometry(w, h, d);
      const add = (g0, mat, x, y, z, rx = 0, ry = 0, rz = 0, par = sleepSet) => { const m = new T.Mesh(g0, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; par.add(m); return m; };
      const dark = sm2(0x1c1d20), seatM = sm2(0x2b2d31, .9), skin = sm2(0xe3b393, .55), jacket = sm2(0x2f4f80, .85), pants = sm2(0x2a2d34), cap = sm2(0xd9892b, .9), cuff = sm2(0xb36f1c, .9);
      add(B(2.5, .012, 1.6), dark, -.85, 1.006, 0);                    // tmavá podlaha kabiny (zakrývá lakovaný plech)
      add(B(.28, .12, 1.5), dark, .5, 1.06, 0);                        // palubní deska
      add(B(.5, .14, .5), seatM, .3, 1.06, -.45); add(B(.1, .75, .5), seatM, .02, .86, -.45, 0, 0, .4);   // sedadlo řidiče
      add(B(.5, .14, .5), seatM, .3, 1.06, .45); add(B(.1, .75, .5), seatM, .02, .86, .45, 0, 0, .25);    // spolujezdec
      add(B(.55, .14, 1.4), seatM, -.9, 1.06, 0); add(B(.12, .6, 1.4), seatM, -1.2, 1.28, 0, 0, 0, .15);  // zadní lavice
      add(new T.TorusGeometry(.17, .022, 8, 24), dark, .4, 1.13, -.45, 0, Math.PI / 2, -.5);               // volant
      add(B(.24, .66, .46), jacket, .1, .84, -.45, 0, 0, .4);                                              // trup, opřený v sedadle
      add(B(.55, .16, .34), pants, .53, 1.12, -.45);                                                       // stehna
      add(B(.1, .42, .12), jacket, .06, .92, -.73, 0, 0, .4); add(B(.1, .42, .12), jacket, .06, .92, -.17, 0, 0, .4);   // paže
      add(B(.36, .11, .15), jacket, .24, 1.05, -.45, 0, 0, .3);                                            // zkřížené předloktí
      add(B(.09, .08, .09), skin, .36, 1.07, -.55); add(B(.09, .08, .09), skin, .36, 1.07, -.35);          // ruce
      const head = new T.Group(); head.position.set(-.02, 1.22, -.45); head.rotation.set(.15, 0, .3); sleepSet.add(head); headRef = head;
      const hd = add(new T.SphereGeometry(1, 20, 16), skin, 0, 0, 0, 0, 0, 0, head); hd.scale.set(.115, .135, .105);
      add(new T.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * .55), cap, 0, .035, 0, 0, 0, 0, head).scale.set(.128, .125, .118);   // čepice
      add(new T.CylinderGeometry(.128, .128, .05, 18), cuff, 0, .045, 0, 0, 0, 0, head).scale.set(1, 1, .93);
      for (const s of [-1, 1]) { add(B(.01, .012, .04), dark, .106, .0, s * .04, 0, 0, 0, head); add(B(.012, .01, .05), sm2(0x3a2a1c), .108, .035, s * .04, 0, 0, 0, head); add(new T.SphereGeometry(.028, 8, 8), skin, 0, -.01, s * .108, 0, 0, 0, head); }   // zavřené oči, obočí, uši
      add(new T.SphereGeometry(.024, 8, 8), skin, .112, -.025, 0, 0, 0, 0, head); add(B(.01, .02, .05), sm2(0x5a2a2a), .1, -.065, 0, 0, 0, 0, head);   // nos, pootevřená pusa
      add(B(.012, .06, .1), sm2(0x9c7a64, 1), .098, -.085, 0, 0, 0, 0, head);                                // strniště
      // střecha, sloupky: kabina se při spaní schová a sklo zprůhlední, takže je dovnitř vidět
      add(B(2.0, .05, 1.56), bodyMat, -.98, 1.445, 0);
      for (const s of [-1, 1]) { add(B(.05, .76, .06), bodyMat, .32, 1.215, s * .74, 0, 0, .949); add(B(.1, .4, .1), bodyMat, -.225, 1.22, s * .78); add(B(.1, .4, .1), bodyMat, -1.125, 1.22, s * .78); }
      dome = new T.PointLight(0xffe0b0, 0, 4.5, 1.6); dome.position.set(-.4, 1.3, 0); model.add(dome); lit.push({ m: dome, k: 2.4 });
    }
    return { car, rig, model, bodyMat, tail, indL, indR, wheels, woltBox, cabinM, sleepSet, gm, dome, headRef };
  }
  const P = buildCar(0xbfc4c8, { interior: true }), car = P.car, rig = P.rig, wheels = P.wheels, tail = P.tail, indL = P.indL, indR = P.indR;
  // světlomety (v mlze a v noci)
  const hlights = [-.58, .58].map(s => { const l = new T.SpotLight(0xfff0d0, 0, 75, .55, .6, 1.4), t = new T.Object3D(); l.position.set(s, .85, -2.2); t.position.set(s * .8, .3, -26); car.add(l, t); l.target = t; return l; });
  function applySkin(s) { const w = s === 'wolt'; P.bodyMat.color.set(w ? 0x1fa6e4 : 0xbfc4c8); P.bodyMat.metalness = w ? .55 : .85; P.woltBox.visible = w; }
  function pose(c, x, z, psi) {
    const fx = -Math.sin(psi), fz = -Math.cos(psi), hF = ground(x + fx * 2.3, z + fz * 2.3), hR = ground(x - fx * 2.3, z - fz * 2.3), hL = ground(x + fz * .9, z - fx * .9), hRt = ground(x - fz * .9, z + fx * .9);
    c.car.position.set(x, (hF + hR) / 2, z); c.car.rotation.set(Math.atan((hF - hR) / 4.6), psi, -Math.atan((hL - hRt) / 1.8), 'YXZ');
  }
  const circ = (x, z, psi) => [-1.5, 0, 1.5].map(o => [x - Math.sin(psi) * o, z - Math.cos(psi) * o]);
  const hit = (a, b) => { for (const p of a) for (const q of b) { const dx = p[0] - q[0], dz = p[1] - q[1]; if (dx * dx + dz * dz < 3.6) return [dx, dz]; } return null; };
  const parked = [[-22, 0xe9e9e9], [-13, 0xb8bcc0], [-9, 0x7a1f1f]].map(([e, col]) => { const c = buildCar(col, { detail: false, rust: false }), w = at(e, 21.5); pose(c, w[0], w[1], 0); return { circ: circ(w[0], w[1], 0) }; });
  const npcs = [[0xb02a2a, 'A'], [0x2d4f9e, 'B'], [0xe6e6e6, 'A'], [0x2a2d30, 'B'], [0x19a7e0, 'B', true], [0x4b7a4b, 'A']].map(([col, lane, w]) => {
    const n = { c: buildCar(col, { detail: false, rust: false, wolt: w }), lane, on: false, x: 0, z: 0, psi: 0, v: 0, wh: 0, s: 0 }; n.c.car.visible = false; return n;
  });

  /* ---------- kouř, rez a "Z" nad spícím Kotlikem ---------- */
  const puffTex = tex(cvs(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }));
  const puffs = []; for (let i = 0; i < 30; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { life: 0, vy: 0 }; scene.add(s); puffs.push(s); }
  let pi = 0; const tmpV = new T.Vector3();
  function puff(rust) {
    const s = puffs[pi++ % puffs.length]; P.model.localToWorld(tmpV.set(-2.45, .35, -.48)); s.position.copy(tmpV);
    s.material.color.set(rust ? 0x9a4a22 : 0x77797c); s.userData.life = 1; s.userData.vy = rust ? -.4 : .9; s.scale.setScalar(.3);
  }
  const zTex = tex(cvs(64, 64, g => { g.font = 'bold 54px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = '#0b1a1f'; g.strokeText('Z', 32, 34); g.fillStyle = '#fff'; g.fillText('Z', 32, 34); }));
  const zzz = [0, 1, 2].map(() => { const s = new T.Sprite(new T.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false, opacity: 0, fog: false })); scene.add(s); return s; });

  /* ---------- stav hry ---------- */
  const FUEL = 100;   // normální nádrž v %
  const keys = { gas: 0, brake: 0, left: 0, right: 0, tap: 0 }; let st, skin = saved.skin === 'wolt' ? 'wolt' : 'classic', last = 0, vis = true, camMode = 0, frame = 0, lastSl = false;
  const look = new T.Vector3(), cpos = new T.Vector3(); let camInit = false;
  function reset() {
    const p = pathAt(0), r = [-p.tz, p.tx];
    st = { mode: 'idle', x: p.x + r[0] * 1.75, z: p.z + r[1] * 1.75, psi: Math.atan2(-p.tx, -p.tz), v: 0, s: 0, fuel: FUEL, time: 0, t: 0, blink: false, blinkOn: false, sig: false, penalty: 0, steer: 0, delta: 0, revT: 0, sleep: 0, wheel: 0, rust: false, tip: '', tipT: 0, sleepT: 0, done: 0, B: false, bumpT: 0, tA: 3, tB: 2, wrong: false, money: 0, shift: 540, hasBag: false, hint: '', stopT: 0, blinkPrev: false };
    JOB.cur = null; JOB.next = 5; JOB.offers = [makeOffer(), makeOffer()]; JOB.offerT = 30; marker.visible = false; char.visible = false; fs.phase = 0;
    npcs.forEach(n => { n.on = false; n.c.car.visible = false; });
    timeApply(); sleepBox.classList.remove('on'); camInit = false; applySkin(skin);
  }
  function end(title, text) { st.mode = 'over'; st.v = 0; say(title, text, 'Zkusit znovu'); }
  function tip(s, t) { st.tip = s; st.tipT = t; }
  function spawn(lane) {
    const n = npcs.find(q => !q.on && q.lane === lane); if (!n) return;
    n.on = true; n.v = 15 + Math.random() * 7; n.wh = 0;
    if (lane === 'A') n.s = Math.min(st.s + 240, LA - 12); else { n.x = Math.min((st.B ? st.x : 60) + 260, 690); n.psi = Math.PI / 2; }
    n.c.car.visible = true;
  }


  /* ==================== NOVÉ: postava, vystupování, zakázky, počasí, zvuk, mobil ==================== */
  const act = { exit: 0, fuel: 0 }, joy = { x: 0, y: 0, on: false };
  let gmode = 'job';
  const fs = { x: 0, y: 0, z: 0, yaw: 0, camYaw: 0, phase: 0, moving: 0, stepN: 0 };
  const JOB = { cur: null, next: 4 };
  const PICK = at(-3.7, 25.5), PUMPS = [at(14.5, 38), at(19.5, 38), at(13.75, 27), at(18.25, 27)];
  const nearPump = (x, z) => PUMPS.some(p => Math.hypot(x - p[0], z - p[1]) < 6.5);
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

  /* ---------- styly pro nové prvky (panel zakázek, dotykové ovládání) ---------- */
  { const sty = document.createElement('style'); sty.textContent = `
#g-job{position:absolute;left:12px;top:78px;z-index:11;min-width:200px;max-width:min(300px,46%);padding:.5em .8em;border-radius:10px;background:rgba(16,18,20,.82);border:1px solid #4a5055;color:#e8e2d3;font:600 clamp(.7rem,1.5vw,.9rem) Barlow,sans-serif;pointer-events:none;display:none}
#g-job .gj-top{display:flex;justify-content:space-between;gap:1em;margin-bottom:.25em}#g-job #gj-money{color:#ffd21f;font-size:1.25em}
#g-job #gj-title{line-height:1.25;margin-bottom:.3em}#g-job .gj-row{display:flex;align-items:center;gap:.7em}
#g-job #gj-arr{display:inline-block;font-size:1.6em;color:#ffd21f;line-height:1;transition:transform .1s}
#g-job .gj-bar{height:5px;margin-top:.4em;background:#000;border-radius:5px;overflow:hidden}#g-job .gj-bar i{display:block;height:100%;width:0;background:#8fe36d}
#g-touch{position:absolute;inset:0;z-index:12;pointer-events:none;display:none;user-select:none;-webkit-user-select:none;touch-action:none}
#g-touch.on{display:block}
#g-touch[data-m=foot] .gt-drive,#g-touch[data-m=drive] .gt-foot{display:none}
#g-touch .gt{position:absolute;display:flex;gap:1.6vmin;align-items:flex-end}
#g-touch .gt-L{left:2.5%;bottom:4%}#g-touch .gt-R{right:2.5%;bottom:4%}#g-touch .gt-M{left:50%;bottom:3%;transform:translateX(-50%)}
#g-touch button{pointer-events:auto;touch-action:none;width:clamp(48px,10vmin,88px);height:clamp(48px,10vmin,88px);border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(20,22,24,.55);color:#fff;font:700 clamp(.65rem,1.8vmin,1rem) Barlow,sans-serif;text-transform:uppercase;backdrop-filter:blur(3px)}
#g-touch button.big{width:clamp(64px,14vmin,118px);height:clamp(64px,14vmin,118px);background:rgba(60,160,70,.5)}
#g-touch button.dn{background:rgba(255,210,31,.75);color:#111}
#g-touch .gt-M button{width:auto;height:clamp(34px,7vmin,54px);border-radius:999px;padding:0 1em}
#gt-joy{pointer-events:auto;touch-action:none;position:relative;width:clamp(100px,22vmin,170px);height:clamp(100px,22vmin,170px);border-radius:50%;background:rgba(20,22,24,.45);border:2px solid rgba(255,255,255,.3)}
#gt-joy i{position:absolute;left:50%;top:50%;width:42%;height:42%;margin:-21% 0 0 -21%;border-radius:50%;background:rgba(255,255,255,.55)}`;
    document.head.appendChild(sty); }

  /* ---------- postava Kotlika (chodí, běhá, nese jídlo) ---------- */
  const char = new T.Group(); char.visible = false; scene.add(char);
  let legL, legR, armL, armR;
  (() => {
    const skinM = std({ color: 0xe3b393, roughness: .6 }), jacketM = std({ color: 0x2f4f80, roughness: .85 }), pantsM = std({ color: 0x2a2d34, roughness: .9 }), capM = std({ color: 0xd9892b, roughness: .9 }), shoeM = std({ color: 0x15161a, roughness: .8 }), darkM = std({ color: 0x1c1d20 });
    const part = (g0, m, x, y, z, par = char) => { const o = new T.Mesh(g0, m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
    part(new T.BoxGeometry(.4, .58, .22), jacketM, 0, 1.12, 0); part(new T.BoxGeometry(.42, .14, .24), pantsM, 0, .8, 0);
    part(new T.SphereGeometry(.115, 16, 12), skinM, 0, 1.56, 0).scale.set(1, 1.15, 1);
    part(new T.SphereGeometry(.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * .55), capM, 0, 1.6, 0);
    for (const s of [-1, 1]) part(new T.BoxGeometry(.03, .02, .01), darkM, s * .045, 1.58, -.108);
    part(new T.SphereGeometry(.02, 8, 8), skinM, 0, 1.54, -.116);
    const limb = (g0, m, x, y, len) => { const gr = new T.Group(); gr.position.set(x, y, 0); char.add(gr); const o = new T.Mesh(g0, m); o.position.y = -len / 2; o.castShadow = true; gr.add(o); return gr; };
    legL = limb(new T.BoxGeometry(.16, .78, .18), pantsM, -.11, .78, .78); legR = limb(new T.BoxGeometry(.16, .78, .18), pantsM, .11, .78, .78);
    for (const l of [legL, legR]) part(new T.BoxGeometry(.17, .08, .27), shoeM, 0, -.76, -.05, l);
    armL = limb(new T.BoxGeometry(.12, .55, .14), jacketM, -.27, 1.38, .55); armR = limb(new T.BoxGeometry(.12, .55, .14), jacketM, .27, 1.38, .55);
    for (const a of [armL, armR]) part(new T.BoxGeometry(.1, .09, .1), skinM, 0, -.58, 0, a);
    char.bag = part(new T.BoxGeometry(.34, .34, .34), std({ color: 0x19a7e0, roughness: .5 }), .3, .98, -.2); char.bag.visible = false;
  })();

  /* ---------- kolize chůze: domy, auta, stromy, budovy ---------- */
  const AABB = [[...at(-3.7, 33.5), 8.4, 5.6], [...at(-30.5, 30), 4.7, 3.1]];
  function collideFoot() {
    const R = .4;
    const circle = (cx, cz, r) => { const dx = fs.x - cx, dz = fs.z - cz, d2 = dx * dx + dz * dz, rr = r + R; if (d2 < rr * rr) { const d = Math.sqrt(d2) || .01; fs.x = cx + dx / d * rr; fs.z = cz + dz / d * rr; } };
    for (const h of houseList) {
      const dx = fs.x - h.x, dz = fs.z - h.z; if (dx * dx + dz * dz > h.r2) continue;
      const c = Math.cos(h.f), s = Math.sin(h.f); let lx = dx * c - dz * s, lz = dx * s + dz * c; const hw = h.hw + R, hd = h.hd + R, ox = lx - h.cx;
      if (Math.abs(ox) < hw && Math.abs(lz) < hd) { if (hw - Math.abs(ox) < hd - Math.abs(lz)) lx = h.cx + (ox < 0 ? -hw : hw); else lz = lz < 0 ? -hd : hd; fs.x = h.x + lx * c + lz * s; fs.z = h.z - lx * s + lz * c; }
    }
    for (const b of AABB) { const dx = fs.x - b[0], dz = fs.z - b[1], hw = b[2] + R, hd = b[3] + R; if (Math.abs(dx) < hw && Math.abs(dz) < hd) { if (hw - Math.abs(dx) < hd - Math.abs(dz)) fs.x = b[0] + (dx < 0 ? -hw : hw); else fs.z = b[1] + (dz < 0 ? -hd : hd); } }
    for (const c of circ(st.x, st.z, st.psi)) circle(c[0], c[1], 1.05);
    for (const p of parked) for (const c of p.circ) circle(c[0], c[1], 1.05);
    for (const n of npcs) if (n.on) for (const c of circ(n.x, n.z, n.psi)) circle(c[0], c[1], 1.05);
    for (const t of treePos) { if (Math.abs(fs.x - t[0]) < 3 && Math.abs(fs.z - t[1]) < 3) circle(t[0], t[1], t[2]); }
    fs.x = clamp(fs.x, -240, 770); fs.z = clamp(fs.z, -1690, ZB + 90);
  }

  /* ---------- zvuk (WebAudio, bez souborů): motor, vítr, déšť, kroky, blinkr ---------- */
  const AU = { ctx: null, mute: false };
  function audioInit() {
    if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
    try {
      const Cx = window.AudioContext || window.webkitAudioContext; if (!Cx) return; const c = AU.ctx = new Cx();
      const master = AU.master = c.createGain(); master.gain.value = .5; master.connect(c.destination);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), eg = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 380; eg.gain.value = 0;
      o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master); o1.start(); o2.start(); Object.assign(AU, { o1, o2, lp, eg });
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; AU.nb = nb;
      const mkN = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(master); s.start(); return g; };
      AU.wind = mkN('bandpass', 500, .4); AU.rain = mkN('highpass', 2500, .5);
    } catch (e) { AU.ctx = null; }
  }
  function burst(freq, dur, vol, type = 'lowpass') {
    if (!AU.ctx || AU.mute) return; const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = AU.nb; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol * VOL.fx, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random() * 1.5, dur + .05);
  }
  function tone(f1, f2, dur, vol) {
    if (!AU.ctx || AU.mute) return; const c = AU.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur * .6); g.gain.setValueAtTime(vol * VOL.fx, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + .05);
  }
  const sfx = { tick: () => burst(2400, .05, .3, 'bandpass'), step: () => burst(240, .09, .45), bump: () => burst(170, .3, 1), door: () => burst(320, .14, .8), beep: () => tone(660, 990, .2, .18), cash: () => { tone(880, 1320, .22, .2); setTimeout(() => tone(1320, 1760, .25, .16), 140); }, fail: () => tone(440, 180, .4, .2) };
  function audioUpdate() {
    if (!AU.ctx) return; const t = AU.ctx.currentTime, drv = st.mode === 'drive', sp = Math.abs(st.v), gas = drv && keys.gas ? 1 : 0, f = 34 + sp * 2.6 + gas * 10;
    AU.master.gain.value = (AU.mute || paused) ? 0 : VOL.master;
    AU.o1.frequency.setTargetAtTime(f, t, .08); AU.o2.frequency.setTargetAtTime(f * (1.005 + (st.rust ? .03 : 0)), t, .08);
    AU.lp.frequency.setTargetAtTime(260 + sp * 22 + gas * 160, t, .1); AU.eg.gain.setTargetAtTime((drv ? .05 + gas * .05 + sp * .0015 : 0) * VOL.engine, t, .15);
    AU.wind.gain.setTargetAtTime((drv ? Math.min(.12, sp * .004) : 0) * VOL.amb, t, .2); AU.rain.gain.setTargetAtTime((mood === 'rain' ? .09 : 0) * VOL.amb, t, .5);
  }

  /* ---------- déšť a mokrá silnice ---------- */
  const RN = 2600, rainG = new T.BufferGeometry(), rp = new Float32Array(RN * 6), rbase = new Float32Array(RN * 3);
  for (let i = 0; i < RN; i++) { rbase[i * 3] = (Math.random() - .5) * 44; rbase[i * 3 + 1] = Math.random() * 26; rbase[i * 3 + 2] = (Math.random() - .5) * 44; }
  rainG.setAttribute('position', new T.BufferAttribute(rp, 3));
  const rainL = new T.LineSegments(rainG, new T.LineBasicMaterial({ color: 0xaab6c4, transparent: true, opacity: .5, fog: false, depthWrite: false })); rainL.frustumCulled = false; rainL.visible = false; scene.add(rainL);
  function rainUpdate(dt) {
    if (mood !== 'rain') { rainL.visible = false; return; } rainL.visible = true; rainL.position.set(camera.position.x, camera.position.y - 6, camera.position.z);
    for (let i = 0; i < RN; i++) {
      let y = rbase[i * 3 + 1] - 30 * dt; if (y < 0) y += 26; rbase[i * 3 + 1] = y; const x = rbase[i * 3], z = rbase[i * 3 + 2], o = i * 6;
      rp[o] = x; rp[o + 1] = y; rp[o + 2] = z; rp[o + 3] = x - .05; rp[o + 4] = y + .8; rp[o + 5] = z;
    }
    rainG.attributes.position.needsUpdate = true;
  }
  function applyWeather() { const r = mood === 'rain'; roadMats.forEach(m => { m.roughness = r ? .28 : .93; m.envMap = r && envTex ? envTex : null; m.envMapIntensity = .9; m.needsUpdate = true; }); }

  /* ---------- rekvizity světa: balíky slámy, autobusová zastávka, značky ---------- */
  { const hb = new T.InstancedMesh(new T.CylinderGeometry(.85, .85, 1.25, 14).rotateZ(Math.PI / 2), std({ color: 0xd2b560, roughness: 1 }), 40); let k = 0;
    for (let i = 0; i < 400 && k < 40; i++) { const x = 30 + rnd() * 480, z = ZB + 24 + rnd() * 60; dm.position.set(x, H(x, z) + .85, z); dm.rotation.set(0, rnd() * 3, 0); dm.scale.setScalar(.9 + rnd() * .2); dm.updateMatrix(); hb.setMatrixAt(k++, dm.matrix); treePos.push([x, z, 1.1]); }
    hb.count = k; hb.castShadow = true; hb.frustumCulled = false; scene.add(hb); }
  { const p = pathAt(S0 + 100), x = p.x - p.tz * 7, z = p.z + p.tx * 7, g = new T.Group(); g.position.set(x, H(x, z), z); g.rotation.y = Math.atan2(p.x - x, p.z - z);
    const metal = std({ color: 0x4d5a66, metalness: .6, roughness: .5 }), wood = std({ color: 0x8a6a46, roughness: .9 }), gl = new T.MeshStandardMaterial({ color: 0x9bb8c9, transparent: true, opacity: .3, roughness: .1 });
    const add = (g0, m, a, b, c) => { const o = new T.Mesh(g0, m); o.position.set(a, b, c); o.castShadow = true; g.add(o); return o; };
    for (const sx of [-1.6, 1.6]) for (const sz of [-.6, .6]) add(new T.BoxGeometry(.1, 2.4, .1), metal, sx, 1.2, sz);
    add(new T.BoxGeometry(3.6, .12, 1.7), metal, 0, 2.45, 0); add(new T.BoxGeometry(3.2, 1.8, .04), gl, 0, 1.4, -.6); add(new T.BoxGeometry(2.6, .1, .45), wood, 0, .55, -.3); add(new T.BoxGeometry(2.6, .45, .08), wood, 0, .85, -.52);
    scene.add(g); treePos.push([x, z, 1.4]); }
  { const p = pathAt(S0 + 20); signPost(label(['50'], 256, 256, '#f4f4f4', '#d40000', 150), p.x + p.tz * 5.5, p.z - p.tx * 5.5, Math.atan2(-p.tx, -p.tz), .9, .9, 2.2); }
  { const p = pathAt(LA - 300); signPost(label(['POZOR', 'zvěř'], 256, 256, '#f4f4f4', '#d40000', 70), p.x + p.tz * 5.5, p.z - p.tx * 5.5, Math.atan2(-p.tx, -p.tz), .9, .9, 2.2); }

  /* ---------- zakázky: Wolt a opravy kotlů ---------- */
  const marker = new T.Group(); marker.visible = false; scene.add(marker);
  const markM = new T.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: .32, depthWrite: false, side: T.DoubleSide, fog: false });
  marker.add(new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 26, 24, 1, true).translate(0, 13, 0), markM), new T.Mesh(new T.RingGeometry(1.35, 2, 32).rotateX(-Math.PI / 2).translate(0, .15, 0), markM));
  const NAMES = ['paní Nováková', 'pan Dvořák', 'paní Svobodová', 'pan Černý', 'paní Procházková', 'pan Kolář', 'paní Králová', 'pan Veselý'], WHAT = ['kotel zase klepe', 'netopí radiátor', 'teče záchod', 'nesvítí v obýváku', 'jistič padá', 'hučí nádržka'], FOOD = ['svíčkovou', 'smažák', 'guláš', 'řízek', 'pizzu'];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function newJob() {
    const ox = st.mode === 'foot' ? fs.x : st.x, oz = st.mode === 'foot' ? fs.z : st.z; let h = pick(houseList);
    for (let k = 0; k < 30; k++) { h = pick(houseList); if (Math.hypot(h.door[0] - ox, h.door[1] - oz) > 120) break; }
    const type = Math.random() < .6 ? 'wolt' : 'repair', hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const dist = type === 'wolt' ? hyp([ox, oz], PICK) + hyp(PICK, h.door) : hyp([ox, oz], h.door), time = 50 + dist * 1.3 / 11;
    JOB.cur = { type, stage: type === 'wolt' ? 'pickup' : 'go', door: h.door, target: type === 'wolt' ? PICK : h.door, time, total: time, reward: type === 'wolt' ? Math.round(120 + dist * .12) : Math.round(300 + dist * .05), name: pick(NAMES), what: pick(WHAT), item: pick(FOOD), num: h.num, hold: 0 };
    tip(type === 'wolt' ? '📞 Nová objednávka z Woltu!' : '📞 Volá zákazník: ' + JOB.cur.what + '!', 3.5); sfx.beep();
  }
  function completeJob(j) {
    const bonus = Math.round(clamp(j.time / j.total, 0, 1) * (j.type === 'wolt' ? 80 : 120)), total = j.reward + bonus;
    st.money += total; STATS.jobs++; st.hasBag = false; JOB.cur = null; JOB.next = 4; marker.visible = false; sfx.cash();
    tip(`+${total} Kč (spropitné ${bonus} Kč)`, 4);
    try { localStorage.setItem('kotlikBest', Math.max(+localStorage.getItem('kotlikBest') || 0, st.money)); } catch (e) { }
  }
  function refuel() {
    const need = 100 - st.fuel; if (need < 1) return; const add = Math.min(need, Math.floor(st.money / 1.1));
    if (add < 1) { tip('Nemáš na naftu!', 2.5); sfx.fail(); return; }
    st.fuel += add; st.money -= Math.ceil(add * 1.1); st.rust = false; tip(`Natankováno +${Math.round(add)} %, -${Math.ceil(add * 1.1)} Kč`, 3); sfx.cash();
  }
  function finishShift() {
    let best = 0; try { best = Math.max(+localStorage.getItem('kotlikBest') || 0, st.money); localStorage.setItem('kotlikBest', best); } catch (e) { }
    st.mode = 'over'; st.v = 0; marker.visible = false; say('Konec směny', `Vyděláno ${st.money} Kč.<br>Tvůj rekord: ${best} Kč.`, 'Další směna');
  }
  function jobTick(dt) {
    offersTick(dt);
    const foot = st.mode === 'foot', px = foot ? fs.x : st.x, pz = foot ? fs.z : st.z;
    if (act.fuel) { act.fuel = 0; if (nearPump(px, pz)) refuel(); }
    const j = JOB.cur; if (!j) { marker.visible = false; return; }
    j.time -= dt;
    if (j.time <= 0) { st.money = Math.max(0, st.money - 40); st.hasBag = false; JOB.cur = null; marker.visible = false; tip('Zákazník to vzdal! -40 Kč', 4); sfx.fail(); return; }
    markM.color.setHex(j.stage === 'pickup' ? 0x39a7ff : 0xffd21f); marker.position.set(j.target[0], ground(j.target[0], j.target[1]), j.target[1]); marker.visible = true;
    if (foot) {
      if (Math.hypot(fs.x - j.target[0], fs.z - j.target[1]) < 2.3) {
        if (j.stage === 'pickup') { st.hasBag = true; j.stage = 'deliver'; j.target = j.door; tip('Jídlo naloženo! Odvez ho zákazníkovi.', 4); sfx.beep(); }
        else if (j.type === 'wolt') completeJob(j);
        else { j.hold += dt; if (j.hold >= 5) completeJob(j); }
      } else if (j.hold > 0) j.hold = Math.max(0, j.hold - dt * 2);
    }
  }

  /* ---------- vystoupit / nastoupit, chůze ---------- */
  function exitCar() {
    P.model.localToWorld(tmpV.set(0, 0, -1.8)); fs.x = tmpV.x; fs.z = tmpV.z; fs.y = ground(fs.x, fs.z); fs.yaw = st.psi; fs.camYaw = st.psi; fs.phase = 0;
    st.mode = 'foot'; st.v = 0; st.steer = 0; st.blink = false; keys.gas = keys.brake = keys.left = keys.right = 0; sfx.door();
  }
  function enterCar() { st.mode = 'drive'; st.v = 0; char.visible = false; sfx.door(); }
  function footUpdate(dt) {
    let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x, iz = (keys.gas ? 1 : 0) - (keys.brake ? 1 : 0) + joy.y; const mag = Math.min(1, Math.hypot(ix, iz));
    if (mag > 0) { const l = Math.hypot(ix, iz); ix /= l; iz /= l; }
    fs.camYaw += ((keys.camL ? 1 : 0) - (keys.camR ? 1 : 0)) * dt * 2.2;
    const cy = fs.camYaw, Fx = -Math.sin(cy), Fz = -Math.cos(cy), Rx = Math.cos(cy), Rz = -Math.sin(cy), run = keys.run || (joy.on && mag > .85), speed = mag * (run ? 5.2 : 2.6);
    const vx = (Fx * iz + Rx * ix) * speed, vz = (Fz * iz + Rz * ix) * speed; fs.x += vx * dt; fs.z += vz * dt;
    if (mag > .05) { fs.yaw += wrapA(Math.atan2(-vx, -vz) - fs.yaw) * Math.min(1, dt * 10); fs.phase += speed * dt * 2.3; }
    collideFoot(); fs.y = lerp(fs.y, ground(fs.x, fs.z), Math.min(1, dt * 14)); fs.moving = mag > .05 ? speed : 0;
    const sn = Math.floor(fs.phase / Math.PI); if (sn !== fs.stepN) { fs.stepN = sn; if (fs.moving) sfx.step(); }
  }
  function charUpdate() {
    P.woltBox.visible = skin === 'wolt' || st.hasBag; char.visible = st.mode === 'foot'; if (!char.visible) return;
    char.position.set(fs.x, fs.y, fs.z); char.rotation.y = fs.yaw; char.bag.visible = st.hasBag;
    const sw = Math.sin(fs.phase) * (fs.moving > 3 ? .95 : .6) * Math.min(1, fs.moving / 2); legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * .8; armR.rotation.x = st.hasBag ? -.9 : sw * .8;
  }
  function computeHint(dt) {
    let h = '';
    if (st.mode === 'foot') {
      const j = JOB.cur; h = 'WASD chůze · táhni myší = kamera · Shift běh';
      if (Math.hypot(fs.x - st.x, fs.z - st.z) < 3.8) h = 'E – nastoupit do Oktávky';
      if (gmode === 'job' && nearPump(fs.x, fs.z) && st.fuel < 98) h = `F – natankovat (${Math.ceil((100 - st.fuel) * 1.1)} Kč)`;
      if (j && j.type === 'repair' && j.hold > 0) h = `Opravuju… ještě ${Math.ceil(5 - j.hold)} s`;
    } else if (st.mode === 'drive') {
      st.stopT = Math.abs(st.v) < 1.2 ? (st.stopT || 0) + dt : 0;
      if (st.stopT > 1.2) h = gmode === 'job' && nearPump(st.x, st.z) && st.fuel < 98 ? `F – natankovat (${Math.ceil((100 - st.fuel) * 1.1)} Kč) · E – vystoupit` : 'E – vystoupit';
    }
    if (st.mode === 'drive' && st.stopT > .6 && Math.abs(st.x - BX) < 1.7 && Math.abs(st.z - BZ) < 2.6 && Math.abs(Math.cos(st.psi)) > .85) h = 'Z – jít spát (nový den)';
    st.hint = h;
  }

  /* ---------- panel zakázek a šipka ---------- */
  const jp = document.createElement('div'); jp.id = 'g-job';
  jp.innerHTML = '<div class="gj-top"><b id="gj-money">0 Kč</b><span id="gj-shift"></span></div><div id="gj-title"></div><div class="gj-row"><span id="gj-arr">➤</span><span id="gj-dist"></span><span id="gj-time"></span></div><div class="gj-bar"><i id="gj-bar"></i></div>';
  cv.parentNode.appendChild(jp);
  const gjM = $('gj-money'), gjS = $('gj-shift'), gjT = $('gj-title'), gjA = $('gj-arr'), gjD = $('gj-dist'), gjTm = $('gj-time'), gjB = $('gj-bar');
  function hudJob() {
    const on = gmode === 'job' && (st.mode === 'drive' || st.mode === 'foot'); jp.style.display = on ? 'block' : 'none'; if (!on) return;
    gjM.textContent = st.money + ' Kč'; gjS.textContent = '🕒 Den ' + dayOf() + ' · ' + fmtTime();
    const j = JOB.cur; if (!j) { gjT.textContent = 'Žádná zakázka – otevři telefon (T)'; gjA.style.visibility = 'hidden'; gjD.textContent = ''; gjTm.textContent = ''; gjB.style.width = '0'; return; }
    gjT.textContent = j.type === 'wolt' ? (j.stage === 'pickup' ? '🍔 Vyzvedni jídlo v KM Prona' : `🍔 Doruč ${j.item}: ${j.name}, č.p. ${j.num}`) : `🔧 ${j.name}: ${j.what} (č.p. ${j.num})`;
    const foot = st.mode === 'foot', px = foot ? fs.x : st.x, pz = foot ? fs.z : st.z, dx = j.target[0] - px, dz = j.target[1] - pz, rel = wrapA(Math.atan2(-dx, -dz) - (foot ? fs.camYaw : st.psi));
    gjA.style.visibility = 'visible'; gjA.style.transform = `rotate(${-rel}rad)`; gjD.textContent = Math.round(Math.hypot(dx, dz)) + ' m'; gjTm.textContent = Math.ceil(j.time) + ' s'; gjB.style.width = clamp(j.time / j.total, 0, 1) * 100 + '%'; gjB.style.background = j.time / j.total < .25 ? '#e8574a' : '#8fe36d';
  }

  /* ---------- dotykové ovládání (mobil): volant + pedály, na chůzi joystick ---------- */
  const touchEl = document.createElement('div'); touchEl.id = 'g-touch';
  touchEl.innerHTML = `<div class="gt gt-drive gt-L"><button data-k="left">◀</button><button data-k="right">▶</button></div>
<div class="gt gt-drive gt-R"><button data-k="brake">Brzda</button><button class="big" data-k="gas">Plyn</button></div>
<div class="gt gt-drive gt-M"><button data-a="tap">⬅ Blinkr</button><button data-a="cam">Kamera</button><button data-a="exit">Vystoupit</button><button data-a="fuel">Tankovat</button><button data-a="sleep">Spát</button><button data-a="phone">📱</button></div>
<div class="gt gt-foot gt-L"><div id="gt-joy"><i></i></div></div>
<div class="gt gt-foot gt-R"><button data-k="run">Běh</button><button data-a="phone">📱</button><button data-a="fuel">Tankovat</button><button class="big" data-a="exit">Nastoupit</button></div>`;
  cv.parentNode.appendChild(touchEl);
  let touchOn = !!coarse;
  function touchLayout() {
    document.querySelectorAll('.g-pad').forEach(e => e.style.display = 'none');
    const m = $('g-map'), f = $('g-fs'); if (m) { m.style.bottom = 'auto'; m.style.top = '172px'; } if (f) { f.style.left = 'auto'; f.style.right = '12px'; f.style.bottom = 'auto'; f.style.top = '126px'; }
  }
  if (touchOn) touchLayout();
  addEventListener('touchstart', () => { if (!touchOn) { touchOn = true; touchLayout(); } }, { passive: true, once: true });
  function touchSync() { touchEl.dataset.m = st.mode; touchEl.classList.toggle('on', touchOn && (st.mode === 'drive' || st.mode === 'foot')); }
  touchEl.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } b.classList.add('dn'); audioInit();
    if (b.dataset.k) keys[b.dataset.k] = 1; else { const a = b.dataset.a; if (a === 'tap') keys.tap = 1; else if (a === 'cam') camMode = 1 - camMode; else if (a === 'exit') act.exit = 1; else if (a === 'fuel') act.fuel = 1; else if (a === 'sleep') act.sleep = 1; else if (a === 'phone') togglePhone(); }
  });
  const relBtn = e => { const b = e.target.closest && e.target.closest('button'); if (!b) return; b.classList.remove('dn'); if (b.dataset.k) keys[b.dataset.k] = 0; };
  touchEl.addEventListener('pointerup', relBtn); touchEl.addEventListener('pointercancel', relBtn);
  { const joyEl = $('gt-joy'), knob = joyEl.firstElementChild; let jid = null;
    const mv = e => { const r = joyEl.getBoundingClientRect(), R = r.width / 2, dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R), m = Math.min(1, Math.hypot(dx, dy) / R * 1.1), a = Math.atan2(dy, dx); joy.x = Math.cos(a) * m; joy.y = -Math.sin(a) * m; joy.on = true; knob.style.transform = `translate(${Math.cos(a) * m * R * .6}px,${Math.sin(a) * m * R * .6}px)`; };
    joyEl.addEventListener('pointerdown', e => { e.preventDefault(); jid = e.pointerId; joyEl.setPointerCapture(jid); mv(e); });
    joyEl.addEventListener('pointermove', e => { if (e.pointerId === jid) mv(e); });
    const end = e => { if (e.pointerId === jid) { jid = null; joy.x = joy.y = 0; joy.on = false; knob.style.transform = ''; } };
    joyEl.addEventListener('pointerup', end); joyEl.addEventListener('pointercancel', end); }
  { let drag = null;   // táhnutí po scéně otáčí kamerou při chůzi (myš i prst)
    cv.addEventListener('pointerdown', e => { if (st.mode === 'foot') { drag = { id: e.pointerId, x: e.clientX }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } } });
    cv.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { fs.camYaw -= (e.clientX - drag.x) * .006 * 1; drag.x = e.clientX; } });
    const up = e => { if (drag && e.pointerId === drag.id) drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); }

  /* ---------- nabídka: režim hry a počasí Déšť (přidá se do úvodní obrazovky) ---------- */
  { const start = $('g-start');
    const mo = document.querySelector('.g-mo'); if (mo) { mo.innerHTML = '<button data-mood="auto">Auto</button><button data-mood="golden">Jasno</button><button data-mood="rain">Déšť</button><button data-mood="fog">Mlha</button>'; if (mo.previousElementSibling) mo.previousElementSibling.textContent = 'Počasí'; }
    const tx = $('g-text'); if (tx) tx.innerHTML = 'Open world: jezdi, chod pěšky a vytáhni <b>telefon (T)</b> pro objednávky a zprávy od holek. Přespi na benzince a začne nový den.<br>W plyn, S brzda, A/D zatáčení, mezerník blinkr, <b>E</b> vystoupit/nastoupit, F tankovat, Z spát, Esc menu.'; }
  applyWeather();


  /* ==================== OPEN WORLD: telefon, zprávy, menu, ukládání, nový den ==================== */
  let paused = false, phoneOpen = false, phoneView = 'home', phoneChat = null, lastDay = 1, tAcc = 0, saveT = 0, beatT = 0, beatCool = 20;
  const VOL = { master: .5, engine: 1, amb: 1, fx: 1 }; let sharp = .4, tspeed = 1;
  const STATS = { jobs: 0 };
  if (saved.vol) Object.assign(VOL, saved.vol); if (typeof saved.sharp === 'number') sharp = saved.sharp; if (typeof saved.ts === 'number') tspeed = saved.ts; if (saved.mute) AU.mute = true;
  WT.mul = tspeed; weatherSet(saved.wx || 'auto');
  const p2 = n => String(n).padStart(2, '0'), fmtTime = () => p2(Math.floor(hourOf())) + ':' + p2(Math.floor(WT.abs % 60));
  function saveOpts() { try { localStorage.setItem('kotlikOpts', JSON.stringify({ skin, wx: weatherMode, fx: fxOn, res: resKey, gm: 'job', vol: VOL, sharp, ts: tspeed, mute: AU.mute })); } catch (e) { } }

  /* ---------- styly: telefon, menu, bannery ---------- */
  { const sty = document.createElement('style'); sty.textContent = `
#g-btns{position:absolute;right:12px;top:78px;z-index:13;display:none;gap:8px}
#g-btns button{position:relative;width:42px;height:42px;border-radius:50%;border:1px solid #4a5055;background:rgba(16,18,20,.8);color:#fff;font-size:1.15rem;cursor:pointer;backdrop-filter:blur(4px)}
#g-btns button:hover{border-color:#ffd21f}#g-btns i{position:absolute;right:-3px;top:-3px;min-width:17px;height:17px;border-radius:9px;background:#e8574a;color:#fff;font:700 .7rem/17px Barlow,sans-serif;font-style:normal;text-align:center;display:none}
#g-toast2{position:absolute;left:50%;top:70px;transform:translate(-50%,-8px);z-index:14;max-width:80%;padding:.5em 1.1em;border-radius:12px;background:rgba(16,18,20,.9);border:1px solid #ffd21f;color:#fff;font:600 clamp(.75rem,1.7vw,1rem) Barlow,sans-serif;opacity:0;transition:.3s;pointer-events:none;text-align:center}
#g-toast2.on{opacity:1;transform:translate(-50%,0)}
#g-banner{position:absolute;inset:0;z-index:15;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;opacity:0;transition:opacity .8s;background:radial-gradient(ellipse at center,rgba(0,0,0,.45),transparent 70%);text-align:center;color:#fff}
#g-banner.on{opacity:1}#g-banner b{font:400 clamp(1.8rem,6vw,4rem) 'Archivo Black',sans-serif;color:#ffd21f;text-shadow:0 4px 0 rgba(0,0,0,.6)}#g-banner span{font:600 clamp(.9rem,2.2vw,1.4rem) Barlow,sans-serif;margin-top:.4em}
#g-phone{position:absolute;right:14px;bottom:10px;height:min(94%,540px);aspect-ratio:9/18;z-index:14;border-radius:26px;background:#0b0d10;border:3px solid #2b3036;box-shadow:0 20px 60px rgba(0,0,0,.8),inset 0 0 0 2px #14171b;display:flex;flex-direction:column;overflow:hidden;transform:translateY(112%);transition:transform .35s cubic-bezier(.2,.9,.3,1);font-family:Barlow,sans-serif;color:#e8ecf0}
#g-phone.on{transform:none}
#g-phone .ph-bar{display:flex;justify-content:space-between;padding:8px 16px 4px;font-size:.78rem;font-weight:700}
#g-phone .ph-screen{flex:1;overflow:auto;padding:6px 10px;background:linear-gradient(#1a2430,#0e141b)}
#g-phone .ph-home{height:26px;border:0;background:#0b0d10;cursor:pointer;position:relative}#g-phone .ph-home::after{content:"";position:absolute;left:50%;top:9px;width:70px;height:5px;margin-left:-35px;border-radius:3px;background:#5a6068}
#g-phone h4{font:400 1.05rem 'Archivo Black',sans-serif;margin:4px 0 8px}
#g-phone .ph-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0}
#g-phone .ph-app{background:none;border:0;color:#e8ecf0;cursor:pointer;font:600 .72rem Barlow,sans-serif;position:relative}
#g-phone .ph-app span{display:flex;align-items:center;justify-content:center;width:54px;height:54px;margin:0 auto 4px;border-radius:14px;font-size:1.7rem;background:#2a3744}
#g-phone .ph-app i{position:absolute;right:6px;top:-4px;min-width:18px;height:18px;border-radius:9px;background:#e8574a;font:700 .7rem/18px Barlow;font-style:normal;color:#fff}
#g-phone .ph-card{background:#223040;border-radius:12px;padding:8px 10px;margin-bottom:8px;font-size:.8rem;line-height:1.3}
#g-phone .ph-card b{display:block;margin-bottom:2px}
#g-phone .ph-btn{border:0;border-radius:9px;background:#ffd21f;color:#15171a;font:700 .78rem Barlow,sans-serif;padding:6px 12px;cursor:pointer;margin-top:5px}
#g-phone .ph-btn.alt{background:#3a4654;color:#fff}
#g-phone .ph-row{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;background:#223040;margin-bottom:7px;cursor:pointer;border:0;color:inherit;width:100%;text-align:left;font-family:inherit}
#g-phone .ph-av{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:1.4rem;flex:none}
#g-phone .ph-row small{display:block;color:#93a1b0;font-size:.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
#g-phone .ph-row u{margin-left:auto;text-decoration:none;min-width:20px;height:20px;border-radius:10px;background:#e8574a;font:700 .75rem/20px Barlow;text-align:center}
#g-phone .ph-back{background:none;border:0;color:#ffd21f;font:700 .9rem Barlow;cursor:pointer;padding:0 6px 0 0}
#g-phone .ph-msgs{display:flex;flex-direction:column;gap:5px;min-height:62%}
#g-phone .ph-m{max-width:82%;padding:6px 10px;border-radius:14px;font-size:.82rem;line-height:1.3;word-wrap:break-word}
#g-phone .ph-m.them{background:#2e3d4e;align-self:flex-start;border-bottom-left-radius:4px}#g-phone .ph-m.me{background:#2f8f4e;align-self:flex-end;border-bottom-right-radius:4px}
#g-phone .ph-m small{display:block;opacity:.55;font-size:.62rem;margin-top:2px}
#g-phone .ph-chips{display:flex;flex-direction:column;gap:5px;margin:8px 0}
#g-phone .ph-chips button{border:1px solid #ffd21f;background:transparent;color:#ffd21f;border-radius:12px;padding:6px 9px;font:600 .76rem Barlow;cursor:pointer;text-align:left}
#g-phone .ph-in{display:flex;gap:6px;margin-top:6px}#g-phone .ph-in input{flex:1;min-width:0;border-radius:16px;border:1px solid #3a4654;background:#10161d;color:#fff;padding:7px 11px;font:500 .82rem Barlow}
#g-menu{position:absolute;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(8,10,12,.82);backdrop-filter:blur(4px);font-family:Barlow,sans-serif;color:#e8e2d3}
#g-menu.on{display:flex}
#g-menu .mp{width:min(94%,600px);max-height:94%;overflow:auto;background:#1b1e20;border:1px solid #4a5055;border-radius:14px;padding:14px 18px;box-shadow:0 20px 60px rgba(0,0,0,.8)}
#g-menu h3{margin:0 0 8px;color:#ffd21f}#g-menu .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
#g-menu .tabs button,#g-menu .mbtn{border:2px solid #4a5055;background:transparent;color:#e8e2d3;border-radius:999px;padding:5px 14px;font:700 .9rem Barlow;cursor:pointer}
#g-menu .tabs button.on,#g-menu .mbtn.main{background:#ffd21f;border-color:#ffd21f;color:#15171a}
#g-menu table{border-collapse:collapse;width:100%;font-size:.88rem}#g-menu td{padding:4px 6px;border-bottom:1px solid #2e3338}#g-menu td:first-child{color:#ffd21f;white-space:nowrap;font-weight:700}
#g-menu label{display:flex;align-items:center;gap:10px;margin:8px 0;font-size:.92rem}#g-menu label span{min-width:130px}#g-menu input[type=range]{flex:1}#g-menu select{background:#10161d;color:#fff;border:1px solid #4a5055;border-radius:8px;padding:4px 8px;font:600 .9rem Barlow}
#g-menu .mrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#g-menu p{font-size:.85rem;color:#9d998d;margin:6px 0}`;
    document.head.appendChild(sty); }

  /* ---------- tlačítka Menu a Telefon, toast, banner ---------- */
  const btnsEl = document.createElement('div'); btnsEl.id = 'g-btns'; btnsEl.innerHTML = '<button id="gb-menu" title="Menu (Esc)">☰</button><button id="gb-phone" title="Telefon (T)">📱<i id="gb-badge"></i></button>'; cv.parentNode.appendChild(btnsEl);
  const toastEl = document.createElement('div'); toastEl.id = 'g-toast2'; cv.parentNode.appendChild(toastEl); let toastTm = 0;
  function showToast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastTm); toastTm = setTimeout(() => toastEl.classList.remove('on'), 4200); }
  const banEl = document.createElement('div'); banEl.id = 'g-banner'; cv.parentNode.appendChild(banEl); let banTm = 0;
  function showBanner(a, b, ms) { banEl.innerHTML = '<b></b><span></span>'; banEl.firstChild.textContent = a; banEl.lastChild.textContent = b; banEl.classList.add('on'); clearTimeout(banTm); banTm = setTimeout(() => banEl.classList.remove('on'), ms || 4000); }
  sfx.msg = () => { tone(1046, 1568, .12, .18); setTimeout(() => tone(1318, 1760, .14, .15), 130); };

  /* ---------- nabídky objednávek (telefon) ---------- */
  JOB.offers = []; JOB.offerT = 30;
  function makeOffer() { return { type: Math.random() < .6 ? 'wolt' : 'repair', house: pick(houseList), name: pick(NAMES), what: pick(WHAT), item: pick(FOOD) }; }
  const playerPos = () => st.mode === 'foot' ? [fs.x, fs.z] : [st.x, st.z];
  function offerCalc(o, px, pz) { const hy = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), dist = o.type === 'wolt' ? hy([px, pz], PICK) + hy(PICK, o.house.door) : hy([px, pz], o.house.door); return { dist, time: 50 + dist * 1.3 / 11, reward: o.type === 'wolt' ? Math.round(120 + dist * .12) : Math.round(300 + dist * .05) }; }
  function offersTick(dt) {
    JOB.offerT -= dt; if (JOB.offerT > 0) return; JOB.offerT = 40 + Math.random() * 30;
    if (JOB.offers.length >= 4) JOB.offers.shift(); JOB.offers.push(makeOffer()); notify('📦 Nová objednávka v telefonu (T)'); if (phoneOpen && phoneView === 'orders') renderPhone(); badge();
  }
  function acceptOffer(i) {
    if (JOB.cur) { tip('Už máš rozjetou zakázku.', 2.5); return; } const o = JOB.offers[i]; if (!o) return; const [px, pz] = playerPos(), c = offerCalc(o, px, pz);
    JOB.cur = { type: o.type, stage: o.type === 'wolt' ? 'pickup' : 'go', door: o.house.door, target: o.type === 'wolt' ? PICK : o.house.door, time: c.time, total: c.time, reward: c.reward, name: o.name, what: o.what, item: o.item, num: o.house.num, hold: 0 };
    JOB.offers.splice(i, 1); tip('Zakázka přijata! Řiď se šipkou.', 3.5); sfx.beep(); closePhone();
  }
  function cancelJob() { if (!JOB.cur) return; st.money = Math.max(0, st.money - 20); JOB.cur = null; st.hasBag = false; marker.visible = false; tip('Zakázka zrušena, -20 Kč', 3); }

  /* ---------- kontakty a naskriptované zprávy ---------- */
  const CONTACTS = [
    { id: 'dani', name: 'Danielka', sub: 'dcera', av: '👧', col: '#ff8fb8' },
    { id: 'eli', name: 'Eliška', sub: 'dcera', av: '🧑‍🎤', col: '#7ab8ff' },
    { id: 'pet', name: 'Peťulka', sub: 'bývalá', av: '💔', col: '#c78bff' }];
  const CHAT = {}; CONTACTS.forEach(c => CHAT[c.id] = { log: [], unread: 0, opts: null, done: {}, typing: false });
  const spend = n => { if (st.money >= n) { st.money -= n; return true; } return false; };
  const BEATS = [
    { id: 'd1', c: 'dani', cond: () => hourOf() >= 9 || dayOf() > 1, text: 'Tati, ahoj! 🥰 Doufám, že jedeš opatrně. Mám tě moc ráda!', opts: [{ l: 'Ahoj Danielko, taky tě mám rád ❤️', r: 'Jééé 😍 A nezapomeň mi dát pusu na dobrou noc!' }, { l: 'Ahoj, zrovna rozvážím jídlo', r: 'Jako Wolt? 😄 Tak ať to nevystydne!' }] },
    { id: 'd2', c: 'dani', cond: () => STATS.jobs >= 2, text: 'Tati, kdy dneska přijedeš? Chci ti ukázat obrázek s Oktávkou! 🚗🎨', opts: [{ l: 'Večer, ukážeš mi ho', r: 'Hurá! Nakreslila jsem ti ji i s rezavým flekem 😂' }, { l: 'Dneska budu spát na benzince', r: 'Zase? Tak ať ti je tam teplo. Posílám pusu přes telefon 😘' }] },
    { id: 'd3', c: 'dani', cond: () => dayOf() >= 2 && hourOf() >= 8, text: 'Dobré ráno tati ☀️ Povedlo se ti se vyspat?', opts: [{ l: 'Spal jsem jako dřevo 😴', r: 'To je dobře! Dřevo je tvrdé, ale ty jsi taky tvrďák 💪' }, { l: 'Ještě pořád zívám 🥱', r: 'Dej si kafe a pak zajeď pro něco dobrého 🍰' }] },
    { id: 'd4', c: 'dani', cond: () => dayOf() >= 3, text: 'Eliška říká, že tvoje Oktávka je pojízdná rez. To není pravda, že ne? 🥺', opts: [{ l: 'Ne, je to veteránek!', r: 'Já to věděla! Řeknu jí to 😤' }, { l: 'Možná trošku 😅', r: 'Já ji stejně miluju. A tebe ještě víc 💕' }] },
    { id: 'd5', c: 'dani', cond: () => st.money >= 1000, text: 'Tati, můžeme o víkendu na zmrzlinu? 🍦 Jestli už nejsi chudý 😄', opts: [{ l: 'Pojedeme, jak budeš chtít', r: 'Jupí! Udělám ti k tomu tabulku 📅' }, { l: 'Teď šetřím na naftu', r: 'Tak ti dám půlku své zmrzliny 🍦' }] },
    { id: 'e1', c: 'eli', cond: () => hourOf() >= 10 || dayOf() > 1, text: 'tati kdy mi pošleš kapesný? 😬', opts: [{ l: 'Posílám 200 Kč 💸', r: () => spend(200) ? 'díky!!! seš nejlepší 😍' : 'okej... nic se neděje 🙄 (nemáš na to)' }, { l: 'Až vyděláš, ne ty 😄', r: 'haha vtipný. jako vždycky' }, { l: 'Tento týden nic, promiň', r: 'ok, chápu. dej na sebe pozor' }] },
    { id: 'e2', c: 'eli', cond: () => STATS.jobs >= 1, text: 'kámoška mi poslala fotku tvojí Oktávky. je fakt rezavá 😂', opts: [{ l: 'Je to patina!', r: 'lol 🤣 patina jak vyšitá' }, { l: 'A kdo ti ji poslal?', r: 'nikdo. zaručeně. 👀' }] },
    { id: 'e3', c: 'eli', cond: () => dayOf() >= 2 && hourOf() >= 12, text: 'tati, můžu dneska spát u Kláry? 🙏', opts: [{ l: 'Jo, ale napiš večer', r: 'jsi nejlepší!!! napíšu ❤️' }, { l: 'Ne, dneska domů', r: 'fajn... 😒 ale příště jo?' }] },
    { id: 'e4', c: 'eli', cond: () => dayOf() >= 3, text: 'mimochodem, Peťulka se ptala, jestli nechceš zavolat. nebudu se do toho plést', opts: [{ l: 'Díky, Elo. Ozvu se jí později.', r: 'ok. jsem ráda 🙂' }, { l: 'Teď ne.', r: 'chápu. jenom říkám.' }] },
    { id: 'e5', c: 'eli', cond: () => dayOf() >= 4, text: 'viděla jsem tě v noci u KM Prona. zase spíš v autě? 😅 aspoň si dej deku', opts: [{ l: 'Deku mám, díky starostlivá dcero', r: 'hlídám tě. někdo musí 😎' }, { l: 'Nespím, jen odpočívám očima', r: 'jasně tati, jasně 😂' }] },
    { id: 'p1', c: 'pet', cond: () => hourOf() >= 11 || dayOf() > 1, text: 'Ahoj. Vidím, že pořád jezdíš s tou Oktávkou. Přežila už STK? 😒', opts: [{ l: 'Ahoj, přežila. Jak se máš?', r: 'Dobře. Díky, že ses zeptal.' }, { l: 'Co chceš, Peťo?', r: 'Nic. Jen mě to napadlo.' }, { l: 'Nebudu s tebou psát', r: 'Jak chceš.' }] },
    { id: 'p2', c: 'pet', cond: () => STATS.jobs >= 3, text: 'Slyšela jsem, že rozvážíš jídlo. Aspoň něco ti jde 🙂', opts: [{ l: 'Jde mi i opravovat kotle', r: 'To říkáš pořád 😄' }, { l: 'To je od tebe milé', r: 'Neber to jako moc.' }] },
    { id: 'p3', c: 'pet', cond: () => dayOf() >= 2 && hourOf() >= 21, text: 'Ty zase spíš u té benzinky? 😒', opts: [{ l: 'Je tam klid a čerstvá káva', r: 'No jo. Aspoň něco.' }, { l: 'Starej se o sebe', r: 'Ok. Dobrou.' }] },
    { id: 'p4', c: 'pet', cond: () => dayOf() >= 4, text: 'Danielka mi říkala, že jí slibuješ zmrzlinu. Nezapomeň na ni.', opts: [{ l: 'Nezapomenu, slibuju', r: 'Dobře. Věřím ti.' }, { l: 'Já vím, díky', r: 'Hlavně to splň.' }] }];
  const RULES = {
    dani: [[/miluj|rád tě|rada te|mám tě/, ['Já tebe nejvíc! 🥰', 'Já tě mám ráda až do měsíce a zpátky 🌙']], [/ahoj|čau|nazdar|dobrý den/, ['Ahoj tati! 😊']], [/škol|úkol|jedničk/, ['Ve škole bylo fajn. Měli jsme malování 🎨']], [/jíd|večeř|oběd|hlad|palačink/, ['Já mám ráda palačinky 🥞 Uděláš mi je?']], [/dobrou noc|spát|spinkat/, ['Dobrou noc tati 😴💤 Pusu!']], [/zmrzlin/, ['Já chci jahodovou a čokoládovou! 🍓🍫']], [/oktávk|auto|rez/, ['Naše Oktávka je nejhezčí na světě. I s rezavým flekem 🚗']]],
    eli: [[/miluj|rád tě/, ['jo jo, já tebe taky ❤️', 'tati nebuď trapnej 😳 ...ale taky']], [/ahoj|čau|nazdar/, ['čau', 'ahoj tati']], [/peníz|kapes|stovk|prachy/, ['jako že mi pošleš? 😏', 'tati, stačí 200 😅']], [/škol|úkol/, ['škola jak škola. nuda']], [/kino|kámoš|klára/, ['jdeme v sobotu. snad. 🍿']], [/oktávk|auto|rez/, ['tvoje Oktávka je jediný auto, co mi smrdí po svíčkový 😂']]],
    pet: [[/omlouv|promiň|mrzí/, ['To je dobrý.', 'Díky. Mě to taky mrzí.']], [/miluj|chybí|stýská/, ['Nezačínej, prosím.', 'Ne. Nechme to být.']], [/ahoj|čau|nazdar/, ['Ahoj.']], [/holky|danielk|elišk|děti/, ['Holky jsou skvělé. Dělej si na ně čas.', 'Zlatíčka. Po tobě mají jen to dobré.']], [/oktávk|auto|rez/, ['Ta tvoje rez už má vlastní občanku 😄']], [/kafe|káv|benzink/, ['Káva z benzinky není kafe, ale chápu 😄']]]};
  const FALL = { dani: ['😊', 'Tati, ty jsi legrační.', 'Jééé 🥰', 'A co dneska děláš? 🚗'], eli: ['ok', 'jj', '🙄', 'jasně tati', 'hm'], pet: ['Hm.', 'Možná.', 'Ok.', 'Jasně.'] };
  const cName = id => CONTACTS.find(c => c.id === id).name;
  function badge() { const n = CONTACTS.reduce((a, c) => a + CHAT[c.id].unread, 0) + (JOB.offers.length && !JOB.cur ? 0 : 0), b = $('gb-badge'); if (b) { b.textContent = n; b.style.display = n ? 'block' : 'none'; } }
  function notify(t) { showToast(t); sfx.msg(); }
  function addMsg(id, from, text) { const c = CHAT[id]; c.log.push({ f: from, t: text, h: fmtTime() }); if (from === 'them' && !(phoneOpen && phoneView === 'chat' && phoneChat === id)) c.unread++; badge(); if (phoneOpen) renderPhone(); }
  function replyLater(id, text) { const c = CHAT[id]; c.typing = true; if (phoneOpen) renderPhone(); setTimeout(() => { c.typing = false; addMsg(id, 'them', text); if (!(phoneOpen && phoneView === 'chat' && phoneChat === id)) notify(`💬 ${cName(id)}: ${text}`); }, 1200 + Math.random() * 1300); }
  function fireBeat(b) { const c = CHAT[b.c]; c.done[b.id] = 1; c.opts = b; addMsg(b.c, 'them', b.text); notify(`💬 ${cName(b.c)}: ${b.text}`); beatCool = 60 + Math.random() * 40; }
  function beatsTick(dt) {
    beatCool -= dt; beatT -= dt; if (beatT > 0 || beatCool > 0 || phoneOpen) return; beatT = 2;
    const b = BEATS.find(x => !CHAT[x.c].done[x.id] && !CHAT[x.c].opts && x.cond()); if (b) fireBeat(b);
  }
  function answerBeat(id, k) { const c = CHAT[id], b = c.opts; if (!b) return; const o = b.opts[k]; c.opts = null; addMsg(id, 'me', o.l); replyLater(id, typeof o.r === 'function' ? o.r() : o.r); }
  function sendText(id, text) {
    text = text.trim(); if (!text) return; addMsg(id, 'me', text); const low = text.toLowerCase(), r = (RULES[id].find(x => x[0].test(low)) || [0, FALL[id]])[1]; replyLater(id, pick(r));
  }

  /* ---------- telefon: UI ---------- */
  const phoneEl = document.createElement('div'); phoneEl.id = 'g-phone';
  phoneEl.innerHTML = '<div class="ph-bar"><b id="ph-time"></b><span>📶 🔋</span></div><div class="ph-screen" id="ph-screen"></div><button class="ph-home" id="ph-home" aria-label="Domů"></button>'; cv.parentNode.appendChild(phoneEl);
  const phScr = $('ph-screen'), esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function renderPhone() {
    $('ph-time').textContent = fmtTime(); const keep = $('ph-in') ? $('ph-in').value : '', hadFocus = document.activeElement && document.activeElement.id === 'ph-in', un = CONTACTS.reduce((a, c) => a + CHAT[c.id].unread, 0); let h = '';
    if (phoneView === 'home') {
      h = `<h4>Kotlik 📱</h4><div class="ph-card"><b>Den ${dayOf()} · ${fmtTime()}</b>💰 ${st.money} Kč · ⛽ ${Math.round(st.fuel)} % · ✔ ${STATS.jobs} zakázek</div>
<div class="ph-grid"><button class="ph-app" data-ph="app" data-v="orders"><span>📦</span>Objednávky${JOB.offers.length && !JOB.cur ? `<i>${JOB.offers.length}</i>` : ''}</button>
<button class="ph-app" data-ph="app" data-v="contacts"><span>💬</span>Kontakty${un ? `<i>${un}</i>` : ''}</button>
<button class="ph-app" data-ph="app" data-v="menu"><span>⚙️</span>Menu</button></div>`;
    } else if (phoneView === 'orders') {
      const [px, pz] = playerPos(); h = '<h4><button class="ph-back" data-ph="home">‹</button>Objednávky</h4>';
      if (JOB.cur) { const j = JOB.cur; h += `<div class="ph-card"><b>▶ Aktivní: ${j.type === 'wolt' ? '🍔 ' + esc(j.item) + ' pro ' + esc(j.name) : '🔧 ' + esc(j.name) + ': ' + esc(j.what)}</b>č.p. ${j.num} · ${Math.ceil(j.time)} s · ${j.reward} Kč<br><button class="ph-btn alt" data-ph="cancel">Zrušit (-20 Kč)</button></div>`; }
      if (!JOB.offers.length) h += '<div class="ph-card">Žádné objednávky. Nové chodí každou chvíli…</div>';
      JOB.offers.forEach((o, i) => { const c = offerCalc(o, px, pz); h += `<div class="ph-card"><b>${o.type === 'wolt' ? '🍔 Wolt: ' + esc(o.item) + ' pro ' + esc(o.name) : '🔧 Oprava: ' + esc(o.what)}</b>${o.type === 'wolt' ? esc(o.name) + ', ' : esc(o.name) + ', '}č.p. ${o.house.num}<br>~${Math.round(c.dist)} m · limit ${Math.round(c.time)} s · <b style="display:inline;color:#ffd21f">${c.reward} Kč</b><br><button class="ph-btn" data-ph="accept" data-i="${i}">${JOB.cur ? 'Máš zakázku' : 'Přijmout'}</button></div>`; });
    } else if (phoneView === 'contacts') {
      h = '<h4><button class="ph-back" data-ph="home">‹</button>Kontakty</h4>';
      CONTACTS.forEach(c => { const ch = CHAT[c.id], last = ch.log.length ? ch.log[ch.log.length - 1].t : 'Zatím žádné zprávy'; h += `<button class="ph-row" data-ph="chat" data-id="${c.id}"><span class="ph-av" style="background:${c.col}33">${c.av}</span><span><b>${c.name}</b>${c.sub ? ' · ' + c.sub : ''}<small>${esc(last)}</small></span>${ch.unread ? `<u>${ch.unread}</u>` : ''}</button>`; });
    } else if (phoneView === 'chat') {
      const c = CONTACTS.find(x => x.id === phoneChat), ch = CHAT[c.id]; ch.unread = 0; badge();
      h = `<h4><button class="ph-back" data-ph="app" data-v="contacts">‹</button>${c.av} ${c.name}</h4><div class="ph-msgs">${ch.log.map(m => `<div class="ph-m ${m.f}">${esc(m.t)}<small>${m.h}</small></div>`).join('') || '<div class="ph-card">Napiš první zprávu…</div>'}${ch.typing ? '<div class="ph-m them">píše…</div>' : ''}</div>`;
      if (ch.opts) h += '<div class="ph-chips">' + ch.opts.opts.map((o, k) => `<button data-ph="opt" data-k="${k}">${esc(o.l)}</button>`).join('') + '</div>';
      h += '<div class="ph-in"><input id="ph-in" placeholder="Napiš zprávu…" maxlength="120" autocomplete="off"><button class="ph-btn" data-ph="send">➤</button></div>';
    }
    phScr.innerHTML = h; const inp = $('ph-in'); if (inp) { inp.value = keep; if (hadFocus) inp.focus(); }
    const ms = phScr.querySelector('.ph-msgs'); if (ms) phScr.scrollTop = phScr.scrollHeight;
  }
  function openPhone() {
    if (st.mode === 'drive' && Math.abs(st.v) > 4) { showToast('Zastav auto, než vytáhneš telefon.'); return; } if (paused || (st.mode !== 'drive' && st.mode !== 'foot')) return;
    phoneOpen = true; keys.gas = keys.brake = keys.left = keys.right = 0; phoneEl.classList.add('on'); renderPhone(); sfx.door();
  }
  function closePhone() { if (!phoneOpen) return; phoneOpen = false; phoneEl.classList.remove('on'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  const togglePhone = () => phoneOpen ? closePhone() : openPhone();
  phoneEl.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ph]'); if (!b) return; const a = b.dataset.ph;
    if (a === 'home') phoneView = 'home'; else if (a === 'app') { if (b.dataset.v === 'menu') { closePhone(); toggleMenu(); return; } phoneView = b.dataset.v; }
    else if (a === 'chat') { phoneView = 'chat'; phoneChat = b.dataset.id; } else if (a === 'accept') { acceptOffer(+b.dataset.i); return; } else if (a === 'cancel') cancelJob();
    else if (a === 'opt') { answerBeat(phoneChat, +b.dataset.k); return; } else if (a === 'send') { const i = $('ph-in'); if (i) { const v = i.value; i.value = ''; sendText(phoneChat, v); } return; }
    renderPhone();
  });
  phoneEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ph-in') { const v = e.target.value; e.target.value = ''; sendText(phoneChat, v); } });
  $('ph-home').addEventListener('click', () => { if (phoneView === 'home') closePhone(); else { phoneView = 'home'; renderPhone(); } });
  $('gb-phone').addEventListener('click', togglePhone); $('gb-menu').addEventListener('click', () => toggleMenu());

  /* ---------- menu: ovládání, zvuk, grafika, hra ---------- */
  const menuEl = document.createElement('div'); menuEl.id = 'g-menu'; cv.parentNode.appendChild(menuEl); let menuTab = 'ovl';
  function toggleMenu(force) {
    if (st.mode !== 'drive' && st.mode !== 'foot' && st.mode !== 'sleep') return; paused = force === undefined ? !paused : force; menuEl.classList.toggle('on', paused); if (paused) { closePhone(); renderMenu(); } else saveOpts();
  }
  function renderMenu() {
    const T2 = [['ovl', 'Ovládání'], ['zvuk', 'Zvuk'], ['graf', 'Grafika'], ['hra', 'Hra']]; let b = '';
    if (menuTab === 'ovl') b = `<table><tr><td>W / ↑ · S / ↓</td><td>Plyn · brzda a zpátečka</td></tr><tr><td>A / D · ← / →</td><td>Zatáčení</td></tr><tr><td>Mezerník</td><td>Blinkr</td></tr><tr><td>C</td><td>Kamera (zvenku / z kabiny)</td></tr>
<tr><td>E</td><td>Vystoupit z auta / nastoupit</td></tr><tr><td>F</td><td>Natankovat u stojanu (za peníze)</td></tr><tr><td>Z</td><td>Jít spát (auto v zeleném poli u značky P na benzince)</td></tr>
<tr><td>T</td><td>Telefon: objednávky, kontakty, zprávy</td></tr><tr><td>Pěšky</td><td>WASD chůze · Shift běh · táhni myší nebo ← → pro kameru</td></tr><tr><td>M</td><td>Zvuk zapnout / vypnout</td></tr><tr><td>Esc</td><td>Toto menu</td></tr><tr><td>Mobil</td><td>Volant a pedály vlevo/vpravo, joystick při chůzi, tlačítka 📱 a ☰ nahoře</td></tr></table>`;
    else if (menuTab === 'zvuk') b = `<label><span>Hlasitost</span><input type="range" min="0" max="100" data-vol="master" value="${Math.round(VOL.master * 100)}"></label><label><span>Motor</span><input type="range" min="0" max="100" data-vol="engine" value="${Math.round(VOL.engine * 100)}"></label>
<label><span>Vítr a déšť</span><input type="range" min="0" max="100" data-vol="amb" value="${Math.round(VOL.amb * 100)}"></label><label><span>Efekty a zprávy</span><input type="range" min="0" max="100" data-vol="fx" value="${Math.round(VOL.fx * 100)}"></label><label><span>Ztlumit vše</span><input type="checkbox" id="m-mute" ${AU.mute ? 'checked' : ''}></label>`;
    else if (menuTab === 'graf') { const o = (v, t, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
      b = `<label><span>Rozlišení</span><select id="m-res">${o('auto', 'Auto (nativní, nejostřejší)', resKey)}${o('low', '720p', resKey)}${o('high', '1080p', resKey)}${o('ultra', '1440p', resKey)}</select></label>
<label><span>Efekty (bloom…)</span><input type="checkbox" id="m-fx" ${fxOn ? 'checked' : ''} ${composer ? '' : 'disabled'}></label><label><span>Ostrost obrazu</span><input type="range" min="0" max="100" id="m-sharp" value="${Math.round(sharp * 100)}"></label>
<label><span>Počasí</span><select id="m-wx">${o('auto', 'Automaticky', weatherMode)}${o('clear', 'Jasno', weatherMode)}${o('rain', 'Déšť', weatherMode)}${o('fog', 'Mlha', weatherMode)}</select></label>
<label><span>Rychlost času</span><select id="m-ts">${o(0, 'Zastaveno', tspeed)}${o(.5, 'Pomalu', tspeed)}${o(1, 'Normálně (den ≈ 18 min)', tspeed)}${o(2, 'Rychle', tspeed)}</select></label>`; }
    else b = `<p>Den ${dayOf()} · ${fmtTime()} · 💰 ${st.money} Kč · splněno zakázek: ${STATS.jobs}</p><p>Hra se ukládá sama (peníze, den, zprávy). Spaním na benzince přeskočíš noc a začne nový den.</p><div class="mrow"><button class="mbtn main" data-m="resume">Pokračovat</button><button class="mbtn" data-m="save">Uložit teď</button><button class="mbtn" data-m="new">Nová hra</button></div>`;
    menuEl.innerHTML = `<div class="mp"><h3>Menu</h3><div class="tabs">${T2.map(t => `<button data-tab="${t[0]}" class="${menuTab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>${b}<div class="mrow"><button class="mbtn main" data-m="resume">Zavřít (Esc)</button></div></div>`;
  }
  menuEl.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('button'); if (!t) return;
    if (t.dataset.tab) { menuTab = t.dataset.tab; renderMenu(); } else if (t.dataset.m === 'resume') toggleMenu(false);
    else if (t.dataset.m === 'save') { saveGame(); showToast('Uloženo.'); } else if (t.dataset.m === 'new') { if (confirm('Opravdu začít novou hru? Smaže se uložený postup.')) { newGame(); toggleMenu(false); } }
  });
  menuEl.addEventListener('input', e => {
    const t = e.target; if (t.dataset.vol) VOL[t.dataset.vol] = t.value / 100; else if (t.id === 'm-sharp') sharp = t.value / 100; saveOpts();
  });
  menuEl.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'm-mute') AU.mute = t.checked; else if (t.id === 'm-fx') { if (composer) setFx(t.checked); } else if (t.id === 'm-res') setRes(t.value);
    else if (t.id === 'm-wx') weatherSet(t.value); else if (t.id === 'm-ts') { tspeed = +t.value; WT.mul = tspeed; } saveOpts(); renderMenu();
  });

  /* ---------- čas, nový den, spánek, ukládání ---------- */
  function timeTick(dt) {
    if (st.mode === 'drive' || st.mode === 'foot') {
      WT.abs += dt * WT.scale * WT.mul; if (dayOf() !== lastDay) lastDay = dayOf();
      if (weatherMode === 'auto' && WT.abs >= wx.next) { const r = Math.random(), nm = r < .6 ? 'golden' : r < .85 ? 'rain' : 'fog'; wx.next = WT.abs + 120 + Math.random() * 240; if (nm !== mood) { mood = nm; applyWeather(); } }
      tAcc += dt; if (tAcc > .15) { tAcc = 0; timeApply(); }
      saveT += dt; if (saveT > 8) { saveT = 0; saveGame(); }
    } else timeApply();
    if (phoneOpen && ((tAcc === 0) || false)) { const e = $('ph-time'); if (e) e.textContent = fmtTime(); }
  }
  function trySleep() {
    if (st.mode !== 'drive') return;
    const inBay = Math.abs(st.x - BX) < 1.7 && Math.abs(st.z - BZ) < 2.6 && Math.abs(Math.cos(st.psi)) > .85 && Math.abs(st.v) < 1.2;
    if (!inBay) { tip('Zaparkuj v zeleném poli u značky P na benzince a stiskni Z.', 4); return; }
    closePhone(); st.mode = 'sleep'; st.v = 0; st.sleep = 0; st.sleepT = 0; st.done = 0; st.sleepFrom = WT.abs; st.wakeAt = Math.floor(WT.abs / 1440) * 1440 + 7 * 60 + (hourOf() >= 7 ? 1440 : 0); saveGame();
  }
  function saveGame() {
    try { const ch = {}; CONTACTS.forEach(c => ch[c.id] = { log: CHAT[c.id].log.slice(-40), unread: CHAT[c.id].unread, done: CHAT[c.id].done, opts: CHAT[c.id].opts ? CHAT[c.id].opts.id : null });
      localStorage.setItem('kotlikSave2', JSON.stringify({ money: st.money, abs: WT.abs, fuel: st.fuel, jobs: STATS.jobs, chat: ch })); } catch (e) { }
  }
  function applySave() {
    let d = null; try { d = JSON.parse(localStorage.getItem('kotlikSave2') || 'null'); } catch (e) { } if (!d) return;
    st.money = d.money || 0; WT.abs = d.abs || 8 * 60; st.fuel = clamp(d.fuel == null ? 100 : d.fuel, 0, 100); STATS.jobs = d.jobs || 0; lastDay = dayOf(); wx.next = 0;
    CONTACTS.forEach(c => { const s = d.chat && d.chat[c.id]; if (s) { CHAT[c.id].log = s.log || []; CHAT[c.id].unread = s.unread || 0; CHAT[c.id].done = s.done || {}; CHAT[c.id].opts = s.opts ? BEATS.find(b => b.id === s.opts) || null : null; } }); badge(); timeApply();
  }
  function newGame() {
    try { localStorage.removeItem('kotlikSave2'); } catch (e) { } WT.abs = 8 * 60; STATS.jobs = 0; lastDay = 1; wx.next = 0;
    CONTACTS.forEach(c => CHAT[c.id] = { log: [], unread: 0, opts: null, done: {}, typing: false }); reset(); st.mode = 'drive'; badge(); closePhone(); timeApply();
  }
  function uiSync() { const on = st.mode === 'drive' || st.mode === 'foot' || st.mode === 'sleep'; btnsEl.style.display = on ? 'flex' : 'none'; if (!on) { closePhone(); if (paused) { paused = false; menuEl.classList.remove('on'); } } }
  badge(); try { if (localStorage.getItem('kotlikSave2')) $('g-start').textContent = 'Pokračovat'; } catch (e) { }

  function update(dt) {
    st.t += dt; skyU.time.value = st.t; windU.value = st.t; if (st.tipT > 0) st.tipT -= dt; if (st.bumpT > 0) st.bumpT -= dt;
    if (act.exit) { act.exit = 0; if (st.mode === 'drive' && Math.abs(st.v) < 1.6) exitCar(); else if (st.mode === 'foot' && Math.hypot(fs.x - st.x, fs.z - st.z) < 3.8) enterCar(); }
    timeTick(dt); if (act.sleep) { act.sleep = 0; trySleep(); }
    if (st.mode === 'drive' || st.mode === 'foot') beatsTick(dt);
    if (gmode === 'job' && (st.mode === 'drive' || st.mode === 'foot')) jobTick(dt); else act.fuel = 0;
    if (gmode === 'job' && (st.mode === 'drive' || st.mode === 'foot')) { st.s = nearestS(st.x, st.z); st.B = st.x > 20 && Math.abs(st.z - ZB) < 14; }
    const fx = -Math.sin(st.psi), fz = -Math.cos(st.psi);
    const slope = (ground(st.x + fx * 2.3, st.z + fz * 2.3) - ground(st.x - fx * 2.3, st.z - fz * 2.3)) / 4.6;
    if (st.mode === 'drive') {
      st.time += dt; const gas = keys.gas;
      if (keys.tap) { st.blink = !st.blink; keys.tap = 0; }
      if (st.fuel > 0) { st.fuel = Math.max(0, st.fuel - dt * gas * .35); if (st.fuel === 0) { st.rust = true; tip('Došla nafta! Oktávka jede na rez.', 4); } }
      const off = !roadAt(st.x, st.z), sg = Math.sign(st.v);
      let a = gas * (st.fuel > 0 ? 7.5 : 5.2) - .27 * st.v - .6 * sg - slope * 20 - (off ? .5 * st.v + .8 * sg : 0);
      if (keys.brake) { if (st.v > .3) { a -= 13; st.revT = 0; } else { st.revT += dt; if (st.revT > .4) a -= 3.2; else { st.v = 0; a = 0; } } } else st.revT = 0;
      if (gas && st.v <= 0 && a < 0 && st.v > -.2) a = 0;
      if (!gas && !keys.brake && Math.abs(st.v) < .4) { st.v = 0; a = 0; }
      st.v = clamp(st.v + a * dt, -4, 40);
      const want = (keys.left ? 1 : 0) - (keys.right ? 1 : 0); st.steer += (want - st.steer) * Math.min(1, dt * 7);
      st.delta = st.steer * .5 / (1 + Math.abs(st.v) / 9);
      st.psi += st.v * Math.tan(st.delta) / 2.5 * dt; st.x += fx * st.v * dt; st.z += fz * st.v * dt; st.wheel += st.v * dt / .32;
      if (gas && Math.random() < dt * 14) puff(false); else if (st.rust && st.v > .5 && Math.random() < dt * 8) puff(true);
      if (gmode === 'story') {
      if (!st.B) {
        st.s = nearestS(st.x, st.z);
        if (!st.sig && st.s > LA - 60) { st.sig = true; if (st.blink) tip('Blinkr zapnutý, výborně.', 2.5); else { st.penalty += 5; tip('Bez blinkru! +5 s trestných.', 3); } }
        if (st.x > 14 && Math.abs(st.z - ZB) < 6) { st.B = true; st.blink = false; tip('Odbočeno na státovku. KM Prona je vlevo před tebou.', 4); }
        else if (st.x < -14 && Math.abs(st.z - ZB) < 6) end('Špatným směrem', 'KM Prona je na východě. Na státovku odboč doleva.');
        else if (st.z > ZB + 30 && Math.abs(st.x) < 20) end('Minul jsi odbočku', 'Jedeš po vedlejší silnici. Na křižovatce zatoč doleva na státovku.');
      } else {
        if (Math.abs(st.x - BX) < 1.1 && Math.abs(st.z - BZ) < 2 && Math.abs(Math.cos(st.psi)) > .9 && Math.abs(st.v) < 1.2) { st.mode = 'sleep'; st.v = 0; st.tipT = 0; }
        else if (st.x > SX + 110 && onB(st.x, st.z)) end('Minul jsi benzinku', 'KM Prona zůstala za tebou. Odbočka je vlevo ze středního pruhu.');
        else if (st.x < -30) end('Špatným směrem', 'Jedeš zpátky. KM Prona je na východě.');
        if (!st.wrong && st.x < SX - 20 && distPath(st.x, st.z, slips[1]) < 3.4 && fz < -.4) { st.wrong = true; st.penalty += 5; tip('To je výjezd! Vjezd je z východní strany. +5 s.', 3.5); }
      }
      if ((dRoad(st.x, st.z) > 45 && dStat(st.x, st.z) > 3) || st.z > ZB + 90) end('Sjel jsi z cesty', 'Oktávka ráda jezdí po silnici. Zkus to znovu a drž se asfaltu.');
      } else if (st.x < -240 || st.x > 770 || st.z < -1690 || st.z > ZB + 90) { st.x = clamp(st.x, -240, 770); st.z = clamp(st.z, -1690, ZB + 90); st.v *= .5; }
      const me = circ(st.x, st.z, st.psi);
      for (const p of parked) { const h = hit(me, p.circ); if (h) { const l = Math.hypot(h[0], h[1]) || 1, push = 1.95 - l; st.x += h[0] / l * push; st.z += h[1] / l * push; st.v = 0; if (st.bumpT <= 0) { st.bumpT = 1.5; sfx.bump(); if (gmode === 'job') { st.money = Math.max(0, st.money - 15); tip('Šrám o auto! -15 Kč', 2.5); } else { st.penalty += 3; tip('Šrám o zaparkované auto! +3 s.', 2.5); } } } }
    } else if (st.mode === 'foot') {
      footUpdate(dt);
    } else if (st.mode === 'sleep') {
      st.sleep = Math.min(1, st.sleep + dt / 4); st.sleepT += dt; st.v = 0; { const pr = clamp(st.sleepT / 7, 0, 1), ee = pr * pr * (3 - 2 * pr); WT.abs = lerp(st.sleepFrom, st.wakeAt, ee); }
      if (photoOK) { sleepBox.style.display = ''; sleepBox.classList.toggle('on', st.sleep > .4); }
      if (st.sleepT > 8 && !st.done) {
        st.done = 1; WT.abs = st.wakeAt; st.mode = 'drive'; st.sleep = 0; st.sleepT = 0; st.v = 0; sleepBox.classList.remove('on'); timeApply(); lastDay = dayOf();
        showBanner('Dobré ráno!', `Den ${dayOf()} · ${fmtTime()} · máš ${st.money} Kč`, 4500); sfx.beep(); saveGame();
      }
    }
    // provoz
    if (st.mode === 'drive' || st.mode === 'sleep' || st.mode === 'foot') {
      st.tA -= dt; st.tB -= dt;
      if (st.tA <= 0) { st.tA = 5 + Math.random() * 6; if (!st.B && st.s < LA - 40) spawn('A'); }
      if (st.tB <= 0) { st.tB = 3.5 + Math.random() * 4; if (st.s > LA - 260 || st.B) spawn('B'); }
    }
    for (const n of npcs) if (n.on) {
      n.wh += n.v * dt / .32;
      if (n.lane === 'A') { n.s -= n.v * dt; const p = pathAt(n.s); n.x = p.x + p.tz * 1.75; n.z = p.z - p.tx * 1.75; n.psi = Math.atan2(p.tx, p.tz); }
      else { n.x -= n.v * dt; n.z = ZB - laneOff(n.x); }
      pose(n.c, n.x, n.z, n.psi); n.c.wheels.forEach(w => w.g.rotation.z = -n.wh);
      if ((n.lane === 'A' && n.s < Math.max(25, st.s - 90)) || (n.lane === 'B' && n.x < (st.B ? st.x - 90 : -70))) { n.on = false; n.c.car.visible = false; continue; }
      if (st.mode === 'drive' && hit(circ(st.x, st.z, st.psi), circ(n.x, n.z, n.psi))) {
        if (gmode === 'story') end('Bouračka!', 'Do cesty ti vjelo protijedoucí auto. Před odbočením vlevo dej přednost a drž se v pruhu.');
        else { st.money = Math.max(0, st.money - 40); n.on = false; n.c.car.visible = false; st.v = -Math.abs(st.v) * .3; tip('Bouračka! -40 Kč', 3); sfx.bump(); }
      }
    }
    for (const s of puffs) if (s.userData.life > 0) { s.userData.life -= dt * .6; s.position.y += s.userData.vy * dt; s.scale.addScalar(dt * 1.6); s.material.opacity = Math.max(0, s.userData.life) * .5; }
    // hráčovo auto
    const bob = st.v > 1 ? Math.sin(st.wheel * 1.3) * (st.rust ? .02 : .008) : 0;
    pose(P, st.x, st.z, st.psi); car.rotation.x -= keys.brake && st.v > 2 ? .012 : 0; car.updateMatrixWorld(true);
    rig.position.y = bob; rig.rotation.z = -st.steer * st.v * .0035;
    wheels.forEach(w => { w.g.rotation.z = -st.wheel; w.g.rotation.y = w.front ? st.delta : 0; });
    tail.emissiveIntensity = keys.brake && st.v > .5 ? 2.6 : .35;
    const on = st.blink && Math.floor(st.t * 3) % 2 === 0; st.blinkOn = on; if (on !== st.blinkPrev) { st.blinkPrev = on; if (st.blink) sfx.tick(); }
    indL.emissiveIntensity = indR.emissiveIntensity = on ? 3 : 0;
    const hon = (mood === 'fog' || mood === 'rain' || nightV > .25) ? 1 : 0; hlights.forEach(l => l.intensity = hon * (mood === 'fog' || mood === 'rain' ? 5 : 7));
    // při spaní se sundá střecha, sklo zprůhlední a uvnitř je vidět spícího Kotlika
    const sl = st.mode === 'sleep' && st.sleep > .05;
    if (sl !== lastSl) { lastSl = sl; P.sleepSet.visible = sl; P.cabinM.visible = !sl; P.gm.transparent = sl; P.gm.depthWrite = !sl; P.gm.needsUpdate = true; }
    P.gm.opacity = sl ? lerp(1, .2, clamp((st.sleep - .05) * 2, 0, 1)) : 1; P.gm.metalness = sl ? .35 : .9;
    if (P.headRef) P.headRef.rotation.x = .15 + Math.sin(st.t * 1.6) * .02;   // dýchání
    zzz.forEach((s, i) => {
      if (!sl) { s.material.opacity = 0; return; }
      const ph = (st.t * .3 + i / 3) % 1; P.model.localToWorld(tmpV.set(.1 + ph * .15, 1.55 + ph * .8, -.55 - ph * .2)); s.position.copy(tmpV);
      s.scale.setScalar(.12 + ph * .26); s.material.opacity = Math.sin(Math.PI * ph) * .95 * clamp((st.sleep - .3) * 3, 0, 1);
    });
    // střecha a zadní stěna garáže se skryjí, dokud je kamera za autem
    const inG = Math.hypot(st.x - GX, st.z - GZ) < 7.5 && st.mode !== 'idle'; garageHide.forEach(o => o.visible = !inG);
    // kamera
    const cy = car.position.y, f = new T.Vector3(fx, 0, fz), want = new T.Vector3(), tgt = new T.Vector3();
    let kk = 1 - Math.exp(-dt * (st.mode === 'sleep' ? 1.4 : 5));
    if (st.mode === 'idle') { const sw = Math.sin(st.t * .35) * 3.5; want.set(st.x + f.x * 8.5 - f.z * sw, cy + 2 + Math.sin(st.t * .2) * .4, st.z + f.z * 8.5 + f.x * sw); tgt.set(st.x, cy + 1, st.z); }
    else if (st.mode === 'sleep') {   // pomalý průjezd kamery vlevo vpředu před autem: obličej spícího Kotlika
      const sw = Math.sin(st.t * .2); P.model.localToWorld(want.set(2.3 + sw * .35, 1.7, -2.4 + sw * .35)); P.model.localToWorld(tgt.set(-.05, 1.22, -.45));
    }
    else if (st.mode === 'foot') {
      const cyw = fs.camYaw, dd = 4.3, ffx = -Math.sin(cyw), ffz = -Math.cos(cyw);
      want.set(fs.x - ffx * dd * .95, fs.y + 1.6 + dd * .3, fs.z - ffz * dd * .95); want.y = Math.max(want.y, ground(want.x, want.z) + .8); tgt.set(fs.x + ffx * 2, fs.y + 1.45, fs.z + ffz * 2); kk = 1 - Math.exp(-dt * 10);
    }
    else if (camMode === 1 && st.mode === 'drive') { P.model.localToWorld(want.set(1.15, 1.2, 0)); tgt.set(want.x + f.x * 25, want.y + f.y - .6 + car.rotation.x * 25, want.z + f.z * 25); kk = 1; }
    else {
      const d = 7.2 + Math.max(0, st.v) * .05; want.set(st.x - f.x * d, cy + 3 + st.v * .02, st.z - f.z * d); tgt.set(st.x + f.x * 12, cy + 1.4, st.z + f.z * 12);
      if (st.rust && st.v > 1) { want.x += (Math.random() - .5) * .04; want.y += (Math.random() - .5) * .04; }
    }
    if (!camInit) { cpos.copy(want); look.copy(tgt); camInit = true; }
    cpos.lerp(want, kk); look.lerp(tgt, kk); camera.position.copy(cpos); camera.lookAt(look);
    camera.fov = st.mode === 'sleep' ? lerp(52, 36, sm(0, 1, st.sleep)) : (camMode === 1 ? 62 : 52) + Math.min(Math.abs(st.v), 28) * .35; camera.updateProjectionMatrix();
    sun.target.position.copy(car.position); sun.position.copy(car.position).addScaledVector(SUN, 90);
    moonL.position.copy(car.position).add(skyU.moon.value.clone().multiplyScalar(90)); moonL.target.position.copy(car.position); moonL.target.updateMatrixWorld();
    sky.position.copy(camera.position);
    computeHint(dt); charUpdate(); audioUpdate(); rainUpdate(dt); hud(); if (++frame % 3 === 0) drawMap();
  }

  /* ---------- HUD a minimapa ---------- */
  const hSpd = $('h-spd'), hFuel = $('h-fuel'), hFuelT = $('h-fuelt'), hProg = $('h-prog'), hTip = $('h-tip'), hBlink = $('h-blink');
  const mm = $('g-map'), mc = mm && mm.getContext && mm.getContext('2d'), MS = .34;
  function drawMap() {   // mapa se otáčí podle auta: tvůj směr jízdy je vždy nahoru
    if (!mc) return; mc.save(); mc.clearRect(0, 0, 160, 180); mc.fillStyle = 'rgba(16,18,20,.8)'; mc.fillRect(0, 0, 160, 180); mc.beginPath(); mc.rect(0, 0, 160, 180); mc.clip();
    const fo = st.mode === 'foot', mx = fo ? fs.x : st.x, mz = fo ? fs.z : st.z, my = fo ? fs.camYaw : st.psi;
    mc.translate(80, 128); mc.rotate(my); mc.scale(MS, MS); mc.translate(-mx, -mz);
    mc.lineJoin = 'round'; mc.lineWidth = 9; mc.strokeStyle = '#8c9298';
    mc.beginPath(); pathA.forEach((p, i) => i ? mc.lineTo(p[0], p[2]) : mc.moveTo(p[0], p[2])); mc.stroke();
    mc.beginPath(); mc.moveTo(-60, ZB); mc.lineTo(520, ZB); mc.moveTo(0, ZB); mc.lineTo(-12, ZB + 75); mc.stroke();
    mc.fillStyle = '#3d6fb8'; mc.fillRect(SX - 58, ZB - 48, 110, 31); mc.fillStyle = '#6ff09a'; mc.fillRect(BX - 5, BZ - 5, 10, 10);
    mc.fillStyle = '#e8574a'; npcs.forEach(n => { if (n.on) mc.fillRect(n.x - 4, n.z - 4, 8, 8); });
    if (JOB.cur) { mc.fillStyle = '#ffd21f'; mc.beginPath(); mc.arc(JOB.cur.target[0], JOB.cur.target[1], 14, 0, 7); mc.fill(); }
    if (fo) { mc.fillStyle = '#6fd0ff'; mc.fillRect(st.x - 5, st.z - 5, 10, 10); }
    mc.restore();
    mc.fillStyle = '#ffd21f'; mc.beginPath(); mc.moveTo(80, 118); mc.lineTo(86, 135); mc.lineTo(74, 135); mc.closePath(); mc.fill();
  }
  function hud() {
    hSpd.textContent = Math.round(Math.abs(st.v) * 3.6); hFuel.style.width = (st.fuel > 0 ? st.fuel / FUEL * 100 : 100) + '%'; hFuel.classList.toggle('rust', st.fuel <= 0);
    hFuelT.textContent = st.fuel > 0 ? `Nafta ${Math.round(st.fuel)} %` : 'Nafta 0 %, jedeš na rez'; hBlink.classList.toggle('on', st.blink);
    const p = !st.B ? clamp(st.s / LA, 0, 1) * .5 : .5 + clamp((st.x - 14) / (SX + 62 - 14), 0, 1) * .5; hProg.style.left = p * 100 + '%';
    let s = '';
    if (st.mode === 'drive') {
      if (st.tipT > 0) s = st.tip;
      else if (st.time < 6) s = 'Vyjeď z garáže: W plyn, S brzda a zpátečka, A/D zatáčení, mezerník blinkr, C kamera';
      else if (!st.B && st.s > S0 - 40 && st.s < S0 + 20 && st.time < 40) s = 'Hlavní ulice ve Vrbčanech. Pokračuj dolů z vesnice.';
      else if (!st.B && st.s > LA - 230 && st.s < LA - 60 && !st.blink) s = 'Křižovatka. Zpomal (S), zapni blinkr (mezerník) a zatoč vlevo (A) na státovku.';
      else if (st.B && st.x > SX - 190 && st.x < SX + 80 && st.z > ZB - 8) s = 'KM Prona vlevo. Zařaď se do prostředního pruhu, dej přednost protijedoucím a odboč vlevo vjezdem.';
      else if (st.B && onApron(st.x, st.z)) s = 'Zajeď do zeleného pole u značky P. Zpátečka: drž S.';
    }
    if (st.mode === 'foot') s = st.tipT > 0 ? st.tip : st.hint; else if (st.mode === 'drive' && !s && st.hint) s = st.hint;
    hTip.textContent = s; hTip.classList.toggle('on', !!s); hudJob(); touchSync(); uiSync();
  }

  /* ---------- ovládání: WASD + mezerník ---------- */
  const map = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  addEventListener('keydown', e => {
    const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.code === 'Escape') { if (phoneOpen) closePhone(); else toggleMenu(); return; }
    if (typing) return;
    if (e.code === 'KeyM' && !e.repeat) { AU.mute = !AU.mute; saveOpts(); }
    if (paused) return;
    if (e.code === 'KeyT' && !e.repeat && (st.mode === 'drive' || st.mode === 'foot')) { togglePhone(); e.preventDefault(); return; }
    if (phoneOpen) return;
    if (st.mode !== 'drive' && st.mode !== 'foot') return;
    if (st.mode === 'foot' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { keys[e.code === 'ArrowLeft' ? 'camL' : 'camR'] = 1; e.preventDefault(); return; }
    if (map[e.code]) { keys[map[e.code]] = 1; e.preventDefault(); }
    if (e.code === 'Space') { if (!e.repeat && st.mode === 'drive') keys.tap = 1; e.preventDefault(); }
    if (e.code === 'KeyC' && !e.repeat) camMode = 1 - camMode;
    if (e.code === 'KeyE' && !e.repeat) act.exit = 1;
    if (e.code === 'KeyF' && !e.repeat) act.fuel = 1;
    if (e.code === 'KeyZ' && !e.repeat) act.sleep = 1;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = 1;
  });
  addEventListener('keyup', e => {
    if (map[e.code]) keys[map[e.code]] = 0;
    if (e.code === 'ArrowLeft') keys.camL = 0; if (e.code === 'ArrowRight') keys.camR = 0;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = 0;
  });
  document.querySelectorAll('.g-pad button').forEach(b => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = 1; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => { if (k !== 'tap') keys[k] = 0; }));
  });
  // volby v úvodní nabídce: auto, čas, rozlišení, efekty; vzhled tlačítek se vždy překreslí ze stavu
  const bFx = $('g-fx');
  function refreshOpts() {
    document.querySelectorAll('.g-sk button').forEach(b => b.classList.toggle('on', b.dataset.skin === skin));
    document.querySelectorAll('.g-mo button').forEach(b => b.classList.toggle('on', (b.dataset.mood === 'golden' ? 'clear' : b.dataset.mood) === weatherMode));
    document.querySelectorAll('.g-gm button').forEach(b => b.classList.toggle('on', b.dataset.gm === gmode));
    document.querySelectorAll('.g-rs button').forEach(b => b.classList.toggle('on', b.dataset.res === resKey));
    if (bFx) { bFx.textContent = 'Efekty: ' + (composer ? (fxOn ? 'zap' : 'vyp') : 'nedostupné'); bFx.classList.toggle('on', !!composer && fxOn); }
    saveOpts();
  }
  $('g-ov').addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (b.dataset.skin) { skin = b.dataset.skin; applySkin(skin); }
    else if (b.dataset.mood) { weatherSet(b.dataset.mood === 'golden' ? 'clear' : b.dataset.mood); }
    else if (b.dataset.res) { setRes(b.dataset.res); }
    else if (b.id === 'g-fx') { if (composer) setFx(!fxOn); }
    else return;
    refreshOpts();
  });
  if (composer) setFx(saved.fx !== false);
  setRes(resKey); timeApply(); refreshOpts();
  $('g-start').addEventListener('click', () => { audioInit(); reset(); applySave(); st.mode = 'drive'; $('g-ov').classList.add('hide'); $('g-start').blur(); tip('Vytáhni telefon (T) a vyber si objednávku. Esc = menu.', 5); });
  new IntersectionObserver(e => vis = e[0].isIntersecting).observe(cv);
  { let rzT = 0; if (window.ResizeObserver) new ResizeObserver(() => { if (resKey !== 'auto') return; clearTimeout(rzT); rzT = setTimeout(() => { const d = resDims('auto'); if (d[0] !== cv.width) setRes('auto'); }, 200); }).observe(cv); }

  function loop(ts) {
    const dt = clamp((ts - last) / 1000 || 0, 0, .05); last = ts;
    if (vis) {
      update(paused ? 0 : dt);
      if (fxOn && composer) { finalPass.uniforms.exposure.value = renderer.toneMappingExposure; finalPass.uniforms.sharp.value = sharp; finalPass.uniforms.time.value = st.t % 10; composer.render(); }
      else renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
  }
  reset(); requestAnimationFrame(loop);
})();
