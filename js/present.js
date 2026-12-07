import { anon } from "./fb.js";
import { loadPres, buildPages } from "./pres.js";
import { $, el } from "./ui.js";

const t = Number(new URLSearchParams(location.search).get("t"));
const S = { i: 0, pages: [] };
const edit = new URLSearchParams(location.search).has("edit");

async function load() {
  if (!(t >= 1 && t <= 20)) { $("#stage").replaceChildren(el("p", { class: "pp-loading" }, "모둠 번호가 없는 주소예요.")); return; }
  await anon();
  const m = await loadPres(t);
  document.title = `${m.title} · ${t}모둠 발표문`;
  S.pages = buildPages(m, { showEmpty: edit });
  S.i = Math.min(S.i, S.pages.length - 1);
  show();
}
function show() {
  $("#stage").replaceChildren(S.pages[S.i]);
  $("#ppos").textContent = `${S.i + 1} / ${S.pages.length}`;
  $("#pprev").disabled = S.i === 0; $("#pnext").disabled = S.i >= S.pages.length - 1;
  fit();
}
function go(d) { const n = S.i + d; if (n >= 0 && n < S.pages.length) { S.i = n; show(); } }
function fit() {
  const s = Math.min(innerWidth / 1600, (innerHeight - 56) / 900);
  const st = $("#stage"); st.style.transform = `scale(${s})`;
  st.style.left = `${(innerWidth - 1600 * s) / 2}px`; st.style.top = `${(innerHeight - 56 - 900 * s) / 2}px`;
}
addEventListener("resize", fit);
addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === " ") go(1); if (e.key === "ArrowLeft") go(-1); });
$("#pprev").onclick = () => go(-1); $("#pnext").onclick = () => go(1);
$("#preload").onclick = () => load().catch(fail);
let sx = null;
addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; });
function fail(e) { console.error(e); $("#stage").replaceChildren(el("p", { class: "pp-loading" }, "불러오지 못했어요. ↻ 를 눌러 주세요.")); }
load().catch(fail);
