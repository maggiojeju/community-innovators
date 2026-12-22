// 태블릿 안에서 하는 이미지 학습. 사진은 서버로 보내지 않아요.
// 1) 미리 학습된 MobileNet이 사진을 숫자 1280개(특징)로 바꾸고, 2) 그 숫자로 클래스를 구별하는 마지막 층만 여기서 학습해요.
const V = new URL("../vendor/", import.meta.url).href;
export const SIZE = 224;
const DIM = 1280;

function script(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src; s.onload = res;
    s.onerror = () => { s.remove(); rej(new Error("load " + src)); };
    document.head.appendChild(s);
  });
}

let net = null, loading = null;
// 그래픽 칩(webgl)으로 먼저 해 보고, 안 되거나 값이 이상하면 wasm, cpu 차례로 바꿔요.
export function loadNet() {
  if (!loading) loading = (async () => {
    if (!window.tf) await script(V + "tf/tf.min.js");
    const tf = window.tf;
    const want = new URLSearchParams(location.search).get("backend"); // 시험용: ?backend=wasm
    for (const b of want ? [want] : ["webgl", "wasm", "cpu"]) {
      try {
        if (b === "wasm") { await script(V + "tf/tf-backend-wasm.min.js"); tf.wasm.setWasmPaths(V + "tf/"); }
        if (!(await tf.setBackend(b))) continue;
        await tf.ready();
        net = await tf.loadLayersModel(V + "mobilenet/model.json");
        const f = await embed(testCard()); // 첫 실행은 준비 때문에 느려서 여기서 미리 해 둬요
        if (f.every(Number.isFinite) && f.some((x) => x > 0)) return b;
      } catch (e) { console.warn("backend " + b, e); if (/^load /.test(e.message) && b !== "wasm") throw e; }
      net = null;
    }
    throw new Error("no backend");
  })().catch((e) => { loading = null; throw e; });
  return loading;
}

function testCard() {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = "#c33"; g.fillRect(30, 30, 90, 120); g.fillStyle = "#36c"; g.fillRect(110, 90, 80, 90);
  return c;
}

// 가운데 정사각형만 잘라 224×224로
export function square(src, w, h) {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const s = Math.min(w, h);
  c.getContext("2d").drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
  return c;
}

export async function embed(canvas) {
  const tf = window.tf;
  const t = tf.tidy(() => net.predict(tf.browser.fromPixels(canvas).toFloat().div(127.5).sub(1).expandDims(0)).mean([1, 2]));
  try { return new Float32Array(await t.data()); } finally { t.dispose(); }
}

const softmax = (z) => { const m = Math.max(...z), e = z.map((x) => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map((x) => x / s); };

// sets: 클래스마다 특징 배열 목록. 마지막 층(가중치 w, 치우침 b)을 Adam으로 학습해요.
export async function train(sets, onProgress = () => {}, epochs = 150) {
  const C = sets.length, X = [], Y = [];
  sets.forEach((s, c) => s.forEach((x) => { X.push(x); Y.push(c); }));
  const N = X.length;
  // 특징을 가운데로 모으고 크기를 맞춰요 (끝나면 w, b에 합쳐서 따로 저장하지 않아요)
  const mean = new Float32Array(DIM);
  for (const x of X) for (let j = 0; j < DIM; j++) mean[j] += x[j] / N;
  let v = 0; for (const x of X) for (let j = 0; j < DIM; j++) v += (x[j] - mean[j]) ** 2;
  const sc = 1 / (Math.sqrt(v / (N * DIM)) || 1);
  const Z = X.map((x) => x.map((a, j) => (a - mean[j]) * sc));
  const P = C * (DIM + 1), w = new Float32Array(P), m1 = new Float32Array(P), m2 = new Float32Array(P), g = new Float32Array(P);
  const cw = sets.map((s) => N / (C * s.length)); // 사진 수가 달라도 공평하게
  const LR = 0.002, L2 = 0.002;
  let t0 = performance.now();
  for (let ep = 1; ep <= epochs; ep++) {
    for (let k = 0; k < P; k++) g[k] = k % (DIM + 1) === DIM ? 0 : L2 * w[k];
    for (let i = 0; i < N; i++) {
      const z = Z[i], p = softmax(logits(w, z, C));
      for (let c = 0; c < C; c++) {
        const d = ((p[c] - (Y[i] === c ? 1 : 0)) * cw[Y[i]]) / N, o = c * (DIM + 1);
        for (let j = 0; j < DIM; j++) g[o + j] += d * z[j];
        g[o + DIM] += d;
      }
    }
    const a = 1 - 0.9 ** ep, b = 1 - 0.999 ** ep;
    for (let k = 0; k < P; k++) {
      m1[k] = 0.9 * m1[k] + 0.1 * g[k]; m2[k] = 0.999 * m2[k] + 0.001 * g[k] * g[k];
      w[k] -= (LR * (m1[k] / a)) / (Math.sqrt(m2[k] / b) + 1e-8);
    }
    if (performance.now() - t0 > 60 || ep === epochs) { onProgress(ep / epochs); await new Promise((r) => setTimeout(r)); t0 = performance.now(); }
  }
  for (let c = 0; c < C; c++) {
    const o = c * (DIM + 1);
    for (let j = 0; j < DIM; j++) { w[o + j] *= sc; w[o + DIM] -= w[o + j] * mean[j]; }
  }
  return w;
}

function logits(w, x, C) {
  const out = new Array(C);
  for (let c = 0; c < C; c++) { const o = c * (DIM + 1); let s = w[o + DIM]; for (let j = 0; j < DIM; j++) s += w[o + j] * x[j]; out[c] = s; }
  return out;
}
export const predict = (w, x) => softmax(logits(w, x, w.length / (DIM + 1)));

// 저장용: 숫자 배열 ↔ 글자
export function pack(w) {
  const b = new Uint8Array(w.buffer, w.byteOffset, w.byteLength); let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
export function unpack(s, nLabels) {
  const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  if (b.length !== nLabels * (DIM + 1) * 4) throw new Error("bad model");
  return new Float32Array(b.buffer);
}
