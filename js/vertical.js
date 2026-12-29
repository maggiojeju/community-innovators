// 가로 영상 → 키즐링용 세로 영상(위아래 여백 + 제목 + 자막)
// 영상은 이 기기 안에서만 바꾸고, 서버에 올리지 않아요. 재생하면서 녹화하므로 영상 길이만큼 걸려요.
import { el, toast } from "./ui.js";

const W = 720, H = 1280;
const KEEP = { lines: null, title: null };

function pickType() {
  const c = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,opus", "video/mp4;codecs=avc1,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]; // 키즐링·갤러리에 잘 맞는 mp4(H.264)부터
  return c.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
}

// 글자를 너비에 맞춰 여러 줄로 나눠요(한글은 글자 단위로도 끊어요)
function wrap(ctx, text, maxW) {
  const out = []; let line = "";
  for (const ch of String(text)) {
    const t = line + ch;
    if (ctx.measureText(t).width > maxW && line) {
      const sp = line.lastIndexOf(" ");
      if (sp > line.length * 0.5) { out.push(line.slice(0, sp)); line = line.slice(sp + 1) + ch; } else { out.push(line); line = ch; }
    } else line = t;
  }
  if (line.trim()) out.push(line);
  return out;
}

function drawFrame(ctx, video, title, cap) {
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
  const s = Math.min(W / vw, H / vh), dw = vw * s, dh = vh * s, dx = (W - dw) / 2, dy = (H - dh) / 2;
  if (video.readyState >= 2) ctx.drawImage(video, dx, dy, dw, dh);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (title) { // 위쪽 여백 가운데에 제목
    ctx.font = "bold 54px 'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif"; ctx.fillStyle = "#FFE38A";
    const ls = wrap(ctx, title, W - 80).slice(0, 3), lh = 70, top = dy / 2 - ((ls.length - 1) * lh) / 2;
    ls.forEach((l, i) => ctx.fillText(l, W / 2, top + i * lh));
  }
  if (cap) { // 아래쪽 여백 가운데에 자막
    ctx.font = "bold 42px 'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif";
    const ls = wrap(ctx, cap, W - 80).slice(0, 4), lh = 58, mid = dy + dh + (H - dy - dh) / 2, top = mid - ((ls.length - 1) * lh) / 2;
    ctx.lineWidth = 8; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.fillStyle = "#fff";
    ls.forEach((l, i) => { ctx.strokeText(l, W / 2, top + i * lh); ctx.fillText(l, W / 2, top + i * lh); });
  }
}

// 자막 줄을 영상 길이에 고르게 나눠요
// marks: [다음 자막]을 누른 시각들. 누른 만큼은 그 시각에 바꾸고, 남은 줄은 남은 시간에 고르게 나눠요.
function capAt(lines, t, dur, marks = []) {
  if (!lines.length) return "";
  const k = marks.filter((m) => m <= t).length;
  if (k < marks.length || marks.length >= lines.length - 1) return lines[Math.min(lines.length - 1, k)];
  const start = marks.length ? marks[marks.length - 1] : 0, rest = lines.length - marks.length;
  const j = Math.floor(((t - start) / Math.max(dur - start, 0.1)) * rest);
  return lines[Math.min(lines.length - 1, marks.length + Math.max(0, j))];
}

// o: { title, lines(초기 자막), name(파일 이름 앞부분) }
export function openVertical(o = {}) {
  const type = pickType();
  let url = "", busy = false, raf = 0, timer = 0, src = "", ac = null, srcNode = null, previewing = false, marks = [], marking = false;
  const page = el("div", { class: "vt-page" });
  const close = () => { stopPreview(); stop(); if (url) URL.revokeObjectURL(url); if (src) URL.revokeObjectURL(src); if (ac) ac.close().catch(() => {}); page.remove(); document.body.classList.remove("ai-open"); };
  const titleIn = el("input", { type: "text", maxlength: 40, value: KEEP.title ?? (o.title || ""), placeholder: "예: 반짝 바닥 신호등" });
  const linesIn = el("textarea", { rows: 6, placeholder: "한 줄에 자막 하나씩 써요. 영상 길이에 맞춰 차례로 나와요.\n예: 여기는 비 오는 날 미끄러운 횡단보도예요" });
  linesIn.value = KEEP.lines ?? (o.lines || []).filter(Boolean).join("\n");
  titleIn.oninput = () => (KEEP.title = titleIn.value); linesIn.oninput = () => (KEEP.lines = linesIn.value);
  const canvas = el("canvas", { width: W, height: H, class: "vt-canvas" });
  const ctx = canvas.getContext("2d");
  const video = el("video", { playsinline: true, preload: "auto", class: "vt-hidden" });
  const inp = el("input", { type: "file", accept: "video/*", hidden: true });
  const pick = el("button", { class: "btn primary big", onclick: () => inp.click() }, "🎬 가로 영상 고르기");
  const make = el("button", { class: "btn primary big", disabled: true, onclick: run }, "📱 세로 영상 만들기");
  const pv = el("button", { class: "btn big", disabled: true, onclick: () => (previewing ? stopPreview() : startPreview()) }, "▶ 미리 재생 (소리·자막 확인)");
  const nextB = el("button", { class: "btn primary big", hidden: true, onclick: () => {
    if (!previewing) return;
    if (!marking) { marking = true; marks = []; }
    if (marks.length < lines().length - 1) marks.push(video.currentTime);
    nextB.textContent = `⏭ 다음 자막 (${Math.min(marks.length + 1, lines().length)}/${lines().length})`;
    markMsg();
  } }, "⏭ 다음 자막");
  const markInfo = el("p", { class: "muted" });
  const markMsg = () => { markInfo.replaceChildren(marks.length ? el("span", {}, `자막 바뀌는 때 ${marks.length}곳을 정했어요 (${marks.map((m) => m.toFixed(1) + "초").join(", ")}) `, el("button", { class: "btn small", onclick: () => { marks = []; markMsg(); } }, "지우고 고르게 나누기")) : "미리 재생하면서 장면이 바뀔 때 [⏭ 다음 자막]을 누르면 그때 자막이 바뀌어요. 안 누르면 영상 길이를 줄 수로 똑같이 나눠요."); };
  markMsg();
  const bar = el("div", { class: "bt", hidden: true }, el("i", { style: "width:0%" }));
  const msg = el("p", { class: "muted" }, type ? "" : "이 기기 브라우저에서는 영상 만들기가 안 돼요. 크롬에서 열어 주세요.");
  const result = el("div");
  const lines = () => linesIn.value.split("\n").map((s) => s.trim()).filter(Boolean);
  const preview = () => { if (!busy && !previewing) drawFrame(ctx, video, titleIn.value.trim(), lines()[0] || ""); };
  titleIn.addEventListener("input", preview); linesIn.addEventListener("input", preview);
  drawFrame(ctx, video, titleIn.value.trim(), lines()[0] || "");

  inp.onchange = () => {
    const f = inp.files[0]; inp.value = ""; if (!f) return;
    if (src) URL.revokeObjectURL(src);
    src = URL.createObjectURL(f); video.src = src; video.muted = true; marks = []; markMsg();
    msg.textContent = "영상을 여는 중…";
    video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 2) / 3); };
    video.onseeked = () => { if (!busy) { preview(); msg.textContent = `영상 길이 ${Math.round(video.duration)}초 · 만들 때도 이만큼 걸려요`; make.disabled = !type; pv.disabled = false; } };
    video.onerror = () => { msg.textContent = "이 영상은 열 수 없어요. 다른 영상을 골라 주세요."; make.disabled = true; };
  };

  // 오디오 연결은 한 번만 만들 수 있어서, 미리 재생과 만들기가 같은 연결을 같이 써요.
  async function audio() {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") await ac.resume();
    srcNode = srcNode || ac.createMediaElementSource(video);
  }
  async function startPreview() {
    if (busy || !video.duration) return;
    previewing = true; marking = false; pv.textContent = "■ 미리 재생 멈추기"; make.disabled = true; nextB.hidden = lines().length < 2; nextB.textContent = "⏭ 다음 자막";
    try { await audio(); srcNode.connect(ac.destination); video.muted = false; } catch (e) { console.warn("audio", e); video.muted = true; }
    const ls = lines(), title = titleIn.value.trim(), dur = video.duration;
    video.currentTime = 0; await new Promise((r) => { video.onseeked = r; setTimeout(r, 1500); }); video.onseeked = null;
    const tick = () => { if (!previewing) return; drawFrame(ctx, video, titleIn.value.trim() || title, capAt(lines(), video.currentTime, dur, marks)); raf = requestAnimationFrame(tick); };
    video.onended = stopPreview;
    try { await video.play(); } catch { video.muted = true; await video.play().catch(() => {}); }
    tick();
  }
  function stopPreview() {
    if (!previewing) return;
    previewing = false; cancelAnimationFrame(raf); try { video.pause(); } catch {}
    try { srcNode && srcNode.disconnect(ac.destination); } catch {}
    video.onended = null; nextB.hidden = true; pv.textContent = "▶ 미리 재생 (소리·자막 확인)"; make.disabled = !type; preview();
  }

  function stop() { cancelAnimationFrame(raf); clearInterval(timer); try { video.pause(); } catch {} }

  async function run() {
    if (busy || !video.duration) return;
    stopPreview();
    busy = true; make.disabled = pick.disabled = pv.disabled = true; bar.hidden = false; result.replaceChildren();
    msg.textContent = "만드는 중이에요. 이 화면을 켜 둔 채로 기다려요(다른 앱이나 탭으로 가면 멈춰요).";
    const title = titleIn.value.trim(), ls = lines(), dur = video.duration;
    const stream = canvas.captureStream(30);
    let dest = null;
    try { // 소리도 함께 담아요(스피커로는 안 나와요). 오디오 연결은 한 번만 만들 수 있어 다시 써요.
      await audio();
      dest = ac.createMediaStreamDestination(); srcNode.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      video.muted = false;
    } catch (e) { console.warn("audio", e); video.muted = true; }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 1_200_000, audioBitsPerSecond: 96_000 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    video.currentTime = 0; await new Promise((r) => { video.onseeked = r; setTimeout(r, 1500); });
    video.onseeked = null;
    const tick = () => { drawFrame(ctx, video, title, capAt(ls, video.currentTime, dur, marks)); bar.firstChild.style.width = `${Math.round((video.currentTime / dur) * 100)}%`; raf = requestAnimationFrame(tick); };
    tick();
    rec.start(1000);
    try { await video.play(); } catch (e) { video.muted = true; await video.play().catch(() => {}); }
    await new Promise((r) => { video.onended = r; timer = setInterval(() => { if (video.currentTime >= dur - 0.05) r(); }, 500); });
    stop(); drawFrame(ctx, video, title, ls[ls.length - 1] || "");
    await new Promise((r) => setTimeout(r, 300));
    rec.stop(); await done; stream.getTracks().forEach((t) => t.stop()); try { if (dest) srcNode.disconnect(dest); } catch {}
    const ext = type.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(chunks, { type: type.split(";")[0] });
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
    const fname = `${o.name || "우리모둠"}_세로영상.${ext}`;
    const out = el("video", { src: url, controls: true, playsinline: true, class: "vt-out" });
    const upBar = el("div", { class: "bt", hidden: true }, el("i", { style: "width:0%" })), upMsg = el("p", { class: "muted" });
    const upB = el("button", { class: "btn primary big", onclick: async () => {
      upB.disabled = true; upBar.hidden = false; upMsg.textContent = "웹앱에 올리는 중…";
      try { await o.upload(new File([blob], fname, { type: blob.type }), (p) => (upBar.firstChild.style.width = `${Math.round(p * 100)}%`)); upMsg.textContent = "✅ 웹앱에 제출했어요. 선생님 화면에서 볼 수 있어요."; toast("영상을 제출했어요"); }
      catch (e) { console.error(e); upMsg.textContent = e.code === "too-big" ? "영상이 너무 커서 웹앱에는 못 올려요. 키즐링에만 올려요." : "올리지 못했어요: " + (e.code || e.message); upB.disabled = false; }
      upBar.hidden = true;
    } }, "📤 웹앱에 제출하기");
    result.replaceChildren(el("p", { class: "flabel" }, `✅ 다 만들었어요 (${(blob.size / 1048576).toFixed(1)}MB)`), out,
      el("div", { class: "row wrap" }, el("a", { class: "btn primary big", href: url, download: fname }, "⬇ 세로 영상 내려받기"), o.upload ? upB : null, el("button", { class: "btn", onclick: run }, "다시 만들기")), upBar, upMsg,
      el("p", { class: "muted" }, ext === "mp4" ? "내려받은 영상은 갤러리(사진첩)나 내 파일 → 다운로드에 있어요. 키즐링에서 그 영상을 골라 올려요." : "이 기기는 .webm으로 만들어요. 키즐링이 안 받으면 선생님께 알려 주세요."));
    msg.textContent = ""; bar.hidden = true; busy = false; make.disabled = pick.disabled = pv.disabled = false;
    toast("세로 영상을 만들었어요");
  }

  page.append(
    el("header", { class: "ai-top" }, el("b", {}, "📱 세로 영상 만들기"), el("span", { class: "muted small" }, "영상은 이 기기에서 바꾸고, [웹앱에 제출하기]를 눌렀을 때만 선생님께 올라가요."), el("button", { class: "btn small", onclick: () => { if (!busy || confirm("만드는 중이에요. 닫을까요?")) close(); } }, "✕ 닫기")),
    el("div", { class: "vt-main" },
      el("div", { class: "vt-left" }, canvas),
      el("div", { class: "vt-right" },
        el("ol", { class: "steps" }, el("li", {}, "화면 녹화로 찍은 가로 영상을 골라요"), el("li", {}, "제목과 자막을 쓰고 [▶ 미리 재생]으로 자막이 바뀌는 때를 확인해요"), el("li", {}, "[세로 영상 만들기]를 누르고 영상 길이만큼 기다려요"), el("li", {}, "[웹앱에 제출하기]를 누르고, 내려받아 키즐링에도 올려요")),
        pick, inp,
        el("p", { class: "flabel" }, "제목 (위쪽 검은 칸)"), titleIn,
        el("p", { class: "flabel" }, "자막 (아래쪽 검은 칸 · 한 줄에 하나)"), linesIn,
        pv, nextB, markInfo, make, bar, msg, result)),
    video);
  document.body.append(page); document.body.classList.add("ai-open");
}
