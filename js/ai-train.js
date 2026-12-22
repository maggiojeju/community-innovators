// AI 학습 화면: 클래스 이름 → 사진 찍기 → 학습하기 → 시험하기 → 저장하기(링크)
// 화면 전체를 덮어서, 선생님이 슬라이드를 넘겨도 하던 학습이 사라지지 않아요.
import { el, toast, copyText } from "./ui.js";
import { loadNet, embed, train, predict, pack, square } from "./ai-core.js";
import { camera, bars, COLORS } from "./ai-cam.js";

const MIN = 5, GOOD = 20, MAX = 60;
const blank = () => ({ name: "", pics: [] }); // pics: { thumb, f(특징) }
const KEEP = new Map(); // 닫았다 다시 열어도 남게. 이 화면(메모리)에만 있고 새로고침하면 사라져요.
export const clearTrainer = () => KEEP.clear();

// o: { key, save(data) → 링크, first(처음 넣을 클래스 이름들) }. save가 없으면 연습 화면.
export function openTrainer(o) {
  let st = KEEP.get(o.key);
  if (!st) { st = { cls: [blank(), blank()], w: null, labels: [], url: "" }; (o.first || []).slice(0, 4).forEach((n, i) => { st.cls[i] = st.cls[i] || blank(); st.cls[i].name = n; }); KEEP.set(o.key, st); }
  let alive = true, ready = false, busy = false, hold = null;
  const cam = camera();
  const left = el("div", { class: "ai-left" }), out = el("div"), list = el("div", { class: "ai-list" }), foot = el("div", { class: "ai-foot" });
  const note = el("p", { class: "ai-note" }, "AI를 불러오는 중… 처음에는 조금 걸려요.");
  left.append(cam.box, note, out);
  const page = el("div", { class: "ai-page" },
    el("header", { class: "ai-top" }, el("b", {}, "🤖 AI 가르치기"), el("span", { class: "muted small" }, "사진은 저장하지 않아요. 얼굴 대신 그림이나 물건을 찍어요."), o.noClose ? null : el("button", { class: "btn small", onclick: close }, "✕ 닫기")),
    el("div", { class: "ai-main" }, left, el("div", { class: "ai-right" }, list, foot)));
  document.body.append(page); document.body.classList.add("ai-open");
  const guard = (e) => { if (st.cls.some((c) => c.pics.length) && !st.url) e.preventDefault(); };
  addEventListener("beforeunload", guard);

  function close() {
    alive = false; stopHold(); cam.stop(); page.remove(); document.body.classList.remove("ai-open");
    removeEventListener("beforeunload", guard); if (o.onClose) o.onClose();
  }

  // 찍은 사진을 차례로 특징으로 바꿔요. 느린 태블릿에서도 찍기는 밀리지 않게 줄을 세워요.
  const queue = [];
  let working = false, times = [];
  async function work() {
    if (working || !ready) return; working = true;
    while (alive && queue.length) {
      const { c, pic, canvas } = queue.shift();
      if (!c.pics.includes(pic)) continue; // 그 사이에 지운 사진
      try { const t = performance.now(); pic.f = await embed(canvas); times.push(performance.now() - t); }
      catch (e) { console.error(e); c.pics = c.pics.filter((x) => x !== pic); note.textContent = "사진 하나를 읽지 못해 뺐어요."; }
      if (!queue.length) drawFoot();
    }
    working = false; if (alive) drawFoot();
  }
  function add(c, canvas) {
    if (c.pics.length >= MAX) { stopHold(); toast(`사진은 클래스마다 ${MAX}장까지예요`); return false; }
    const t = document.createElement("canvas"); t.width = t.height = 72; t.getContext("2d").drawImage(canvas, 0, 0, 72, 72);
    const pic = { thumb: t, f: null };
    c.pics.push(pic); queue.push({ c, pic, canvas }); stale(); c.draw(); work();
    return true;
  }
  // 사진이나 이름이 바뀌면 다시 학습해야 해요
  function stale() { if (st.w) { st.w = null; st.url = ""; out.replaceChildren(); } drawFoot(); }

  function startHold(c) {
    stopHold();
    const snap = () => { const s = cam.shot(); if (!s) { stopHold(); toast("카메라가 켜지면 찍을 수 있어요"); return; } add(c, s); };
    hold = setInterval(snap, 200); snap();
  }
  function stopHold() { clearInterval(hold); hold = null; }

  function drawList() {
    list.replaceChildren(...st.cls.map((c, i) => {
      const cnt = el("b", { class: "ai-cnt" }), th = el("div", { class: "ai-thumbs" });
      const name = el("input", { maxlength: "20", autocomplete: "off", placeholder: ["예: 종이", "예: 플라스틱", "예: 캔", "예: 아무것도 없음"][i], "aria-label": `클래스 ${i + 1} 이름` });
      name.value = c.name; name.oninput = () => { c.name = name.value; if (st.w) stale(); else drawFoot(); };
      const shoot = el("button", { class: "btn primary ai-shoot", type: "button", style: `background:${COLORS[i]};border-color:${COLORS[i]}` }, "📷 꾹 누르고 찍기");
      shoot.onpointerdown = (e) => { e.preventDefault(); if (busy) return; try { shoot.setPointerCapture(e.pointerId); } catch {} startHold(c); };
      shoot.onpointerup = shoot.onpointercancel = shoot.onlostpointercapture = stopHold;
      shoot.oncontextmenu = (e) => e.preventDefault();
      shoot.onkeydown = (e) => { if ((e.key === " " || e.key === "Enter") && !busy) { e.preventDefault(); const s = cam.shot(); if (s) add(c, s); } };
      const file = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
      file.onchange = async () => { for (const f of [...file.files]) { try { const b = await createImageBitmap(f); if (!add(c, square(b, b.width, b.height))) break; } catch { toast("사진을 읽지 못했어요"); } } file.value = ""; };
      c.draw = () => {
        const n = c.pics.length;
        cnt.textContent = `${n}장` + (n >= GOOD ? " 👍" : ""); cnt.style.color = n >= GOOD ? "var(--green)" : "";
        th.replaceChildren(...c.pics.slice(-12).reverse().map((p) => { const b = el("button", { type: "button", class: "ai-th", title: "눌러서 이 사진 빼기", onclick: () => { if (busy) return; c.pics = c.pics.filter((x) => x !== p); stale(); c.draw(); } }); b.append(p.thumb); return b; }));
      };
      c.draw();
      return el("div", { class: "ai-cls", style: `border-color:${COLORS[i]}` },
        el("div", { class: "row nowrap" }, el("span", { class: "ai-no", style: `background:${COLORS[i]}` }, String(i + 1)), name, cnt),
        el("div", { class: "row" }, shoot, el("button", { class: "btn small ghost", type: "button", onclick: () => !busy && file.click() }, "🖼 사진 고르기"),
          el("button", { class: "btn small ghost", type: "button", onclick: () => { if (!busy && c.pics.length && confirm("이 클래스 사진을 모두 지울까요?")) { c.pics = []; stale(); c.draw(); } } }, "모두 지우기"),
          st.cls.length > 2 ? el("button", { class: "btn small ghost", type: "button", onclick: () => { if (!busy && (!c.pics.length || confirm("이 클래스를 뺄까요?"))) { st.cls.splice(i, 1); stale(); drawList(); } } }, "클래스 빼기") : null, file), th);
    }), st.cls.length < 4 ? el("button", { class: "btn", type: "button", onclick: () => { if (busy) return; st.cls.push(blank()); stale(); drawList(); } }, "＋ 클래스 더하기 (예: 아무것도 없음)") : "");
  }

  function why() {
    if (!ready) return "AI를 불러오는 중이에요…";
    const names = st.cls.map((c) => c.name.trim());
    if (names.some((n) => !n)) return "클래스 이름을 모두 써요.";
    if (new Set(names).size < names.length) return "클래스 이름이 서로 달라야 해요.";
    const few = st.cls.find((c) => c.pics.length < MIN);
    if (few) return `'${few.name.trim()}' 사진을 ${MIN}장 넘게 찍어요. (${GOOD}장 넘으면 더 잘 맞혀요)`;
    if (queue.length || st.cls.some((c) => c.pics.some((p) => !p.f))) return "찍은 사진을 AI가 살펴보는 중이에요…";
    return "";
  }
  function drawFoot() {
    if (busy) return;
    if (st.w) {
      const save = el("button", { class: "btn primary big", type: "button", onclick: doSave }, st.url ? "다시 저장하기" : "💾 저장하고 링크 만들기");
      foot.replaceChildren(el("p", { class: "lead" }, "학습 끝! 카메라로 비춰서 시험해 봐요. 틀리면 그 사진을 더 찍고 다시 학습해요."),
        o.save ? save : el("p", { class: "muted" }, "연습 화면이라 저장하지 않아요."),
        st.url ? el("div", { class: "linkcard" }, el("p", { class: "flabel" }, "🔗 내 AI 모델 링크"), el("code", {}, st.url),
          el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: () => copyText(st.url, "모델 링크를 복사했어요") }, "링크 복사"), el("a", { class: "btn ghost", href: st.url, target: "_blank", rel: "noopener" }, "열어 보기 ↗")), el("p", { class: "muted" }, "[링크 복사] → [닫기] → '내 AI 모델 링크 제출' 칸에 붙여넣고 제출해요.")) : "");
      return;
    }
    const y = why();
    foot.replaceChildren(el("button", { class: "btn primary big", type: "button", disabled: !!y, onclick: doTrain }, "🧠 학습하기"), el("p", { class: "muted" }, y || "준비됐어요. [학습하기]를 눌러요."));
  }

  async function doTrain() {
    if (busy || why()) return;
    busy = true; stopHold();
    const bar = el("i"), t = performance.now(); foot.replaceChildren(el("p", { class: "lead" }, "AI가 배우는 중…"), el("span", { class: "bt ai-prog" }, bar));
    try {
      const w = await train(st.cls.map((c) => c.pics.map((p) => p.f)), (r) => (bar.style.width = r * 100 + "%"));
      st.w = w; st.labels = st.cls.map((c) => c.name.trim()); st.url = "";
      st.sec = (performance.now() - t) / 1000;
    } catch (e) { console.error(e); toast("학습하지 못했어요. 다시 눌러 봐요."); }
    busy = false; if (!alive) return;
    drawFoot(); test();
  }

  let loop = 0;
  async function test() {
    const my = ++loop; if (!st.w) return;
    const b = bars(st.labels); out.replaceChildren(b.box);
    if (!o.save) { const m = times.length ? times.reduce((x, y) => x + y, 0) / times.length : 0; out.append(el("p", { class: "muted small" }, `이 기기 속도: 사진 한 장 ${(m / 1000).toFixed(2)}초 · 학습 ${(st.sec || 0).toFixed(1)}초 · ${window.tf.getBackend()}`)); }
    while (alive && st.w && my === loop) {
      const s = cam.shot(), w = st.w;
      if (s) { try { b.set(predict(w, await embed(s))); } catch (e) { console.warn(e); } }
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  async function doSave() {
    if (busy || !st.w) return;
    busy = true; foot.replaceChildren(el("p", { class: "lead" }, "저장 중…"));
    try { st.url = await o.save({ labels: st.labels, what: st.labels.join(" / "), model: pack(st.w) }); toast("저장했어요. 링크가 생겼어요!"); busy = false; if (alive) drawFoot(); }
    catch (e) { console.error(e); busy = false; if (alive) { drawFoot(); foot.append(el("p", { class: "msg" }, o.err ? o.err(e) : "저장하지 못했어요.")); } }
  }

  drawList(); drawFoot(); cam.start();
  (async function boot() {
    try { await loadNet(); ready = true; if (!alive) return; note.textContent = ""; drawFoot(); work(); test(); }
    catch (e) { console.error(e); if (alive) note.replaceChildren("AI를 불러오지 못했어요. 인터넷을 확인해요. ", el("button", { class: "btn small", onclick: () => { note.textContent = "다시 불러오는 중…"; boot(); } }, "다시 하기")); }
  })();
}
