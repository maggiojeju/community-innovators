import { loadMembers } from "./members.js";
import { db, auth, googleLogin, onAuthStateChanged, signOut, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, collection, writeBatch, serverTimestamp,
  stateRef, sessRef, rosterRef, teamCol, teamRef, accRef, studentRef, presCol, respCol, respRef } from "./fb.js";
import { loadDeck, actOf, responds, srcOf, ACTS, syncSess } from "./deck.js";
import { SlideView } from "./slide-view.js";
import { drawResults, drawParticipation, drawTeams, nameOf } from "./results.js";
import { el, $, toast, maskName, nameKey, teamColor, copyText, safeUrl } from "./ui.js";
import { downloadFile, uploadFile, playFile, GIFT, fmtSize } from "./files.js";

const S = { week: 1, nTeams: 0, sess: { current: 0, step: 0 }, roster: [], teamMap: {}, pres: {}, docs: [], tab: "resp", key: null, unsub: () => {}, unsess: () => {} };
const slides = () => S.deck.weeks[S.week] || [];
const cur = () => Math.min(S.sess.current || 0, slides().length - 1);
const curSlide = () => slides()[cur()];

onAuthStateChanged(auth, async (u) => {
  if (!u || u.isAnonymous) { showLogin(); return; }
  try {
    const a = await getDoc(doc(db, "admins", u.email));
    if (!a.exists()) throw new Error("not admin");
  } catch { showLogin(`${u.email} 계정은 강사로 등록되어 있지 않아요. Firestore의 admins 컬렉션에 이 이메일로 문서를 만들어 주세요.`); return; }
  $("#who").textContent = u.email;
  start().catch((e) => { console.error(e); toast("불러오지 못했어요"); });
});

function showLogin(msg = "") {
  $("#adm").hidden = true; $("#login").hidden = false; $("#login-msg").textContent = msg;
  $("#login-btn").onclick = () => googleLogin().catch((e) => ($("#login-msg").textContent = "로그인하지 못했어요: " + (e.code || e.message)));
}

async function start() {
  $("#login").hidden = true; $("#adm").hidden = false;
  $("#logout").onclick = () => signOut(auth);
  S.deck = await loadDeck();
  S.sv = new SlideView($("#preview"));
  const st = await getDoc(stateRef());
  if (!st.exists()) await setDoc(stateRef(), { week: 1, teams: 4 });
  onSnapshot(stateRef(), (s) => {
    const d = s.exists() ? s.data() : {};
    S.nTeams = Number(d.teams) || 0; S.bv = d.boardView || {};
    const w = Number(d.week) || 1;
    if (w !== S.week || !S.on) { S.week = w; S.on = true; subSess(); }
    drawAll();
  });
  // 다른 주차 학생 화면이 열려 있는지 (주차를 바꿔도 지난 주차는 열린 채로 남아요)
  S.liveW = {};
  [1, 2, 3, 4].forEach((w) => onSnapshot(sessRef(w), (x) => { S.liveW[w] = x.exists() && !!x.data().live; drawAll(); }, () => {}));
  onSnapshot(rosterRef(), (s) => {
    S.roster = s.exists() ? s.data().list || [] : []; drawRight();
    if (S.roster.length && !S.roster.some((r) => r.test) && !S.testAdding) { S.testAdding = true; addTestSlot(true); } // 테스트 자리가 없으면 저절로 만들어요
  });
  onSnapshot(teamCol(), (qs) => { const m = {}; qs.forEach((d) => (m[d.id] = Number(d.data().t))); S.teamMap = m; drawRight(); });
  onSnapshot(presCol(), (qs) => { const m = {}; qs.forEach((d) => (m[d.id] = d.data())); S.pres = m; if (S.tab === "pres") drawRight(); });
  document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; drawRight(); }));
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") next();
    if (e.key === "ArrowLeft" || e.key === "PageUp") prev();
  });
}

async function subSess() {
  S.unsess();
  const ref = sessRef(S.week);
  const s = await getDoc(ref);
  if (!s.exists()) await setDoc(ref, { current: 0, step: 0, closed: {}, reveal: {} });
  S.unsess = onSnapshot(ref, (x) => {
    // 강사 창이 여러 개거나 한쪽이 옛 슬라이드 목록이어도 슬라이드 id(cid)로 맞춰요. 모르는 id면 새로고침해요.
    const raw = x.exists() ? x.data() : { current: 0, step: 0 };
    const s = syncSess(raw, slides()); if (!s) return;
    S.sess = s; drawAll();
  });
}

const setSess = (d) => setDoc(sessRef(S.week), d, { merge: true }).catch((e) => toast("저장 실패: " + e.code));
function goto(i, step = 0) { if (i >= 0 && i < slides().length) setSess({ current: i, cid: slides()[i].id, step }); }
function next() { const s = curSlide(), st = S.sess.step || 0; if (s && st < s.steps) setSess({ step: st + 1 }); else goto(cur() + 1, 0); }
function prev() { const st = S.sess.step || 0; if (st > 0) setSess({ step: st - 1 }); else if (cur() > 0) goto(cur() - 1, slides()[cur() - 1].steps); }

function drawAll() {
  if (!S.deck) return;
  const list = slides(), c = cur(), slide = curSlide();
  // 주차
  $("#weeks").replaceChildren(...[1, 2, 3, 4].map((w) => el("button", { class: "btn small" + (w === S.week ? " on" : ""), onclick: () => {
    if (w !== S.week && confirm(`${w}주차로 바꿀까요? 학생 화면과 보드도 ${w}주차로 바뀝니다.\n${S.week}주차 학생 화면은 열린 그대로 두어서, 학생이 주차를 골라 계속 보고 낼 수 있어요.\n${w}주차는 [학생에게 열기]를 눌러야 열려요.`)) { setDoc(stateRef(), { week: w }, { merge: true }); }
  } }, `${w}주차`)));
  // 슬라이드 목록
  $("#slist").replaceChildren(...list.map((s, i) => {
    const a = actOf(S.week, s.id);
    return el("li", { class: i === c ? "on" : "", onclick: () => goto(i) }, el("span", { class: "n" }, String(i + 1)), el("span", { class: "t" }, s.title),
      a ? el("span", { class: "badge" + ((S.sess.closed || {})[s.id] ? " off" : "") }, a.type === "quiz" ? "퀴즈" : a.type === "form" || a.type === "aitrain" ? "제출" : a.type === "survey" ? "설문" : "웹앱") : null);
  }));
  const on = $("#slist .on"); if (on) on.scrollIntoView({ block: "nearest" });
  if (!slide) return;
  $("#curinfo").textContent = `${S.week}주차 ${c + 1}/${list.length} · ${slide.title}`;
  S.sv.show(S.deck.css, slide, S.sess.step || 0);
  $("#notes").textContent = slide.notes.replace(/<[^>]+>/g, "");
  $("#ctrl").replaceChildren(
    el("button", { class: "btn", onclick: () => goto(0) }, "⏮ 표지"),
    el("button", { class: "btn", onclick: prev }, "◀ 이전"),
    el("button", { class: "btn primary", onclick: next }, slide.steps && (S.sess.step || 0) < slide.steps ? `다음 조각 ▶ (${S.sess.step || 0}/${slide.steps})` : "다음 ▶"));
  // 학생 화면 열기/닫기: 열면 학생은 '여기부터' 슬라이드부터 강사가 있는 곳까지만 볼 수 있어요
  const live = !!S.sess.live, from = Math.min(Number(S.sess.from) || 0, c);
  $("#livectrl").replaceChildren(...(live
    ? [el("span", { class: "chip live-on" }, `🟢 학생 화면 열림 · ${from + 1}번부터`),
       el("button", { class: "btn small", onclick: () => setSess({ from: c, fromId: slide.id }) }, `여기(${c + 1}번)부터 다시 열기`),
       el("button", { class: "btn small warn", onclick: () => setSess({ live: false }) }, "🔒 학생 화면 닫기")]
    : [el("span", { class: "chip live-off" }, "🔒 학생 화면 닫힘 · 학생은 기다림 화면"),
       el("button", { class: "btn primary", onclick: () => setSess({ live: true, from: c, fromId: slide.id, current: c, cid: slide.id }) }, `▶ 지금 슬라이드(${c + 1}번)부터 학생에게 열기`)]),
    ...[1, 2, 3, 4].filter((w) => w !== S.week && (S.liveW || {})[w]).map((w) => el("span", { class: "row" },
      el("span", { class: "chip live-on" }, `🟢 ${w}주차도 열림`),
      el("button", { class: "btn small warn", onclick: () => confirm(`${w}주차 학생 화면을 닫을까요? 학생이 ${w}주차를 더 보거나 낼 수 없어요.`) && setDoc(sessRef(w), { live: false }, { merge: true }).catch((e) => toast("저장 실패: " + e.code)) }, `${w}주차 닫기`))),
    ...[1, 2, 3, 4].filter((w) => w < S.week && !(S.liveW || {})[w]).map((w) =>
      el("button", { class: "btn small", onclick: () => setDoc(sessRef(w), { live: true, from: 0 }, { merge: true }).then(() => toast(`${w}주차 학생 화면을 다시 열었어요`)).catch((e) => toast("저장 실패: " + e.code)) }, `🔓 ${w}주차 다시 열기`)));
  const a = actOf(S.week, slide.id), id = slide.id;
  const ac = $("#actctrl"); ac.replaceChildren();
  if (a) {
    ac.append(el("span", { class: "chip" }, `웹앱: ${a.title}`));
    if (responds(S.week, id) || a.type === "pres") {
      const closed = !!(S.sess.closed || {})[id];
      ac.append(el("button", { class: "btn" + (closed ? " warn" : ""), onclick: () => toggleMap("closed", id) }, closed ? "🔒 제출 닫힘 → 열기" : "제출 받는 중 → 닫기"));
    }
    if (a.type === "quiz") { const r = !!(S.sess.reveal || {})[id]; ac.append(el("button", { class: "btn" + (r ? " on" : ""), onclick: () => toggleMap("reveal", id) }, r ? "정답 공개됨 → 숨기기" : "정답 공개")); }
  } else ac.append(el("span", { class: "muted" }, "이 슬라이드에는 웹앱 활동이 없어요"));
  const modes = [["auto", "자동"], ["slide", "슬라이드만"], ["res", "결과 크게"], ["part", "제출 현황"], ["teams", "모둠"], ["pres", "발표문"]];
  $("#bvctrl").replaceChildren(el("span", { class: "muted" }, "보드:"), ...modes.map(([m, t]) => el("button", { class: "btn small" + (S.bv.mode === m ? " on" : ""), onclick: () => setDoc(stateRef(), { boardView: { mode: m, t: Date.now() } }, { merge: true }) }, t)));
  // 응답 구독
  const src = srcOf(S.week, id);
  const key = src ? src.join("|") : "";
  if (key !== S.key) {
    S.key = key; S.src = src; S.unsub(); S.docs = [];
    S.unsub = src ? onSnapshot(respCol(src[0], src[1]), (qs) => { S.docs = qs.docs.map((d) => ({ no: d.id, ...d.data() })); drawRight(); }, (e) => { console.error("resp", e); toast("응답을 못 읽었어요: " + e.code); }) : () => {};
  }
  drawRight();
}

async function toggleMap(field, id) {
  const m = { ...(S.sess[field] || {}) };
  if (m[id]) delete m[id]; else m[id] = true;
  try { await updateDoc(sessRef(S.week), { [field]: m }); } catch (e) { toast("저장 실패: " + e.code); }
}

function drawRight() {
  if (!S.deck) return;
  document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
  const R = $("#right"); R.replaceChildren();
  const o = { roster: S.roster, teamMap: S.teamMap, nTeams: S.nTeams, revealed: true, compact: true, showTest: true };
  if (S.tab === "resp") {
    if (!S.src && ["speech-4", "present"].includes(curSlide()?.id) && S.week === 4) { showcase(R); return; }
    if (!S.src) { R.append(el("p", { class: "muted" }, "이 슬라이드에는 제출 칸이 없어요.")); return; }
    const h = el("div"); R.append(h); drawResults(h, S.src[0], S.src[1], S.docs, { ...o, onSetTeam: (no, t) => (t ? setDoc(teamRef(no), { t, at: serverTimestamp() }) : deleteDoc(teamRef(no))).then(() => toast(t ? `${nameOf(S.roster, no)} → ${t}모둠` : "모둠 미정으로 바꿨어요")).catch((e) => toast("바꾸지 못했어요: " + e.code)), onDownload: (d) => downloadFile(S.src[0], S.src[1], d.no, d.data).catch((e) => toast("내려받지 못했어요: " + e.code)), onPlay: (d) => playFile(S.src[0], S.src[1], d.no, d.data).catch((e) => toast("틀지 못했어요: " + e.code)) });
    if (actOf(S.week, slides()[cur()]?.id)?.help) { // 월드 파일과 함께 낸 "도움이 필요한 부분"
      const hb = el("div"); R.append(el("p", { class: "flabel" }, "🙋 도움이 필요한 부분"), hb);
      getDocs(respCol(S.src[0], "mc-help")).then((qs) => hb.replaceChildren(...(qs.empty ? [el("p", { class: "muted" }, "아직 적은 학생이 없어요")] :
        qs.docs.sort((x, y) => x.id - y.id).map((d) => el("p", {}, el("b", {}, `${nameOf(S.roster, d.id)}: `), (d.data().data || {}).help || ""))))).catch(() => hb.append(el("p", { class: "muted" }, "불러오지 못했어요")));
    }
    if (S.src[0] === S.week && S.docs.length) {
      R.append(el("p", { class: "flabel" }, "제출 지우기 (잘못 낸 학생)"), el("div", { class: "row wrap" }, S.docs.map((d) => el("button", { class: "btn small ghost", onclick: async () => {
        if (confirm(`${nameOf(S.roster, d.no)}의 제출을 지울까요?`)) await deleteDoc(respRef(S.src[0], S.src[1], d.no)).catch((e) => toast(e.code));
      } }, `✕ ${nameOf(S.roster, d.no)}`))));
    }
  } else if (S.tab === "part") {
    if (!S.src && ["speech-4", "present"].includes(curSlide()?.id) && S.week === 4) { showcase(R); return; }
    if (!S.src) { R.append(el("p", { class: "muted" }, "이 슬라이드에는 제출 칸이 없어요.")); return; }
    drawParticipation(R, S.src[0], S.src[1], S.docs, S.roster, S.teamMap);
  } else if (S.tab === "teams") teamsTab(R);
  else if (S.tab === "pres") presTab(R);
  else if (S.tab === "roster") rosterTab(R);
  else toolsTab(R);
}

function teamsTab(R) {
  const setN = (n) => setDoc(stateRef(), { teams: Math.max(0, Math.min(12, n)) }, { merge: true });
  R.append(el("div", { class: "row" }, el("b", {}, "모둠 수"), el("button", { class: "btn", onclick: () => setN(S.nTeams - 1) }, "−"), el("b", { class: "bignum-s" }, String(S.nTeams)), el("button", { class: "btn", onclick: () => setN(S.nTeams + 1) }, "+")),
    el("p", { class: "muted" }, "학생은 자기 화면에서 모둠을 고를 수 있고, 여기서 강사가 바로 바꿀 수도 있어요. 모둠 수를 줄이면 없어진 모둠의 학생은 '모둠 미정'이 됩니다."));
  const list = el("div", { class: "tlist" });
  for (const r of S.roster) {
    const t = S.teamMap[r.no];
    const sel = el("select", { onchange: async (e) => {
      const v = Number(e.target.value);
      try { if (v) await setDoc(teamRef(r.no), { t: v, at: serverTimestamp() }); else await deleteDoc(teamRef(r.no)); } catch (er) { toast(er.code); }
    } }, el("option", { value: "" }, "미정"), ...Array.from({ length: S.nTeams }, (_, i) => el("option", { value: i + 1, selected: t === i + 1 }, `${i + 1}모둠`)));
    list.append(el("div", { class: "trow", style: t && t <= S.nTeams ? `border-left:6px solid ${teamColor(t)}` : "" }, el("span", {}, `${r.no}. ${r.name}`), sel));
  }
  R.append(list, el("div", { class: "row" },
    el("button", { class: "btn small ghost", onclick: async () => {
      if (!S.nTeams || !confirm("명단 순서대로 모둠을 고르게 나눌까요? 지금 모둠은 바뀝니다.")) return;
      const b = writeBatch(db); S.roster.filter((r) => !r.test).forEach((r, i) => b.set(teamRef(r.no), { t: (i % S.nTeams) + 1, at: serverTimestamp() })); await b.commit(); toast("나눴어요");
    } }, "명단 순서로 고르게 나누기"),
    el("button", { class: "btn small ghost", onclick: async () => {
      if (!confirm("모든 학생의 모둠을 비울까요?")) return;
      const b = writeBatch(db); S.roster.forEach((r) => b.delete(teamRef(r.no))); await b.commit();
    } }, "모두 미정으로")));
  const mb = el("div"); R.append(el("p", { class: "flabel" }, "학생이 쓴 모둠원 이름"), mb);
  loadMembers().then((m) => { mb.replaceChildren(...Array.from({ length: S.nTeams }, (_, i) => el("div", { class: "trow", style: `border-left:6px solid ${teamColor(i + 1)}` }, el("b", {}, `${i + 1}모둠`), el("span", {}, m[i + 1] || "—")))); }).catch(() => {});
  const h = el("div"); R.append(el("p", { class: "flabel" }, "미리 보기"), h); drawTeams(h, S.roster, S.teamMap, S.nTeams);
}

function presTab(R) {
  R.append(el("p", { class: "muted" }, "모둠원이 1~4주차에 낸 내용이 모여 만들어지는 발표문입니다. '편집 보기'는 빈 칸 안내까지 보여 줍니다."));
  for (let t = 1; t <= S.nTeams; t++) {
    const p = S.pres[t] || {}, u = new URL(`p.html?t=${t}`, location.href).href;
    R.append(el("div", { class: "trow", style: `border-left:6px solid ${teamColor(t)}` }, el("span", {}, el("b", {}, `${t}모둠 `), p.title || "(이름 미정)"),
      el("span", { class: "row" }, el("a", { class: "btn small", href: u, target: "_blank" }, "보기"), el("a", { class: "btn small ghost", href: u + "&edit", target: "_blank" }, "편집 보기"), el("button", { class: "btn small ghost", onclick: () => copyText(u) }, "링크 복사"))));
  }
}

function rosterTab(R) {
  R.append(el("p", { class: "muted" }, "한 줄에 한 학생: 이름 [Tab] 학생코드 [Tab] 키즐링 아이디 [Tab] 키즐링 비밀번호 [Tab] (마인크래프트 아이디) [Tab] (비밀번호). 이름은 실명이나 김*원 처럼 가린 이름 모두 됩니다. 저장소에는 가린 이름만, 계정은 해당 학생과 강사만 읽을 수 있게 저장됩니다."));
  const ta = el("textarea", { rows: 10, class: "mono", placeholder: "홍*동\tABC123\t아이디@kizling.com\t비밀번호" });
  const msg = el("p", { class: "msg" });
  R.append(ta, el("div", { class: "row" }, el("button", { class: "btn primary", onclick: () => saveRoster(ta.value, msg) }, "명단 저장 (기존 명단 바꾸기)")), msg);
  R.append(addOneBox());
  const nReal = S.roster.filter((r) => !r.test).length, hasTest = S.roster.some((r) => r.test);
  const cur = el("div"); R.append(el("p", { class: "flabel" }, `지금 명단 ${nReal}명` + (hasTest ? " + 테스트 자리" : "")),
    el("div", { class: "row wrap" }, hasTest ? [el("span", { class: "muted" }, "🧪 테스트 자리: 학생 화면에서 이름에 '테스트'를 넣으면 들어가요 (99번, 집계에서 빠져요)"), el("button", { class: "btn small warn", onclick: clearTestData }, "🧹 테스트 학생 기록 모두 지우기")] : el("button", { class: "btn small", onclick: addTestSlot }, "🧪 테스트 학생 자리 만들기")), cur);
  getDocs(collection(db, "acc")).then((qs) => {
    const acc = {}; qs.forEach((d) => (acc[d.id] = d.data()));
    const tb = el("table", { class: "tbl" }, el("tr", {}, ["번호", "이름", "학생코드", "키즐링", "마크"].map((h) => el("th", {}, h))));
    S.roster.forEach((r) => { const a = acc[r.no] || {}; tb.append(el("tr", {}, [r.no, r.name, a.code ? "있음 ✓" : "", a.kz_id || "", a.mc_id || ""].map((v) => el("td", {}, String(v))))); });
    cur.append(tb);
  }).catch(() => {});
}

// 학생 한 명만 더하기: 기존 명단은 그대로 두고 한 줄을 덧붙여요
function addOneBox() {
  const real = S.roster.filter((r) => !r.test);
  const next = real.reduce((m, r) => Math.max(m, Number(r.no) || 0), 0) + 1;
  const no = el("input", { type: "number", min: 1, max: 98, value: next, style: "width:5em" });
  const line = el("input", { class: "mono", style: "flex:1;min-width:16em", placeholder: "이름 [Tab] 학생코드 [Tab] 키즐링 아이디 [Tab] 키즐링 비밀번호 [Tab] 마크 아이디 [Tab] 마크 비밀번호" });
  const msg = el("p", { class: "msg" });
  const go = () => addOne(Number(no.value), line.value, msg, () => { line.value = ""; });
  return el("div", { style: "border:2px dashed var(--line);border-radius:14px;padding:12px;margin:10px 0;display:flex;flex-direction:column;gap:6px" },
    el("p", { class: "flabel" }, "➕ 학생 한 명 추가 (기존 명단은 그대로)"),
    el("div", { class: "row wrap" }, el("span", { class: "muted" }, "번호"), no, line, el("button", { class: "btn primary", onclick: go }, "추가")),
    el("p", { class: "muted" }, "한 줄 형식은 위 명단과 같아요. 탭 대신 쉼표로 나눠도 돼요."), msg);
}

async function addOne(no, text, msg, done) {
  const c = text.split(/\t|,/).map((x) => x.trim());
  if (!c[0]) { msg.textContent = "이름을 적어 주세요."; return; }
  if (!(no >= 1 && no <= 98)) { msg.textContent = "번호는 1~98 사이로 적어 주세요."; return; }
  const name = maskName(c[0]);
  const same = S.roster.find((r) => !r.test && r.name === name && Number(r.no) !== no);
  if (same) { msg.textContent = `가린 이름이 ${same.no}번과 겹쳐요: ${name}. 이름 뒤에 숫자를 붙여 구별해 주세요.`; return; }
  const taken = S.roster.find((r) => !r.test && Number(r.no) === no);
  if (taken && !confirm(`${no}번(${taken.name}) 자리를 ${name}(으)로 바꿀까요?`)) return;
  msg.textContent = "저장 중…";
  try {
    const b = writeBatch(db);
    if (taken && taken.name !== name) b.delete(studentRef(await nameKey(taken.name)));
    b.set(studentRef(await nameKey(name)), { no });
    b.set(accRef(no), { code: c[1] || "", kz_id: c[2] || "", kz_pw: c[3] || "", mc_id: c[4] || "", mc_pw: c[5] || "" });
    const list = S.roster.filter((r) => Number(r.no) !== no).concat([{ no, name }]).sort((a, b) => Number(a.no) - Number(b.no));
    b.set(rosterRef(), { list, at: serverTimestamp() });
    await b.commit();
    msg.textContent = `${no}번 ${name} 학생을 추가했어요.`; done(); drawRight();
  } catch (e) { console.error(e); msg.textContent = "저장하지 못했어요: " + e.code; }
}

const TEST = { no: 99, name: "테스트" };
// 테스트 학생(99번)이 낸 것만 지워요: 모든 주차 활동·퀴즈 응답, 모둠원 이름, 월드 파일, 모둠 선택. 테스트 자리 자체는 남겨요.
async function clearTestData() {
  if (!confirm("테스트 학생(99번)의 제출·퀴즈 응답·모둠 선택을 모두 지울까요? 다른 학생 기록은 그대로예요.")) return;
  const no = String(TEST.no); let n = 0;
  try {
    for (const w of [1, 2, 3, 4]) {
      for (const id of [...new Set([...Object.keys(ACTS[w] || {}), "members", "mc-file", "mc-help", "video", "gift"])]) {
        const ref = respRef(w, id, no), s = await getDoc(ref);
        if (!s.exists()) continue;
        const chunks = (s.data().data || {}).chunks || 0;
        for (let i = 0; i < chunks; i++) await deleteDoc(doc(db, "uploads", `w${w}__${id}`, "u", no, "c", String(i)));
        await deleteDoc(ref); n++;
      }
    }
    await deleteDoc(teamRef(no));
    toast(`테스트 학생 기록 ${n}개를 지웠어요`);
  } catch (e) { console.error(e); toast("지우는 중 멈췄어요: " + e.code); }
}
async function addTestSlot(quiet) {
  if (S.roster.some((r) => r.test)) { if (!quiet) toast("테스트 자리가 이미 있어요"); return; }
  try {
    const b = writeBatch(db);
    b.set(studentRef(await nameKey(maskName(TEST.name))), { no: TEST.no });
    b.set(accRef(TEST.no), { code: "", kz_id: "", kz_pw: "", mc_id: "", mc_pw: "" });
    b.set(rosterRef(), { list: [...S.roster, { no: TEST.no, name: maskName(TEST.name), test: true }], at: serverTimestamp() }, { merge: true });
    await b.commit(); toast("테스트 자리를 만들었어요. 학생 화면에서 이름에 '테스트'를 넣어요");
  } catch (e) { toast("만들지 못했어요: " + e.code); }
}

async function saveRoster(text, msg) {
  const rows = text.split(/\r?\n/).map((l) => l.split(/\t|,/).map((x) => x.trim())).filter((c) => c[0]);
  if (!rows.length) { msg.textContent = "붙여넣은 내용이 없어요."; return; }
  const list = [], seen = new Set();
  for (const [i, c] of rows.entries()) {
    const name = maskName(c[0]);
    if (seen.has(name)) { msg.textContent = `가린 이름이 겹쳐요: ${name}. 한 명은 이름 뒤에 숫자를 붙여 구별해 주세요.`; return; }
    seen.add(name); list.push({ no: i + 1, name, code: c[1] || "", kz_id: c[2] || "", kz_pw: c[3] || "", mc_id: c[4] || "", mc_pw: c[5] || "" });
  }
  if (!confirm(`${list.length}명으로 명단을 바꿀까요?`)) return;
  msg.textContent = "저장 중…";
  try {
    const old = await getDocs(collection(db, "students"));
    const b = writeBatch(db);
    old.forEach((d) => b.delete(d.ref));
    for (const r of list) {
      b.set(studentRef(await nameKey(r.name)), { no: r.no });
      b.set(accRef(r.no), { code: r.code, kz_id: r.kz_id, kz_pw: r.kz_pw, mc_id: r.mc_id, mc_pw: r.mc_pw });
    }
    // 테스트 학생 자리(99번, 이름 "테스트"): 강사가 학생 화면을 미리 써 볼 때
    b.set(studentRef(await nameKey(maskName(TEST.name))), { no: TEST.no });
    b.set(accRef(TEST.no), { code: "", kz_id: "", kz_pw: "", mc_id: "", mc_pw: "" });
    b.set(rosterRef(), { list: [...list.map(({ no, name }) => ({ no, name })), { no: TEST.no, name: maskName(TEST.name), test: true }], at: serverTimestamp() });
    await b.commit();
    msg.textContent = `${list.length}명을 저장했어요.`; drawRight();
  } catch (e) { console.error(e); msg.textContent = "저장하지 못했어요: " + e.code; }
}

function toolsTab(R) {
  // 학생 한 명에게 파일 보내기(고쳐 준 월드 등). 그 학생과 강사만 내려받아요.
  const gsel = el("select", {}, el("option", { value: "" }, "학생 고르기"), ...(S.roster || []).map((r) => el("option", { value: r.no }, `${r.no}번 ${r.name}`)));
  const ginp = el("input", { type: "file", hidden: true });
  const glist = el("div");
  const drawGifts = () => getDocs(respCol(GIFT.w, GIFT.act)).then((qs) => glist.replaceChildren(...(qs.empty ? [el("p", { class: "muted" }, "보낸 파일이 없어요")] :
    qs.docs.map((d) => el("p", {}, `${d.id}번 ${nameOf(S.roster, d.id)} · ${d.data().data.name} (${fmtSize(d.data().data.size)})`))))).catch(() => {});
  const gbtn = el("button", { class: "btn small", onclick: () => { if (!gsel.value) return toast("받을 학생을 먼저 골라 주세요"); ginp.click(); } }, "파일 골라 보내기");
  ginp.onchange = async () => {
    const f = ginp.files[0]; ginp.value = ""; if (!f || !gsel.value) return;
    gbtn.disabled = true; gbtn.textContent = "보내는 중…";
    try { await uploadFile(GIFT.w, GIFT.act, gsel.value, f); toast(`${gsel.value}번에게 보냈어요`); drawGifts(); } catch (e) { toast("보내지 못했어요: " + (e.code || e.message)); }
    gbtn.disabled = false; gbtn.textContent = "파일 골라 보내기";
  };
  R.append(el("p", { class: "flabel" }, "📥 학생에게 파일 보내기 (그 학생 🧱 월드 파일 창에 내려받기 버튼이 생겨요 · 다시 보내면 바뀌어요)"),
    el("div", { class: "row wrap" }, gsel, gbtn, ginp), glist);
  drawGifts();
  { const vf = el("div"); R.append(el("p", { class: "flabel" }, "🎬 4주차 학생 세로 영상"), vf);
    getDocs(respCol(4, "video")).then((qs) => drawResults(vf, 4, "video", qs.docs.map((d) => ({ no: d.id, ...d.data() })), { roster: S.roster, showTest: true,
      onDownload: (d) => downloadFile(4, "video", d.no, d.data).catch((e) => toast("내려받지 못했어요: " + e.code)), onPlay: (d) => playFile(4, "video", d.no, d.data).catch((e) => toast("틀지 못했어요: " + e.code)) })).catch(() => vf.append(el("p", { class: "muted" }, "불러오지 못했어요"))); }
  for (const w of [4, 3, 2, 1]) {
    const wf = el("div"); R.append(el("p", { class: "flabel" }, `🧱 ${w}주차 학생 월드 파일` + (w === 1 ? " (연습 월드)" : "")), wf);
    getDocs(respCol(w, "mc-file")).then((qs) => {
      const docs = qs.docs.map((d) => ({ no: d.id, ...d.data() }));
      drawResults(wf, w, "mc-file", docs, { roster: S.roster, showTest: true, onDownload: (d) => downloadFile(w, "mc-file", d.no, d.data).catch((e) => toast("내려받지 못했어요: " + e.code)) });
    }).catch(() => wf.append(el("p", { class: "muted" }, "불러오지 못했어요")));
  }
  R.append(el("p", { class: "flabel" }, "제출 내용 내려받기 (CSV, 사진 제외)"),
    el("div", { class: "row wrap" }, [1, 2, 3, 4].map((w) => el("button", { class: "btn small", onclick: () => exportCsv(w) }, `${w}주차 CSV`))),
    el("p", { class: "flabel" }, "이번 주 진행"),
    el("div", { class: "row wrap" },
      el("button", { class: "btn small ghost", onclick: () => confirm("이번 주 슬라이드를 처음으로 돌릴까요?") && goto(0) }, "슬라이드 처음으로"),
      el("button", { class: "btn small ghost", onclick: async () => { if (confirm("이번 주 모든 활동의 제출을 닫을까요?")) { const m = {}; Object.keys(ACTS[S.week]).forEach((k) => (m[k] = true)); await updateDoc(sessRef(S.week), { closed: m }); } } }, "이번 주 제출 모두 닫기"),
      el("button", { class: "btn small ghost", onclick: async () => { await updateDoc(sessRef(S.week), { closed: {} }); } }, "이번 주 제출 모두 열기")));
}

async function exportCsv(w) {
  const rows = [["주차", "활동", "번호", "이름", "모둠", "내용"]];
  for (const [id, a] of Object.entries(ACTS[w])) {
    if (!responds(w, id)) continue;
    const qs = await getDocs(respCol(w, id));
    qs.forEach((d) => {
      const data = d.data().data || {};
      const fmt = (x) => Object.entries(x).filter(([, v]) => !(Array.isArray(v) && v.some((s) => String(s || "").startsWith("data:")))).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" | ");
      const parts = a.multi ? (data.items || []).map(fmt) : [fmt(data)];
      parts.forEach((p) => rows.push([w, a.title, d.id, nameOf(S.roster, d.id), S.teamMap[d.id] || "", p]));
    });
  }
  const csv = "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `발명탐정단_${w}주차.csv` });
  document.body.append(a); a.click(); a.remove();
}

// 4주차 발표 차례: 모둠마다 ① 세로 영상 ② 발표문 ③ AI 모델 링크를 한곳에 모아요
function showcaseRedraw(R) { R.replaceChildren(); showcase(R); }
async function showcase(R) {
  const box = el("div"); R.append(el("p", { class: "flabel" }, "🎤 모둠별 발표 자료 (① 영상 → ② 발표문 → ③ AI 모델)"), box);
  box.append(el("p", { class: "muted" }, "불러오는 중…"));
  try {
    const [vq, aq, tq] = await Promise.all([getDocs(respCol(4, "video")), getDocs(respCol(4, "ai-train")), getDocs(respCol(3, "tm-link-3"))]);
    const vid = {}, ai = {};
    vq.forEach((d) => { const x = d.data().data; if (x && x.chunks) vid[d.id] = x; });
    const addAi = (d) => { const x = d.data().data || {}; const u = safeUrl(x.sent || x.url); if (u && !ai[d.id]) ai[d.id] = { u, what: x.what || "" }; };
    aq.forEach(addAi); tq.forEach(addAi);
    const nos = (S.roster || []).map((r) => String(r.no));
    const teamOf = (no) => Number(S.teamMap[no]) || 0;
    const all = [...Array(S.nTeams || 0).keys()].map((i) => i + 1).filter((t) => nos.some((no) => teamOf(no) === t));
    let saved = []; try { saved = JSON.parse(localStorage.getItem("ci-pres-order") || "[]"); } catch {}
    const order = saved.filter((t) => all.includes(t)).concat(all.filter((t) => !saved.includes(t)));
    const move = (t, d) => { const i = order.indexOf(t), j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; localStorage.setItem("ci-pres-order", JSON.stringify(order)); showcaseRedraw(R); };
    const teams = order.concat(nos.some((no) => !teamOf(no)) ? [0] : []);
    box.replaceChildren(el("p", { class: "muted" }, "▲▼로 발표 순서를 바꿔요 (이 기기에 저장돼요)"), ...teams.map((t) => {
      const mem = nos.filter((no) => teamOf(no) === t);
      if (!mem.length) return null;
      const vids = mem.filter((no) => vid[no]), ais = mem.filter((no) => ai[no]);
      return el("div", { class: "card", style: `border-left:8px solid ${t ? teamColor(t) : "#ccc"};margin:8px 0;padding:10px 14px` },
        el("div", { class: "row wrap" }, t ? el("b", { style: "font-size:1.4em" }, `${order.indexOf(t) + 1}번째`) : null,
          el("p", { class: "flabel" }, t ? `${t}모둠` : "모둠 미정", el("span", { class: "muted" }, ` · ${mem.map((no) => nameOf(S.roster, no)).join(", ")}`)),
          t ? el("button", { class: "btn small", disabled: order.indexOf(t) === 0, onclick: () => move(t, -1) }, "▲") : null,
          t ? el("button", { class: "btn small", disabled: order.indexOf(t) === order.length - 1, onclick: () => move(t, 1) }, "▼") : null),
        el("div", { class: "row wrap" }, el("b", {}, "① 영상 "), vids.length ? vids.map((no) => el("button", { class: "btn small", onclick: () => playFile(4, "video", no, vid[no]).catch((e) => toast("틀지 못했어요: " + e.code)) }, `▶ ${nameOf(S.roster, no)}`)) : el("span", { class: "muted" }, "아직 낸 영상 없음")),
        t ? el("div", { class: "row wrap" }, el("b", {}, "② 발표문 "), el("a", { class: "btn small", href: `p.html?t=${t}`, target: "_blank" }, `📑 ${t}모둠 발표문 열기`)) : null,
        el("div", { class: "row wrap" }, el("b", {}, "③ AI 모델 "), ais.length ? ais.map((no) => el("a", { class: "btn small ghost", href: ai[no].u, target: "_blank", rel: "noopener" }, `🤖 ${nameOf(S.roster, no)}${ai[no].what ? " · " + ai[no].what : ""}`)) : el("span", { class: "muted" }, "링크 없음")),
        el("p", { class: "muted" }, "④ 한마디 · 질문 1개 · 칭찬 1개"));
    }).filter(Boolean));
  } catch (e) { console.error(e); box.replaceChildren(el("p", { class: "muted" }, "불러오지 못했어요: " + (e.code || e.message))); }
}
