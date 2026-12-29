// 마인크래프트 월드 파일(.mcworld) 올리기·내려받기
// Firebase Storage 없이 Firestore 문서 여러 개에 나눠 저장합니다(한 조각 약 700KB).
import { db, doc, getDoc, setDoc, writeBatch, onSnapshot, serverTimestamp, respRef, errMsg } from "./fb.js";
import { el, toast } from "./ui.js";

export const WORLD = { w: 1, act: "mc-file" };
export const MAX_MB = 20;
const CH = 700000; // base64 글자 수
const chunkRef = (w, act, no, i) => doc(db, "uploads", `w${w}__${act}`, "u", String(no), "c", String(i));
export const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`);
const fmtTime = (t) => { try { const d = t.toDate(); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; } catch { return ""; } };

function toB64(buf) {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function uploadFile(w, act, no, file, onProgress, maxMb = MAX_MB) {
  if (file.size > maxMb * 1048576) throw Object.assign(new Error("big"), { code: "too-big" });
  const b64 = toB64(await file.arrayBuffer());
  const n = Math.ceil(b64.length / CH) || 1;
  for (let i = 0; i < n; i++) {
    await setDoc(chunkRef(w, act, no, i), { d: b64.slice(i * CH, (i + 1) * CH) });
    onProgress && onProgress((i + 1) / n);
  }
  await setDoc(respRef(w, act, no), { no: String(no), data: { name: file.name.slice(0, 120), size: file.size, chunks: n }, at: serverTimestamp() });
}

async function loadBytes(w, act, no, meta) {
  const parts = [];
  for (let i = 0; i < meta.chunks; i++) { const s = await getDoc(chunkRef(w, act, no, i)); parts.push(s.exists() ? s.data().d : ""); }
  const bin = atob(parts.join("")); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
// 올린 영상을 화면에서 바로 틀어요(강사 화면)
export async function playFile(w, act, no, meta) {
  const u8 = await loadBytes(w, act, no, meta);
  const url = URL.createObjectURL(new Blob([u8], { type: /\.webm$/i.test(meta.name || "") ? "video/webm" : "video/mp4" }));
  const ov = el("div", { class: "vt-play", onclick: (e) => { if (e.target === ov) { ov.remove(); URL.revokeObjectURL(url); } } },
    el("video", { src: url, controls: true, autoplay: true, playsinline: true }),
    el("button", { class: "btn", onclick: () => { ov.remove(); URL.revokeObjectURL(url); } }, "닫기"));
  document.body.append(ov);
}

export async function downloadFile(w, act, no, meta) {
  const u8 = await loadBytes(w, act, no, meta);
  const a = el("a", { href: URL.createObjectURL(new Blob([u8], { type: "application/octet-stream" })), download: `${String(no).padStart(2, "0")}번_${meta.name || "world.mcworld"}` });
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  document.body.append(a); a.click(); a.remove();
}

// 학생용 올리기 칸
export function fileBox(box, ctx, { w = WORLD.w, act = WORLD.act } = {}) {
  const status = el("div", { class: "codebox" }, el("span", { class: "muted" }, "불러오는 중…"));
  const inp = el("input", { type: "file", hidden: true }); // 태블릿(iPad)은 accept에 .mcworld를 넣으면 파일이 흐리게 막혀서 고른 뒤 이름으로 확인해요
  const bar = el("div", { class: "bt", hidden: true }, el("i", { style: "width:0%" }));
  const btn = el("button", { class: "btn primary big", onclick: () => inp.click() }, "🧱 월드 파일 고르기");
  inp.onchange = async () => {
    const f = inp.files[0]; inp.value = ""; if (!f) return;
    if (!/\.(mcworld|mctemplate|zip)$/i.test(f.name)) { toast(".mcworld 파일을 골라 주세요"); return; }
    if (f.size > MAX_MB * 1048576) { toast(`${MAX_MB}MB보다 큰 파일은 올릴 수 없어요`); return; }
    btn.disabled = true; bar.hidden = false; btn.textContent = "올리는 중…";
    try { await uploadFile(w, act, ctx.no, f, (p) => (bar.firstChild.style.width = `${Math.round(p * 100)}%`)); toast("월드 파일을 올렸어요"); }
    catch (e) { console.error(e); toast(e.code === "too-big" ? `${MAX_MB}MB보다 큰 파일은 올릴 수 없어요` : errMsg(e)); }
    btn.disabled = false; bar.hidden = true; btn.textContent = "🧱 월드 파일 고르기";
  };
  box.append(
    el("ol", { class: "steps" }, el("li", {}, "마인크래프트에서 내 세계 → 관리 → 내보내기로 .mcworld 파일을 저장해요"), el("li", {}, "[월드 파일 고르기]를 눌러 그 파일을 골라요"), el("li", {}, "집에서 더 만든 다음 다시 올려도 돼요. 마지막에 올린 파일이 남아요")),
    status, btn, bar, inp, el("p", { class: "muted" }, `파일 하나 ${MAX_MB}MB까지 · 나와 선생님만 내려받을 수 있어요`));
  return onSnapshot(respRef(w, act, ctx.no), (s) => {
    const d = s.exists() ? s.data() : null;
    status.replaceChildren(...(d ? [el("span", {}, "✅ 올린 파일: ", el("b", {}, d.data.name), ` (${fmtSize(d.data.size)}) · ${fmtTime(d.at)}`),
      el("button", { class: "btn small", onclick: (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = "내려받는 중…"; downloadFile(w, act, ctx.no, d.data).catch((er) => toast("내려받지 못했어요: " + (er.code || er.message))).finally(() => { b.disabled = false; b.textContent = "⬇ 내 파일 내려받기"; }); } }, "⬇ 내 파일 내려받기")] : [el("span", { class: "muted" }, "아직 올린 파일이 없어요")]));
  }, () => {});
}
export { fmtTime };

// 선생님이 학생 한 명에게 보내는 파일(예: 고쳐 준 월드). 그 학생과 강사만 내려받아요.
export const GIFT = { w: 3, act: "gift" };
export function giftBox(box, no) {
  const wrap = el("div"); box.append(wrap);
  return onSnapshot(respRef(GIFT.w, GIFT.act, no), (s) => {
    const d = s.exists() ? s.data() : null;
    wrap.replaceChildren(...(d ? [el("div", { class: "linkcard" }, el("p", { class: "flabel" }, "📥 선생님이 보낸 파일"),
      el("p", {}, el("b", {}, d.data.name), ` (${fmtSize(d.data.size)}) · ${fmtTime(d.at)}`),
      el("button", { class: "btn primary", onclick: () => downloadFile(GIFT.w, GIFT.act, no, d.data).then(() => toast("내려받았어요. 파일을 열면 마인크래프트로 들어가요")).catch((e) => toast(errMsg(e))) }, "📥 내려받기"),
      el("p", { class: "muted" }, "내려받은 .mcworld 파일을 두 번 누르면(태블릿은 파일 앱에서 열기) 마인크래프트 내 세계에 들어가요"))] : []));
  }, () => {});
}
