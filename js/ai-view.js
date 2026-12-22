// m.html?w=4&n=3 (w=3은 3주차 모델학습 테스트) → 저장된 모델을 카메라로 시험하는 화면 (보기 전용)
// m.html (번호 없이) → 저장하지 않는 연습 화면. 태블릿에서 되는지 볼 때 써요.
import { el, $ } from "./ui.js";

const q = new URLSearchParams(location.search), w = q.get("w"), n = q.get("n");
const host = $("#ai");

async function view() {
  const { anon, getDoc, respRef } = await import("./fb.js");
  const { loadNet, embed, predict, unpack } = await import("./ai-core.js");
  const { camera, bars } = await import("./ai-cam.js");
  await anon();
  const s = await getDoc(respRef(w, w === "3" ? "ai-train-test" : "ai-train", n));
  const d = s.exists() ? s.data().data || {} : {};
  if (!Array.isArray(d.labels) || !d.model) { host.textContent = "아직 저장된 AI 모델이 없어요."; return; }
  const labels = d.labels.map(String), m = unpack(d.model, labels.length);
  const cam = camera(), b = bars(labels), note = el("p", { class: "ai-note" }, "AI를 불러오는 중… 처음에는 조금 걸려요.");
  host.replaceChildren(el("div", { class: "ai-view" }, el("h1", {}, "🤖 " + labels.join(" / ")), el("p", { class: "muted" }, "카메라로 비추면 AI가 무엇인지 맞혀요. 찍힌 모습은 저장되지 않아요."), cam.box, note, b.box));
  cam.start();
  await loadNet(); note.remove();
  for (;;) {
    const c = document.hidden ? null : cam.shot();
    if (c) { try { b.set(predict(m, await embed(c))); } catch (e) { console.warn(e); } }
    await new Promise((r) => setTimeout(r, 120));
  }
}

if (w && n) {
  if (/^[1-4]$/.test(w) && /^[1-9][0-9]?$/.test(n)) view().catch((e) => { console.error(e); host.textContent = "불러오지 못했어요. 인터넷을 확인하고 새로고침해 주세요."; });
  else host.textContent = "링크가 잘못됐어요. 다시 복사해 주세요.";
} else {
  host.textContent = "";
  import("./ai-train.js").then((m) => m.openTrainer({ key: "practice", noClose: true }));
}
