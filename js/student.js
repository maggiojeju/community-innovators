import { auth, anon, getDoc, setDoc, deleteDoc, onSnapshot, serverTimestamp, signOut, stateRef, sessRef, rosterRef, teamCol, teamRef, accRef, studentRef, memberRef, respCol, respRef, errMsg } from "./fb.js";
import { loadDeck, ACTS, syncSess } from "./deck.js";
import { SlideView } from "./slide-view.js";
import { renderActivity, presUrl, membersBox, clearAllDrafts } from "./acts.js";
import { el, $, toast, maskName, nameKey, copyText } from "./ui.js";
import { fileBox, giftBox, GIFT } from "./files.js";
import { drawResults } from "./results.js";
import { clearTrainer } from "./ai-train.js";

const S = { no: null, name: "", week: 1, curWeek: 0, nTeams: 0, sess: { current: 0, step: 0 }, view: 0, follow: true, deck: null, roster: [], teamMap: {}, acc: null, actKey: "", cleanup: () => {}, unsess: () => {} };
const LS = "ci-name";

async function main() {
  const [deck, user] = await Promise.all([loadDeck(), anon()]);
  S.deck = deck;
  let m = null;
  try { const s = await getDoc(memberRef(user.uid)); if (s.exists()) m = s.data(); } catch {}
  $("#gate-msg").textContent = "";
  let saved = ""; try { saved = localStorage.getItem(LS) || ""; } catch {}
  if (m && saved) {
    $("#again").hidden = false; $("#again-name").textContent = saved;
    $("#again-yes").onclick = () => start(m.no, saved);
    $("#again-no").onclick = () => leave();
  } else askName(user);
}

function askName(user) {
  $("#again").hidden = true;
  const f = $("#name-form"), msg = $("#gate-msg");
  f.hidden = false; $("#sname").focus();
  if (new URLSearchParams(location.search).has("test")) { $("#sname").value = "테스트"; setTimeout(() => f.requestSubmit(), 0); }
  f.onsubmit = async (e) => {
    e.preventDefault();
    const raw = $("#sname").value.trim();
    if (raw.replace(/\s/g, "").length < 2) { msg.textContent = "이름을 성까지 모두 적어 주세요."; return; }
    const masked = maskName(raw);
    msg.textContent = "찾는 중…";
    try {
      const s = await getDoc(studentRef(await nameKey(masked)));
      if (!s.exists()) { msg.textContent = "명단에서 이름을 찾지 못했어요. 띄어쓰기 없이 다시 적거나 선생님께 알려 주세요."; return; }
      const no = String(s.data().no);
      await setDoc(memberRef(user.uid), { no, at: serverTimestamp() });
      try { localStorage.setItem(LS, masked); } catch {}
      S.showInfo = true; // 이름으로 처음 들어오면 내 정보 창을 바로 열어요
      start(no, masked);
    } catch (err) { console.error(err); msg.textContent = "입장하지 못했어요. 잠시 뒤 다시 눌러 주세요."; }
  };
}

async function leave() {
  clearAllDrafts(); clearTrainer();
  try { await deleteDoc(memberRef(auth.currentUser.uid)); } catch {}
  try { localStorage.removeItem(LS); } catch {}
  if (auth.currentUser && auth.currentUser.isAnonymous) await signOut(auth).catch(() => {}); // 강사 계정은 로그아웃하지 않아요
  location.reload();
}

function start(no, name) {
  S.no = no; S.name = name;
  $("#gate").hidden = true; $("#app").hidden = false;
  $("#me").textContent = `🕵️ ${name} · 내 정보`;
  $("#me").onclick = openDrawer;
  $("#worldbtn").onclick = openWorld;
  onSnapshot(respRef(GIFT.w, GIFT.act, no), (g) => { // 선생님이 보낸 파일이 있으면 버튼에 표시
    $("#worldbtn").textContent = g.exists() ? "🧱 월드 파일 📥" : "🧱 월드 파일";
    if (g.exists() && !S.giftTold) { S.giftTold = true; toast("선생님이 보낸 파일이 있어요. 🧱 월드 파일을 눌러 보세요"); }
  }, () => {});
  $("#seebtn").onclick = openSee;
  $("#aibtn").onclick = openModel;
  $("#out").onclick = () => { if (confirm("나갈까요? 다음 친구가 자기 이름으로 들어올 수 있어요.")) leave(); };
  $("#myteam").onchange = async (e) => {
    const t = Number(e.target.value); if (!t) return;
    try { await setDoc(teamRef(no), { t, at: serverTimestamp() }); toast(`${t}모둠으로 정했어요`); openMembers(t); } catch (er) { toast(errMsg(er)); }
  };
  S.sv = new SlideView($("#slide"));
  onSnapshot(stateRef(), (s) => {
    const st = s.exists() ? s.data() : {};
    const w = Number(st.week) || 1, n = Number(st.teams) || 0;
    const nChanged = n !== S.nTeams; S.nTeams = n;
    // 강사가 주차를 바꾸면 지금 주차를 보던 학생은 새 주차로 따라가요. 지난 주차는 위쪽 주차 고르기로 계속 볼 수 있어요.
    if (w !== S.curWeek || !S.sessOn) {
      const follow = !S.sessOn || S.week === S.curWeek || S.week > w;
      S.curWeek = w;
      if (follow) { S.week = w; subSession(); }
      drawWeekSel();
    }
    if (nChanged) { drawTeamSel(); S.actKey = ""; render(); }
  }, () => toast("연결이 끊겼어요. 새로고침해 주세요"));
  onSnapshot(rosterRef(), (s) => { S.roster = s.exists() ? s.data().list || [] : []; }, () => {});
  onSnapshot(teamCol(), (qs) => {
    const m = {}; qs.forEach((d) => (m[d.id] = Number(d.data().t)));
    const changed = m[no] !== S.teamMap[no]; S.teamMap = m;
    if (changed) { drawTeamSel(); S.actKey = ""; render(); }
  }, () => {});
  onSnapshot(accRef(no), (s) => { S.acc = s.exists() ? s.data() : {}; S.actKey = ""; render(); if (S.showInfo) { S.showInfo = false; openDrawer(); } }, () => { S.acc = {}; });
  $("#prev").onclick = () => go(S.view - 1);
  $("#next").onclick = () => go(S.view + 1);
  $("#now").onclick = () => go(S.sess.current || 0);
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === "ArrowLeft") go(S.view - 1);
    if (e.key === "ArrowRight") go(S.view + 1);
  });
}

function subSession() {
  S.unsess(); S.sessOn = true; S.follow = true;
  S.unsess = onSnapshot(sessRef(S.week), (s) => {
    const raw = s.exists() ? s.data() : { current: 0, step: 0 };
    const synced = syncSess(raw, slides()); if (!synced) return;
    S.sess = synced;
    const cur = Math.min(S.sess.current || 0, slides().length - 1);
    if (S.follow || S.view > cur || S.view < lo()) S.view = cur;
    render();
  }, (e) => { console.error(e); toast("연결이 끊겼어요. 새로고침해 주세요"); });
}

function drawWeekSel() {
  const sel = $("#wk");
  sel.replaceChildren(...Array.from({ length: S.curWeek }, (_, i) => el("option", { value: i + 1, selected: S.week === i + 1 }, `${i + 1}주차` + (i + 1 === S.curWeek ? " (이번 주)" : ""))));
  sel.onchange = () => { const w = Number(sel.value); if (w && w !== S.week) { S.week = w; S.actKey = ""; subSession(); } };
}

const slides = () => S.deck.weeks[S.week] || [];
// 강사가 연 범위: live일 때 from ~ current 슬라이드만 볼 수 있어요
const live = () => !!S.sess.live;
const lo = () => Math.min(Number(S.sess.from) || 0, S.sess.current || 0);
const myTeam = () => { const t = S.teamMap[S.no]; return t >= 1 && t <= S.nTeams ? t : null; };

function drawTeamSel() {
  const sel = $("#myteam"), t = myTeam();
  sel.replaceChildren(el("option", { value: "" }, S.nTeams ? "모둠 고르기" : "모둠 미정"), ...Array.from({ length: S.nTeams }, (_, i) => el("option", { value: i + 1, selected: t === i + 1 }, `${i + 1}모둠`)));
  sel.disabled = !S.nTeams;
  const pb = $("#presbtn"); pb.hidden = !t; if (t) pb.href = presUrl(t);
}

function go(i) {
  const cur = S.sess.current || 0;
  if (!live()) return;
  if (i < lo() || i > cur) { toast(i > cur ? "선생님보다 앞서 갈 수 없어요" : "선생님이 연 곳부터 볼 수 있어요"); return; }
  S.view = i; S.follow = i === cur;
  render();
}

function render() {
  if (!S.deck || !S.sv) return;
  const list = slides(); if (!list.length) return;
  const isLive = live();
  $("#wait").hidden = isLive; $("#main").hidden = !isLive;
  $("#prev").hidden = $("#next").hidden = $("#pos").hidden = !isLive;
  if (!isLive) { $("#now").hidden = true; $("#behind").hidden = true; if (S.actKey !== "wait") { S.actKey = "wait"; S.cleanup(); S.cleanup = () => {}; $("#act").replaceChildren(); } return; }
  const cur = Math.min(S.sess.current || 0, list.length - 1), slide = list[S.view] || list[0];
  S.sv.show(S.deck.css, slide, S.view === cur ? (S.sess.step || 0) : null);
  $("#prev").disabled = S.view <= lo();
  $("#next").disabled = S.view >= cur;
  $("#now").hidden = S.view === cur;
  $("#pos").textContent = `${S.view - lo() + 1} / ${cur - lo() + 1}`;
  $("#behind").hidden = S.view === cur;
  const id = slide.id, sess = S.sess;
  const open = !(sess.closed || {})[id], rev = !!(sess.reveal || {})[id];
  const key = `${S.week}|${id}|${open}|${rev}|${myTeam()}|${S.nTeams}`;
  if (key === S.actKey) return;
  S.actKey = key;
  S.cleanup();
  S.cleanup = renderActivity($("#act"), { w: S.week, id, no: S.no, name: S.name, open: () => open, revealed: () => rev, team: myTeam, nTeams: () => S.nTeams, roster: () => S.roster, teamMap: () => S.teamMap, acc: () => S.acc });
}

// 친구들 제출 모아 보기: 지난 주차는 전부, 이번 주차는 선생님이 지나온 슬라이드까지
function openSee() {
  const d = $("#drawer");
  const card = el("div", { class: "drawer-card wide" }, el("h2", {}, "👀 친구들 제출"));
  const close = () => { offs.forEach((f) => f()); d.hidden = true; };
  const offs = [];
  const items = [];
  for (let w = 1; w <= S.curWeek; w++) {
    const list = S.deck.weeks[w] || [];
    const upto = w === S.week ? (live() ? (S.sess.current || 0) : -1) : w < S.curWeek ? list.length - 1 : -1;
    list.forEach((s, i) => { const a = (ACTS[w] || {})[s.id]; if (i <= upto && a && (a.type === "form" || a.type === "aitrain")) items.push({ w, id: s.id, a }); });
  }
  if (!items.length) card.append(el("p", { class: "muted" }, "아직 볼 수 있는 제출이 없어요."));
  const sel = el("select", { class: "sel big" }, ...items.map((it, k) => el("option", { value: k }, `${it.w}주차 · ${it.a.title}`)));
  const host = el("div");
  const show = () => {
    offs.forEach((f) => f()); offs.length = 0;
    const it = items[Number(sel.value)]; if (!it) return;
    offs.push(onSnapshot(respCol(it.w, it.id), (qs) => {
      const docs = qs.docs.map((x) => ({ no: x.id, ...x.data() }));
      drawResults(host, it.w, it.id, docs, { roster: S.roster, teamMap: S.teamMap, nTeams: S.nTeams, compact: true, myTeam: myTeam() });
    }, () => host.replaceChildren(el("p", { class: "muted" }, "불러오지 못했어요"))));
  };
  if (items.length) { sel.value = String(items.length - 1); sel.onchange = show; card.append(sel, host); show(); }
  card.append(el("button", { class: "btn", onclick: close }, "닫기"));
  d.replaceChildren(card); d.hidden = false;
  d.onclick = (e) => { if (e.target === d) close(); };
}

function openWorld() {
  // 주차마다 따로 저장해요 (다음 주에 올려도 지난주 파일은 남아요).
  const w = Math.min(4, Math.max(1, S.week || 1));
  const d = $("#drawer"); const card = el("div", { class: "drawer-card" }, el("h2", {}, `🧱 ${w}주차 월드 파일 올리기`));
  const offG = giftBox(card, S.no);
  const off0 = fileBox(card, { no: S.no }, { w, act: "mc-file" });
  const off = () => { offG(); off0(); };
  card.append(el("button", { class: "btn", onclick: () => { off(); d.hidden = true; } }, "닫기"));
  d.replaceChildren(card); d.hidden = false;
  d.onclick = (e) => { if (e.target === d) { off(); d.hidden = true; } };
}

// 🤖 AI 모델: 슬라이드와 상관없이 4주차 AI 가르치기 화면(학습 시작, 내 모델 링크 열기·복사, 링크 제출)을 열어요.
// 저장·제출은 규칙상 4주차 학생 화면이 열려 있고 그 활동이 닫히지 않았을 때만 돼요.
function openModel() {
  const d = $("#drawer"); const card = el("div", { class: "drawer-card wide" }, el("h2", {}, "🤖 내 발명품 AI 모델"));
  const host = el("div"); card.append(host);
  const off = renderActivity(host, { w: 4, id: "ai-train", no: S.no, name: S.name, open: () => true, revealed: () => true, team: myTeam, nTeams: () => S.nTeams, roster: () => S.roster, teamMap: () => S.teamMap, acc: () => S.acc }) || (() => {});
  const close = () => { off(); d.hidden = true; };
  card.append(el("button", { class: "btn", onclick: close }, "닫기"));
  d.replaceChildren(card); d.hidden = false;
  d.onclick = (e) => { if (e.target === d) close(); };
}

// 모둠을 고르면 바로 모둠원 이름을 쓸 수 있게
function openMembers(t) {
  const d = $("#drawer"); const card = el("div", { class: "drawer-card" }, el("h2", {}, `👥 ${t}모둠 모둠원`));
  const off = membersBox(card, S.week, S.no, t) || (() => {});
  const close = () => { off(); d.hidden = true; };
  card.append(el("button", { class: "btn", onclick: close }, "닫기"));
  d.replaceChildren(card); d.hidden = false;
  d.onclick = (e) => { if (e.target === d) close(); };
}

function openDrawer() {
  const d = $("#drawer"), a = S.acc || {};
  const row = (label, v, what) => el("div", { class: "codebox" }, el("span", { class: "muted" }, label), el("b", { class: "code small" }, v || "—"), v ? el("button", { class: "btn", onclick: () => copyText(v, `${what}을(를) 복사했어요`) }, "복사") : null);
  d.replaceChildren(el("div", { class: "drawer-card" },
    el("h2", {}, `🕵️ ${S.name}`),
    el("p", { class: "muted" }, "[복사]를 누르고 로그인 칸에 붙여넣어요. 이 창은 위쪽 내 이름 버튼으로 다시 열 수 있어요."),
    el("p", { class: "flabel" }, "학생코드 (설문용)"), a.code ? el("button", { class: "btn", onclick: () => copyText(a.code, "학생코드를 복사했어요") }, "📋 내 학생코드 복사하기") : el("p", { class: "muted" }, "—"),
    el("p", { class: "flabel" }, "키즐링 계정"), row("아이디", a.kz_id, "아이디"), row("비밀번호", a.kz_pw, "비밀번호"),
    a.mc_id ? [el("p", { class: "flabel" }, "마인크래프트 계정"), row("아이디", a.mc_id, "아이디"), row("비밀번호", a.mc_pw, "비밀번호")] : null,
    myTeam() ? el("button", { class: "btn", onclick: () => openMembers(myTeam()) }, `👥 ${myTeam()}모둠 모둠원 이름 쓰기`) : null,
    el("button", { class: "btn primary", onclick: () => (d.hidden = true) }, "닫기")));
  d.hidden = false;
  d.onclick = (e) => { if (e.target === d) d.hidden = true; };
}

main().catch((e) => { console.error(e); $("#gate").hidden = false; $("#gate-msg").textContent = "불러오지 못했어요. 새로고침해 주세요."; });
