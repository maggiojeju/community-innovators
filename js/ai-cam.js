// 카메라 칸: 정사각형으로 보여 주고, 보이는 그대로 잘라 써요.
import { el } from "./ui.js";
import { square } from "./ai-core.js";

export function camera() {
  const video = el("video", { playsinline: true, autoplay: true });
  video.muted = true;
  const msg = el("p", { class: "ai-cammsg" }, "카메라를 켜는 중…");
  const flip = el("button", { class: "btn small ai-flip", type: "button", title: "앞뒤 카메라 바꾸기" }, "🔄 카메라 바꾸기");
  const box = el("div", { class: "ai-cam" }, video, msg, flip);
  let stream = null, facing = "environment", turn = 0;
  const stop = () => { turn++; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; };
  async function start() {
    stop(); const mine = turn;
    msg.hidden = false; msg.textContent = "카메라를 켜는 중… 물어보면 [허용]을 눌러요.";
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } } });
      if (mine !== turn) { s.getTracks().forEach((t) => t.stop()); return; } // 켜지는 사이에 닫았어요
      stream = s; video.srcObject = s; await video.play().catch(() => {});
      video.classList.remove("mirror"); // 앞면 카메라도 거울처럼 뒤집지 않고 실제 방향 그대로 보여요(찍는 사진·모델과 같은 방향)
      msg.hidden = true;
    } catch (e) {
      if (mine !== turn) return;
      console.warn(e);
      msg.textContent = e && e.name === "NotAllowedError" ? "카메라가 막혀 있어요. 주소창 왼쪽 버튼 → 권한 → 카메라 [허용]을 누르고 [카메라 바꾸기]를 눌러 봐요."
        : e && e.name === "NotReadableError" ? "다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 [카메라 바꾸기]를 눌러 봐요." : "카메라를 켜지 못했어요. [카메라 바꾸기]를 눌러 봐요.";
    }
  }
  flip.onclick = () => { facing = facing === "user" ? "environment" : "user"; start(); };
  // 다른 앱에 갔다 오면 카메라가 꺼져 있을 수 있어요
  const back = () => { if (!document.hidden && stream && stream.getTracks().some((t) => t.readyState === "ended")) start(); };
  document.addEventListener("visibilitychange", back);
  return { box, start, stop: () => { stop(); document.removeEventListener("visibilitychange", back); },
    shot: () => (stream && video.videoWidth ? square(video, video.videoWidth, video.videoHeight) : null) };
}

export const COLORS = ["#4A7C5B", "#3B6E9E", "#B0465A", "#8A6A12"];
// 클래스마다 몇 %인지 막대로. 가장 높은 것도 70%가 안 되면 헷갈린다고 알려 줘요.
export function bars(labels) {
  const say = el("p", { class: "ai-say" }, "카메라로 비춰 봐요");
  const rows = labels.map((l, i) => { const f = el("i", { style: `background:${COLORS[i]}` }), n = el("b", {}, ""); return { f, n, e: el("div", { class: "ai-bar" }, el("span", {}, l), el("span", { class: "bt" }, f), n) }; });
  return { box: el("div", { class: "ai-bars" }, say, rows.map((r) => r.e)),
    set(p) {
      const k = p.indexOf(Math.max(...p));
      say.textContent = p[k] >= 0.7 ? labels[k] : "음… 헷갈려요 🤔"; say.style.color = p[k] >= 0.7 ? COLORS[k] : "";
      rows.forEach((r, i) => { const v = Math.round(p[i] * 100); r.f.style.width = v + "%"; r.n.textContent = v + "%"; });
    } };
}
