// 학생 화면 오른쪽 활동 칸
import { db, doc, getDoc, setDoc, deleteDoc, onSnapshot, serverTimestamp, respRef, respCol, teamRef, accRef, presRef, errMsg } from "./fb.js";
import { actOf, SURVEY_URL, MODEL_LINKS } from "./deck.js";
import { drawResults } from "./results.js";
import { watchMembers, saveMembers } from "./members.js";
import { hintBox } from "./hints.js";
import { fileBox, uploadFile, playFile } from "./files.js";
import { openTrainer } from "./ai-train.js";
import { openVertical } from "./vertical.js";
import { el, toast, safeUrl, safeImg, resizeImage, copyText, lightbox } from "./ui.js";

// 작성 중인 내용(아직 제출 전) 보관: 선생님이 슬라이드를 넘겨도 사라지지 않게.
// 메모리에 두고, 새로고침에도 남도록 이 기기 localStorage에도 넣어요(사진이 커서 못 넣으면 메모리만).
const DRAFTS = new Map();
const dKey = (ctx, id) => `ci-draft|${ctx.no}|${ctx.w}|${id}`;
export function getDraft(ctx, id) {
  const k = dKey(ctx, id);
  if (DRAFTS.has(k)) return DRAFTS.get(k);
  try { const v = localStorage.getItem(k); if (v) { const d = JSON.parse(v); DRAFTS.set(k, d); return d; } } catch {}
  return null;
}
export function setDraft(ctx, id, data) {
  const k = dKey(ctx, id); DRAFTS.set(k, data);
  try { localStorage.setItem(k, JSON.stringify(data)); } catch { try { localStorage.removeItem(k); } catch {} }
}
export function clearDraft(ctx, id) {
  const k = dKey(ctx, id); DRAFTS.delete(k);
  try { localStorage.removeItem(k); } catch {}
}
// 나가기 할 때 이 기기에 남은 작성 중 내용 지우기 (공용 기기)
export function clearAllDrafts() {
  DRAFTS.clear();
  try { Object.keys(localStorage).filter((k) => k.startsWith("ci-draft|")).forEach((k) => localStorage.removeItem(k)); } catch {}
}
const draftNote = () => el("p", { class: "draftnote" }, "✏️ 아직 제출하지 않은 작성 중인 내용이에요. 다 쓰면 제출 버튼을 눌러요.");

// 저장한 AI 모델을 여는 주소. NPC 버튼에도 달아요.
export const modelUrl = (w, no) => new URL(`m.html?w=${w}&n=${no}`, location.href).href;
export const presUrl = (t) => new URL(`p.html?t=${t}`, location.href).href.replace(/index\.html/, "");

// ctx: { w, id, no, name, open(), revealed(), team(), nTeams(), roster(), teamMap(), acc() }
export function renderActivity(host, ctx) {
  host.replaceChildren();
  const a = actOf(ctx.w, ctx.id);
  const subs = [];
  const done = () => subs.forEach((f) => f());
  if (!a) {
    host.appendChild(el("div", { class: "idle" }, el("p", { class: "big-emoji" }, "🔎"), el("p", {}, "지금은 슬라이드를 함께 봐요."), presButton(ctx)));
    return done;
  }
  host.appendChild(el("h2", { class: "act-title" }, a.title));
  // revealLinks: 선생님이 정답을 공개한 뒤에만 보이는 링크
  const links = [...(a.links || []), ...(a.revealLinks && ctx.revealed && ctx.revealed() ? a.revealLinks : [])];
  if (links.length) host.appendChild(el("div", { class: "links" }, links.map(([t, u]) => el("a", { class: "btn link", href: u, target: "_blank", rel: "noopener" }, t + " ↗"))));
  const box = el("div", { class: "act-body" }); host.appendChild(box);
  const R = { survey, info, team, quiz, form, account, mylinks, pres, review, aitrain, vertical, file: (b, a2, c) => { const off = fileBox(b, c, a2.from ? { w: a2.from[0], act: a2.from[1] } : {}); if (a2.help && c.no) helpBox(b, a2.from ? a2.from[0] : 1, c); return off; } }[a.type];
  if (R) { const off = R(box, a, ctx); if (off) subs.push(off); }
  if (a.world && ctx.no) { box.append(el("hr"), el("h3", {}, "🧱 중간 저장: 월드 파일 올리기·내려받기"), el("p", { class: "muted" }, "계정 로그인 횟수가 끝나 가면 지금 월드를 올려 두고, 다른 계정이나 기기에서 [내 파일 내려받기]로 받아 이어서 만들어요. 나중에 올린 파일이 덮어써요.")); subs.push(fileBox(box, ctx, { w: 4, act: "mc-file" })); }
  if (a.account && a.type !== "account") account(box, { which: a.account }, ctx);
  if (a.hints && ctx.no) hintBox(box, ctx); // 발문 질문 카드
  return done;
}

function presButton(ctx) {
  const t = ctx.team();
  return t ? el("a", { class: "btn ghost", href: presUrl(t), target: "_blank" }, `📑 ${t}모둠 발표문 보기`) : null;
}
const closedNote = (ctx) => (ctx.open() ? null : el("p", { class: "closed" }, "🔒 지금은 제출이 닫혀 있어요."));

function info(box, a, ctx) {
  box.append(el("p", { class: "lead" }, a.text || ""));
  if (a.pres) box.append(presButton(ctx) || el("p", { class: "muted" }, "모둠을 고르면 발표문을 볼 수 있어요."));
  if (a.myVideo && ctx.no) getDoc(respRef(4, "video", ctx.no)).then((s) => { const d = s.exists() ? s.data().data : null;
    if (d && d.chunks) box.append(el("button", { class: "btn big", onclick: () => playFile(4, "video", ctx.no, d).catch((e) => toast("틀지 못했어요: " + e.code)) }, "▶ 내가 낸 세로 영상 틀기")); }).catch(() => {});
}

function survey(box, a, ctx) {
  const acc = ctx.acc() || {};
  const code = acc.code || "";
  box.append(
    el("p", { class: "lead" }, `${a.kind} 설문은 이름 대신 학생코드로 해요.`),
    code ? el("button", { class: "btn big", onclick: () => copyText(code, "학생코드를 복사했어요") }, "📋 내 학생코드 복사하기")
      : el("p", { class: "warn" }, "학생코드가 없어요. 선생님께 알려 주세요."),
    el("p", { class: "muted" }, "학생코드는 나만 쓰는 코드라 화면에 보이지 않아요. 버튼을 누르면 복사돼요."),
    el("ol", { class: "steps" }, el("li", {}, "[내 학생코드 복사하기]를 눌러요"), el("li", {}, "[설문 열기]를 눌러 새 창을 열어요"), el("li", {}, "학생코드 칸에 붙여넣고 설문을 끝까지 해요")),
    el("a", { class: "btn big primary", href: SURVEY_URL, target: "_blank", rel: "noopener" }, `${a.kind} 설문 열기 ↗`));
  const chk = el("button", { class: "btn" }, "설문을 다 했어요 ✓");
  const set = (d) => { chk.textContent = d ? "다 했어요 ✓ (완료)" : "설문을 다 했어요 ✓"; chk.classList.toggle("on", !!d); };
  chk.onclick = async () => {
    try { await setDoc(respRef(ctx.w, ctx.id, ctx.no), { no: ctx.no, data: { done: true }, at: serverTimestamp() }); set(true); toast("완료로 표시했어요"); }
    catch (e) { toast(errMsg(e)); }
  };
  box.append(chk);
  return onSnapshot(respRef(ctx.w, ctx.id, ctx.no), (s) => set(s.exists()), () => {});
}

function team(box, a, ctx) {
  const n = ctx.nTeams();
  const cur = ctx.team();
  box.append(el("p", { class: "lead" }, n ? "선생님이 정해 준 내 모둠 번호를 눌러요." : "선생님이 모둠 수를 정하면 여기에 번호가 나와요."));
  const g = el("div", { class: "teamgrid" });
  for (let t = 1; t <= n; t++) {
    g.append(el("button", { class: "btn team" + (cur === t ? " on" : ""), onclick: async () => {
      try { await setDoc(teamRef(ctx.no), { t, at: serverTimestamp() }); toast(`${t}모둠으로 정했어요`); } catch (e) { toast(errMsg(e)); }
    } }, `${t}모둠`));
  }
  box.append(g);
  if (!cur) return;
  box.append(el("p", { class: "muted" }, `지금 내 모둠: ${cur}모둠`));
  return membersBox(box, ctx.w, ctx.no, cur);
}

// 모둠원 이름 쓰기 칸 (모둠 고르기 슬라이드, 내 이름 창에서 써요)
export function membersBox(box, w, no, cur) {
  // 모둠원 이름 쓰기 (모둠 친구 누구든 고칠 수 있어요)
  const inp = el("input", { type: "text", maxlength: "120", placeholder: "예) 지원, 민규, 서연, 하준" });
  const shown = el("p", { class: "muted" });
  const btn = el("button", { class: "btn primary", onclick: async () => {
    const v = inp.value.trim(); if (!v) { toast("모둠원 이름을 써 주세요"); return; }
    btn.disabled = true;
    try { await saveMembers(w, no, cur, v); toast("모둠원 이름을 저장했어요"); } catch (e) { toast(errMsg(e)); }
    btn.disabled = false;
  } }, "저장");
  box.append(el("p", { class: "flabel" }, `${cur}모둠 모둠원 이름`), el("div", { class: "row" }, inp, btn), shown);
  let touched = false; inp.oninput = () => (touched = true);
  return watchMembers((m) => {
    const v = m[cur] || "";
    shown.textContent = v ? `지금 저장된 이름: ${v}` : "아직 아무도 쓰지 않았어요. 한 명이 대표로 써도 돼요.";
    if (!touched) inp.value = v;
  });
}

function quiz(box, a, ctx) {
  let mine = {};
  const wrap = el("div", { class: "quiz" }); box.append(wrap);
  const draw = () => {
    wrap.replaceChildren(closedNote(ctx) || "");
    a.items.forEach((it, qi) => {
      const row = el("div", { class: "qitem" }, el("p", { class: "q" }, it.q));
      const opts = el("div", { class: "opts" });
      it.opts.forEach((o, oi) => {
        const on = mine[qi] === oi, rev = ctx.revealed();
        const b = el("button", { class: "btn opt" + (on ? " on" : "") + (rev && it.answer === oi ? " right" : "") + (rev && on && it.answer !== oi ? " wrong" : ""), disabled: !ctx.open() }, o);
        b.onclick = async () => {
          mine = { ...mine, [qi]: oi }; draw();
          try { await setDoc(respRef(ctx.w, ctx.id, ctx.no), { no: ctx.no, data: { a: mine }, at: serverTimestamp() }); } catch (e) { toast(errMsg(e)); }
        };
        opts.append(b);
      });
      row.append(opts); wrap.append(row);
    });
    if (ctx.revealed()) wrap.append(el("p", { class: "muted" }, "초록 테두리가 정답이에요."));
  };
  draw();
  return onSnapshot(respRef(ctx.w, ctx.id, ctx.no), (s) => { if (s.exists()) { mine = (s.data().data || {}).a || {}; draw(); } }, () => {});
}

// 글·선택·링크·사진 칸
function fieldInput(f, val, onImgs) {
  const lab = el("label", { class: "flabel" }, f.label, f.req ? el("span", { class: "req" }, " *") : null);
  if (f.k === "radio" && f.many) { // 여러 개 고르기: data-v="0,2"
    const g = el("div", { class: "opts wrap", "data-id": f.id });
    const sel = new Set(Array.isArray(val) ? val : val != null ? [val] : []);
    const sync = () => (g.dataset.v = [...sel].sort().join(","));
    f.opts.forEach((o, i) => g.append(el("button", { type: "button", class: "btn opt" + (sel.has(i) ? " on" : ""), onclick: (e) => { if (sel.has(i)) sel.delete(i); else sel.add(i); e.currentTarget.classList.toggle("on", sel.has(i)); sync(); onImgs && onImgs(); } }, o)));
    sync();
    return el("div", { class: "field" }, lab, g);
  }
  if (f.k === "radio") {
    const g = el("div", { class: "opts wrap", "data-id": f.id });
    f.opts.forEach((o, i) => g.append(el("button", { type: "button", class: "btn opt" + (val === i ? " on" : ""), onclick: (e) => { g.querySelectorAll("button").forEach((b) => b.classList.remove("on")); e.currentTarget.classList.add("on"); g.dataset.v = i; onImgs && onImgs(); } }, o)));
    if (val != null) g.dataset.v = val;
    return el("div", { class: "field" }, lab, g);
  }
  if (f.k === "imgs") {
    const imgs = Array.isArray(val) ? [...val] : [];
    const g = el("div", { class: "imgs", "data-id": f.id });
    const draw = () => {
      g.replaceChildren();
      for (let i = 0; i < f.n; i++) {
        const src = safeImg(imgs[i]);
        const cap = f.labels ? f.labels[i] : (f.n > 1 ? `사진 ${i + 1}` : "사진");
        const inp = el("input", { type: "file", accept: "image/*", hidden: true });
        inp.onchange = async () => {
          const file = inp.files[0]; if (!file) return;
          try { imgs[i] = await resizeImage(file, f.px || 1000, f.q || 0.7); draw(); onImgs && onImgs(); } catch { toast("사진을 읽지 못했어요"); }
        };
        const slot = el("div", { class: "slot" + (src ? " has" : "") },
          src ? el("img", { src, alt: cap, onclick: () => lightbox(src) }) : el("span", { class: "muted" }, cap),
          el("div", { class: "slot-btns" }, el("button", { type: "button", class: "btn small", onclick: () => inp.click() }, src ? "바꾸기" : "📷 올리기"),
            src ? el("button", { type: "button", class: "btn small ghost", onclick: () => { imgs[i] = null; draw(); onImgs && onImgs(); } }, "빼기") : null), inp);
        g.append(slot);
      }
    };
    draw();
    g._get = () => imgs.slice(0, f.n).map((x) => safeImg(x) || null);
    return el("div", { class: "field" }, lab, g);
  }
  const inp = f.k === "area" ? el("textarea", { rows: 3, maxlength: 300, placeholder: f.ph || "", "data-id": f.id }) : el("input", { type: f.k === "url" ? "url" : "text", maxlength: f.k === "url" ? 500 : 80, placeholder: f.ph || "", "data-id": f.id, autocomplete: "off" });
  inp.value = val || "";
  return el("div", { class: "field" }, lab, inp);
}

// 검사 없이 지금 칸에 있는 그대로 (작성 중 보관용)
function rawCollect(formEl, fields) {
  const data = {};
  for (const f of fields) {
    const n = formEl.querySelector(`[data-id="${f.id}"]`); if (!n) continue;
    if (f.k === "radio" && f.many) data[f.id] = (n.dataset.v || "").split(",").filter((x) => x !== "").map(Number);
    else if (f.k === "radio") data[f.id] = n.dataset.v != null && n.dataset.v !== "" ? Number(n.dataset.v) : null;
    else if (f.k === "imgs") data[f.id] = n._get();
    else data[f.id] = n.value;
  }
  return data;
}
const isBlank = (d) => !Object.values(d).some((v) => (Array.isArray(v) ? v.some((x) => x != null && x !== "") : v != null && String(v).trim() !== ""));

// 월드 파일을 올린 뒤 "도움이 필요한 부분" 적기(선택). resp/w{주차}__mc-help
function helpBox(box, w, ctx) {
  const ta = el("textarea", { rows: 3, maxlength: 500, placeholder: "예: 레드스톤 램프가 안 켜져요 / 피스톤 벽을 땅속에 넣는 방법을 모르겠어요" });
  const st = el("span", { class: "muted" });
  getDoc(respRef(w, "mc-help", ctx.no)).then((s) => { if (s.exists()) { ta.value = (s.data().data || {}).help || ""; st.textContent = "저장돼 있어요"; } }).catch(() => {});
  const save = el("button", { class: "btn primary", onclick: async () => {
    const v = ta.value.trim(); if (!v) return toast("도움이 필요한 부분을 적어 주세요");
    save.disabled = true;
    try { await setDoc(respRef(w, "mc-help", ctx.no), { no: String(ctx.no), data: { help: v.slice(0, 500) }, at: serverTimestamp() }); st.textContent = "저장했어요"; toast("선생님께 전달했어요"); }
    catch (e) { toast(errMsg(e)); }
    save.disabled = false;
  } }, "보내기");
  box.append(el("div", { class: "linkcard" }, el("p", { class: "flabel" }, "🙋 도움이 필요한 부분이 있나요? (선택)"),
    el("p", { class: "muted" }, "월드를 만들다 막힌 곳, 다음 주에 선생님께 배우고 싶은 것을 적어요. 안 적어도 파일 제출은 돼요."), ta, el("div", { class: "row" }, save, st)));
}

function collect(formEl, fields, opts = {}) {
  const data = {};
  for (const f of fields) {
    const n = formEl.querySelector(`[data-id="${f.id}"]`);
    if (f.k === "radio" && f.many) data[f.id] = (n.dataset.v || "").split(",").filter((x) => x !== "").map(Number);
    else if (f.k === "radio") data[f.id] = n.dataset.v != null && n.dataset.v !== "" ? Number(n.dataset.v) : null;
    else if (f.k === "imgs") data[f.id] = n._get();
    else data[f.id] = n.value.trim();
    const v = data[f.id];
    const empty = v == null || v === "" || (Array.isArray(v) && (f.many ? !v.length : !v.some(Boolean)));
    if (f.req && empty) return { err: `'${f.label}' 칸을 채워 주세요.` };
    if (f.k === "url" && v) {
      const u = safeUrl(v);
      if (!u) return { err: "링크는 https:// 로 시작해야 해요." };
      const must = f.must ? [].concat(f.must) : null;
      if (must && !must.some((m) => u.includes(m))) return { err: "AI 모델 공유 링크를 붙여넣어 주세요. (다른 주소예요)" };
      data[f.id] = u;
    }
  }
  if (opts.anyOne && Object.values(data).every((v) => v == null || v === "" || (Array.isArray(v) && !v.some((x) => x != null && x !== "")))) return { err: "한 칸 이상 써 주세요." };
  return { data };
}

function form(box, a, ctx) {
  const ref = respRef(ctx.w, ctx.id, ctx.no);
  let cur = null;
  const formWrap = el("div"); const res = el("div", { class: "others" });
  box.append(formWrap, res);
  const drawForm = () => {
    formWrap.replaceChildren(closedNote(ctx) || "");
    if (!ctx.team() && a.pres) formWrap.append(el("p", { class: "muted" }, "모둠을 정하면 내 제출이 모둠 발표문에 저절로 들어가요."));
    const draft = getDraft(ctx, ctx.id);
    const base = draft || (a.multi ? {} : (cur || {}));
    let f;
    const keep = () => { const d = rawCollect(f, a.fields); if (isBlank(d)) clearDraft(ctx, ctx.id); else setDraft(ctx, ctx.id, d); };
    f = el("form", { class: "aform" }, a.fields.map((fd) => fieldInput(fd, base[fd.id], keep)));
    f.addEventListener("input", keep);
    if (draft) formWrap.append(draftNote());
    const msg = el("p", { class: "msg" });
    const btn = el("button", { class: "btn primary big", type: "submit", disabled: !ctx.open() }, a.multi ? "쪽지 붙이기" : cur ? "고쳐서 다시 내기" : "제출하기");
    f.append(btn, msg);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { data, err } = collect(f, a.fields, a);
      if (err) { msg.textContent = err; return; }
      btn.disabled = true; msg.textContent = "저장 중…";
      try {
        const payload = a.multi ? { items: [...((cur && cur.items) || []), data].slice(-4) } : data;
        const kept = getDraft(ctx, ctx.id); clearDraft(ctx, ctx.id); // 저장 직후 다시 그릴 때 작성 중 표시가 남지 않게 먼저 지워요
        try { await setDoc(ref, { no: ctx.no, data: payload, at: serverTimestamp() }); }
        catch (er2) { if (kept) setDraft(ctx, ctx.id, kept); throw er2; }
        msg.textContent = ""; toast(a.multi ? "쪽지를 붙였어요" : "제출했어요");
        if (a.multi) f.reset(), drawForm();
      } catch (er) { console.error(er); msg.textContent = errMsg(er); }
      btn.disabled = !ctx.open();
    };
    formWrap.append(f);
    if (a.multi && cur && cur.items && cur.items.length) {
      formWrap.append(el("p", { class: "flabel" }, `내가 붙인 쪽지 ${cur.items.length}장 (최대 4장)`));
      cur.items.forEach((it, i) => formWrap.append(el("div", { class: "mynote" }, el("span", {}, `${a.fields[0].opts[it.color] || ""} · ${it.place || ""} → ${it.who || ""} → ${it.how || ""}`),
        ctx.open() ? el("button", { class: "btn small ghost", onclick: async () => {
          const items = cur.items.filter((_, j) => j !== i);
          try { if (items.length) await setDoc(ref, { no: ctx.no, data: { items }, at: serverTimestamp() }); else await deleteDoc(ref); } catch (er) { toast(errMsg(er)); }
        } }, "떼기") : null)));
    }
  };
  drawForm();
  const off1 = onSnapshot(ref, (s) => { cur = s.exists() ? s.data().data : null; drawForm(); }, () => {});
  // 다른 친구들 제출물 (같은 화면에서 함께 보기)
  const off2 = onSnapshot(respCol(ctx.w, ctx.id), (qs) => {
    const docs = qs.docs.map((d) => ({ no: d.id, ...d.data() }));
    res.replaceChildren(el("p", { class: "flabel" }, "모두의 제출"));
    const h = el("div"); res.append(h);
    drawResults(h, ctx.w, ctx.id, docs, { roster: ctx.roster(), teamMap: ctx.teamMap(), nTeams: ctx.nTeams(), compact: true, myTeam: ctx.team() });
  }, () => {});
  return () => { off1(); off2(); };
}

// AI 가르치기: 3주차에 쓴 AI 요소를 보여 주고, 버튼을 누르면 학습 화면이 열려요.
// 가로 영상 → 세로 영상(키즐링용). 제목·자막은 모둠 발표문과 2주차 도안에서 먼저 채워요.
function vertical(box, a, ctx) {
  let title = "", lines = [];
  const t = ctx.team();
  const load = Promise.all([t ? getDoc(presRef(t)).catch(() => null) : null, getDoc(respRef(2, "design-sheet", ctx.no)).catch(() => null)]).then(([p, d]) => {
    const P = p && p.exists() ? p.data() : {}, D = d && d.exists() ? d.data().data || {} : {};
    title = P.title || D.name || "";
    lines = [P.intro, P.s1 || D.s1, P.s2 || D.s2, P.s3 || D.s3, P.use1, P.slogan].filter(Boolean);
  });
  const nm = `${ctx.no}번`, st = el("div", { class: "codebox" });
  box.append(el("ol", { class: "steps" }, el("li", {}, "태블릿 화면 녹화로 가로 영상을 찍어요"), el("li", {}, "아래 버튼을 눌러 그 영상을 골라요"), el("li", {}, "제목과 자막을 고치고 [세로 영상 만들기]"), el("li", {}, "다 되면 [웹앱에 제출하기], 내려받아 키즐링에도 올려요")),
    el("button", { class: "btn primary big", onclick: async () => { await load; openVertical({ title, lines, name: t ? `${t}모둠` : nm, upload: (f, cb) => uploadFile(4, "video", ctx.no, f, cb, 40) }); } }, "📱 세로 영상 만들기 열기"),
    el("p", { class: "muted" }, "영상 길이만큼 기다려요. 기다리는 동안 이 화면을 켜 두세요. 다 만들면 [웹앱에 제출하기]로 선생님께 내요."), st);
  return onSnapshot(respRef(4, "video", ctx.no), (s) => { const d = s.exists() ? s.data().data : null; st.replaceChildren(d ? el("span", {}, "✅ 제출한 영상: ", el("b", {}, d.name), ` (${(d.size / 1048576).toFixed(1)}MB)`) : el("span", { class: "muted" }, "아직 웹앱에 낸 영상이 없어요")); }, () => {});
}

function aitrain(box, a, ctx) {
  const ref = respRef(ctx.w, ctx.id, ctx.no);
  const idea = el("div"), mine = el("div"), res = el("div", { class: "others" }), sendF = el("form", { class: "aform ai-send", novalidate: true });
  let first = [];
  const btn = el("button", { class: "btn primary big", type: "button", onclick: () => openTrainer({ key: `${ctx.no}|${ctx.w}`, first, err: errMsg,
    save: async (d) => { const url = modelUrl(ctx.w, ctx.no); await setDoc(ref, { no: ctx.no, data: { ...d, url }, at: serverTimestamp() }, { merge: true }); return url; } }) }, "🤖 AI 가르치기 시작");
  box.append(closedNote(ctx) || "", idea, el("ol", { class: "steps" }, el("li", {}, "클래스 이름을 써요"), el("li", {}, "출력한 그림을 비추고 버튼을 꾹 눌러 20장 넘게 찍어요"), el("li", {}, "[학습하기]를 누르고 카메라로 시험해요"), el("li", {}, "[저장하고 링크 만들기]를 눌러요"), el("li", {}, "링크를 복사해 아래 칸에 붙여넣고 제출해요")), btn, mine, sendF, res);
  // 링크 제출 칸: 붙여넣은 주소를 sent에 저장해요 (저장한 모델은 그대로)
  let myUrl = "", sent = "";
  const dk = ctx.id + "-send", dr = getDraft(ctx, dk);
  const inp = el("input", { type: "url", maxlength: "500", autocomplete: "off", placeholder: "여기에 링크를 붙여넣어요", "aria-label": "AI 모델 링크" });
  if (dr) inp.value = dr.v || "";
  let touched = !!dr;
  inp.oninput = () => { touched = true; if (inp.value.trim()) setDraft(ctx, dk, { v: inp.value }); else clearDraft(ctx, dk); };
  const fill = el("button", { class: "btn small", type: "button", hidden: true, onclick: () => { inp.value = myUrl; inp.oninput(); } }, "내 모델 링크 넣기");
  const sendB = el("button", { class: "btn primary", type: "submit", disabled: !ctx.open() }, "링크 제출하기"), msg = el("p", { class: "msg" }), state = el("p", { class: "muted" });
  sendF.append(el("p", { class: "flabel" }, "🔗 내 AI 모델 링크 제출"), inp, el("div", { class: "row" }, sendB, fill), state, msg);
  sendF.onsubmit = async (e) => {
    e.preventDefault(); msg.textContent = "";
    const u = safeUrl(inp.value);
    if (!inp.value.trim()) { msg.textContent = "링크를 붙여넣어 주세요."; return; }
    if (!u || !MODEL_LINKS.some((m) => u.includes(m))) { msg.textContent = "AI 모델 링크가 아니에요. [링크 복사]를 누르고 다시 붙여넣어 주세요."; return; }
    sendB.disabled = true;
    try { await setDoc(ref, { no: ctx.no, data: { sent: u }, at: serverTimestamp() }, { merge: true }); clearDraft(ctx, dk); touched = false; toast("링크를 제출했어요"); }
    catch (er) { console.error(er); msg.textContent = errMsg(er); }
    sendB.disabled = !ctx.open();
  };
  getDoc(respRef(3, "ai-idea", ctx.no)).then((s) => {
    const d = s.exists() ? s.data().data || {} : {}; if (!d.what) return;
    first = String(d.what).split(/[\/,·]| 와 | 과 /).map((x) => x.trim().slice(0, 20)).filter(Boolean).slice(0, 4);
    if (first.length < 2) first = [];
    idea.append(el("div", { class: "hintcard" }, el("h3", {}, "지난주에 내가 쓴 AI 요소"), el("p", {}, `구별할 것: ${d.what}`), d.use ? el("p", {}, `알아보면: ${d.use}`) : null));
  }).catch(() => {});
  const off1 = onSnapshot(ref, (s) => {
    const d = s.exists() ? s.data().data || {} : {}, u = safeUrl(d.url);
    myUrl = u || ""; sent = safeUrl(d.sent) || ""; fill.hidden = !myUrl;
    if (!touched) inp.value = sent;
    state.textContent = sent ? "✅ 제출했어요. 바꾸려면 새 링크를 붙여넣고 다시 제출해요." : "";
    btn.textContent = u ? "🤖 다시 가르치기" : "🤖 AI 가르치기 시작";
    mine.replaceChildren(u ? el("div", { class: "linkcard" }, el("p", { class: "flabel" }, `✅ 저장한 모델: ${d.what || ""}`), el("code", {}, u),
      el("div", { class: "row" }, el("button", { class: "btn", onclick: () => copyText(u, "모델 링크를 복사했어요") }, "링크 복사"), el("a", { class: "btn ghost", href: u, target: "_blank", rel: "noopener" }, "열어 보기 ↗"))) : "");
  }, () => {});
  const off2 = onSnapshot(respCol(ctx.w, ctx.id), (qs) => {
    const h = el("div"); res.replaceChildren(el("p", { class: "flabel" }, "친구들의 AI"), h);
    drawResults(h, ctx.w, ctx.id, qs.docs.map((d) => ({ no: d.id, ...d.data() })), { roster: ctx.roster(), teamMap: ctx.teamMap(), nTeams: ctx.nTeams(), compact: true, myTeam: ctx.team() });
  }, () => {});
  return () => { off1(); off2(); };
}

function account(box, a, ctx) {
  const acc = ctx.acc() || {};
  const id = a.which === "kz" ? acc.kz_id : acc.mc_id, pw = a.which === "kz" ? acc.kz_pw : acc.mc_pw;
  const name = a.which === "kz" ? "키즐링" : "마인크래프트";
  if (!id) { box.append(el("p", { class: "muted" }, `${name} 계정은 선생님이 따로 알려 줘요.`)); return; }
  box.append(el("div", { class: "acc" }, el("p", { class: "flabel" }, `내 ${name} 계정`),
    el("div", { class: "codebox" }, el("span", { class: "muted" }, "아이디"), el("b", { class: "code small" }, id), el("button", { class: "btn", onclick: () => copyText(id, "아이디를 복사했어요") }, "복사")),
    el("div", { class: "codebox" }, el("span", { class: "muted" }, "비밀번호"), el("b", { class: "code small" }, pw || ""), el("button", { class: "btn", onclick: () => copyText(pw || "", "비밀번호를 복사했어요") }, "복사")),
    el("p", { class: "muted" }, "다 쓰면 꼭 로그아웃해요.")));
}

function mylinks(box, a, ctx) {
  const t = ctx.team();
  if (t) {
    const u = presUrl(t);
    box.append(el("div", { class: "linkcard" }, el("p", { class: "flabel" }, `📑 ${t}모둠 발표문 링크 (보기 전용)`), el("code", {}, u),
      el("div", { class: "row" }, el("button", { class: "btn primary", onclick: () => copyText(u, "발표문 링크를 복사했어요") }, "발표문 링크 복사"), el("a", { class: "btn ghost", href: u, target: "_blank" }, "열어 보기 ↗"))));
  } else box.append(el("p", { class: "warn" }, "모둠을 먼저 골라야 발표문 링크가 생겨요."));
  const tm = el("div"); box.append(tm);
  Promise.all([getDoc(respRef(4, "ai-train", ctx.no)), getDoc(respRef(3, "tm-link-3", ctx.no)), getDoc(respRef(1, "tm-share", ctx.no))]).then((ss) => {
    const urls = ss.map((s) => (s.exists() ? safeUrl((s.data().data || {}).sent || (s.data().data || {}).url) : null));
    const k = urls.findIndex(Boolean), u = urls[k];
    tm.append(u ? el("div", { class: "linkcard" }, el("p", { class: "flabel" }, ["🤖 내 발명품 AI 모델 링크", "🤖 3주차 AI 모델 링크", "🤖 내 Teachable Machine 모델 링크 (1주차)"][k]), el("code", {}, u),
      el("div", { class: "row" }, el("button", { class: "btn", onclick: () => copyText(u, "모델 링크를 복사했어요") }, "모델 링크 복사"), el("a", { class: "btn ghost", href: u, target: "_blank", rel: "noopener" }, "열어 보기 ↗")))
      : el("p", { class: "muted" }, "아직 저장한 AI 모델 링크가 없어요."));
  }).catch(() => {});
  box.append(el("p", { class: "muted" }, "NPC 편집 → 고급 설정 → URL 추가 → 주소 칸에 붙여넣기 → 버튼 이름 쓰기"));
}

// 모둠 발표문 다듬기: 모둠원 누구나 고칠 수 있고, 같은 모둠 친구 화면에 바로 반영돼요.
const PRES_FIELDS = [
  { id: "title", label: "발명품 이름", ph: "예: 반짝 바닥 신호등", max: 40 },
  { id: "intro", label: "한 줄 소개 (누구의 어떤 불편을 해결하나요?)", ph: "예: 휴대폰 보며 걷는 어린이를 지켜 주는 신호등", max: 80, area: true },
  { id: "reason", label: "발명한 이유 한 문장 (비우면 1주차 쪽지로 채워요)", ph: "○○에서 △△ 때문에 □□가 불편해요", max: 120, area: true },
  { id: "s1", label: "작동 원리 ① ~하면 (비우면 2주차 도안에서)", max: 60 },
  { id: "s2", label: "작동 원리 ② ~하고", max: 60 },
  { id: "s3", label: "작동 원리 ③ ~된다", max: 60 },
  { id: "use1", label: "사용법 1", ph: "예: 횡단보도 앞 노란 발판에 서요", max: 60 },
  { id: "use2", label: "사용법 2", max: 60 },
  { id: "use3", label: "사용법 3", max: 60 },
  { id: "slogan", label: "마지막 한마디 (포스터 문구)", ph: "예: 고개를 숙여도 안전한 우리 마을!", max: 60 }
];
export { PRES_FIELDS };

function pres(box, a, ctx) {
  const t = ctx.team();
  if (!t) { box.append(el("p", { class: "warn" }, "모둠을 먼저 골라요.")); return; }
  const u = presUrl(t);
  box.append(el("p", { class: "lead" }, `${t}모둠 발표문이에요. 모둠원 누구나 고칠 수 있어요. 1~3주차에 낸 내용은 이미 들어가 있어요.`),
    el("div", { class: "row" }, el("a", { class: "btn ghost", href: u, target: "_blank" }, "📑 발표문 미리 보기 ↗"), el("button", { class: "btn", onclick: () => copyText(u, "발표문 링크를 복사했어요") }, "발표문 링크 복사")));
  const f = el("form", { class: "aform" }); box.append(f);
  let cur = {}, dirty = !!getDraft(ctx, "pres");
  const keep = () => {
    dirty = true;
    const d = {}; for (const p of PRES_FIELDS) { const n = f.querySelector(`[data-id="${p.id}"]`); if (n) d[p.id] = n.value; }
    const im = f.querySelector('[data-id="useImg"]'); if (im) d.useImg = im._get()[0] || "";
    setDraft(ctx, "pres", d);
  };
  const draw = () => {
    f.replaceChildren(closedNote(ctx) || "");
    const draft = getDraft(ctx, "pres"); const src = draft || cur;
    if (draft) f.append(draftNote());
    for (const p of PRES_FIELDS) {
      const inp = p.area ? el("textarea", { rows: 2, maxlength: p.max, placeholder: p.ph || "", "data-id": p.id }) : el("input", { maxlength: p.max, placeholder: p.ph || "", "data-id": p.id, autocomplete: "off" });
      inp.value = src[p.id] || ""; inp.oninput = keep;
      f.append(el("div", { class: "field" }, el("label", { class: "flabel" }, p.label), inp));
    }
    const imgF = fieldInput({ k: "imgs", id: "useImg", label: "사용 장면 사진 (비우면 앞에서 올린 장면 캡처가 들어가요)", n: 1 }, src.useImg ? [src.useImg] : [], keep);
    f.append(imgF);
    const msg = el("p", { class: "msg" });
    f.append(el("button", { class: "btn primary big", type: "submit", disabled: !ctx.open() }, "발표문 저장"), msg);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const data = {};
      for (const p of PRES_FIELDS) data[p.id] = f.querySelector(`[data-id="${p.id}"]`).value.trim().slice(0, p.max);
      data.useImg = f.querySelector('[data-id="useImg"]')._get()[0] || "";
      msg.textContent = "저장 중…";
      const kept = getDraft(ctx, "pres"); clearDraft(ctx, "pres"); dirty = false;
      try { await setDoc(presRef(t), { ...data, by: ctx.no, at: serverTimestamp() }); msg.textContent = ""; toast("발표문을 저장했어요"); draw(); }
      catch (er) { console.error(er); if (kept) setDraft(ctx, "pres", kept); dirty = true; msg.textContent = errMsg(er); }
    };
  };
  draw();
  return onSnapshot(presRef(t), (s) => {
    cur = s.exists() ? s.data() : {};
    if (!dirty) draw(); else toast("모둠 친구가 발표문을 고쳤어요. 저장하면 내 내용으로 바뀌어요.");
  }, () => {});
}

function review(box, a, ctx) {
  const [w, act] = a.from;
  // 지난주에 모둠을 못 골랐으면 여기서 골라요. 고르면 지난주 쪽지도 그 모둠 칸으로 옮겨 가요.
  const cur = ctx.team(), n = ctx.nTeams();
  if (n) {
    box.append(el("p", { class: "flabel" }, cur ? `내 모둠: ${cur}모둠 (바꾸려면 다시 눌러요)` : "먼저 내 모둠을 골라요. 내 지난주 쪽지가 그 모둠 칸으로 옮겨 가요"));
    const g = el("div", { class: "teamgrid" });
    for (let t = 1; t <= n; t++) g.append(el("button", { class: "btn team" + (cur === t ? " on" : ""), onclick: async () => {
      try { await setDoc(teamRef(ctx.no), { t, at: serverTimestamp() }); toast(`${t}모둠으로 정했어요`); } catch (e) { toast(errMsg(e)); }
    } }, `${t}모둠`));
    box.append(g);
  }
  const h = el("div"); box.append(el("p", { class: "lead" }, "지난주에 붙인 쪽지예요. 우리 모둠 칸에 테두리가 있어요. 한 문장으로 말해 봐요: \"○○에서 △△ 때문에 □□가 불편해요\""), h);
  return onSnapshot(respCol(w, act), (qs) => {
    const docs = qs.docs.map((d) => ({ no: d.id, ...d.data() }));
    drawResults(h, w, act, docs, { roster: ctx.roster(), teamMap: ctx.teamMap(), nTeams: ctx.nTeams(), compact: true, myTeam: ctx.team() || null });
  }, () => {});
}
