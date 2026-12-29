// 주차별 슬라이드와 슬라이드마다 붙는 웹앱 활동을 정의합니다.
// 학생 화면, 보드, 강사 화면, 발표문 화면이 모두 이 파일을 함께 씁니다.
import { SURVEY_URL } from "./config.js";

const OX = ["O", "X"];
const TECH = ["더하기", "빼기", "크기 바꾸기", "모양 바꾸기", "용도 바꾸기", "반대로 하기", "재료 바꾸기"];
export const ROLES = ["① 월드 지기", "② 마을 건축가", "③ 발명 기술자", "④ 특허 탐정", "⑤ 기록·영상 감독"];

// 활동 종류
// form: 글·선택·링크·사진 칸을 자유롭게 묶은 제출 칸 (fields)
// quiz: 객관식·OX (items, 정답은 강사가 공개)
// aitrain: 웹앱 안에서 AI 모델 학습 (ai-train.js). 결과는 form처럼 fields로 보여요
// survey: 학생코드 복사 + 설문 링크
// team: 내 모둠 고르기 / account: 계정 보기 / mylinks: 내 링크 모아 복사
// pres: 모둠 발표문 다듬기 / review: 지난주 제출물 다시 보기 / info: 안내만
// 모델 링크로 받을 주소: 티처블 머신 또는 우리 웹앱에서 학습한 모델(m.html)
export const MODEL_LINKS = ["teachablemachine.withgoogle.com/models/", "/m.html?w="];

export const ACTS = {
  1: {
    "survey-pre": { type: "survey", title: "사전 설문", kind: "사전" },
    "preview": { type: "info", title: "예시 영상", text: "무엇을 지었는지, 어떤 말로 소개하는지 보면서 찾아요.", links: [["예시 영상 열기 (YouTube)", "https://youtu.be/g5T8LblWCRg"]] },
    "app-open": { type: "info", title: "웹앱에 들어왔어요", text: "오른쪽 위에 내 이름이 보이면 성공! 수업 내내 이 화면에서 활동을 제출해요. 다른 친구가 같은 기기를 쓰기 전에는 [나가기]를 눌러요." },
    "pres-flow": { type: "info", title: "발표문이 쌓여요", text: "매주 제출한 글과 사진이 모둠 발표문으로 모여요. 위쪽 [우리 모둠 발표문] 버튼으로 언제든 볼 수 있어요.", pres: true },
    "quiz": { type: "quiz", title: "발견일까, 발명일까?", items: [
      { q: "토성의 고리를 찾았다", opts: ["발견", "발명"], answer: 0 },
      { q: "지우개 달린 연필", opts: ["발견", "발명"], answer: 1 },
      { q: "새로운 공룡 화석", opts: ["발견", "발명"], answer: 0 },
      { q: "바닥 신호등", opts: ["발견", "발명"], answer: 1 }] },
    "streetview": { type: "info", title: "거리뷰로 마을 걷기", text: "수상한 곳을 찾으면 화면을 캡처해 두었다가 '불편함 찾기' 화면에서 올려요. 사람 얼굴과 자동차 번호판이 나온 사진은 올리지 않아요.", links: [["네이버지도 열기", "https://map.naver.com"]] },
    "mapping": { type: "form", title: "불편함 찾기", multi: true, pres: "이유", fields: [
      { k: "radio", id: "color", label: "어떤 쪽지인가요?", opts: ["빨강 · 위험", "노랑 · 불편", "파랑 · 좋은 점"], req: true },
      { k: "text", id: "place", label: "어디에서? (무엇이)", ph: "예: 정문 앞 횡단보도", req: true },
      { k: "text", id: "who", label: "누구에게?", ph: "예: 저학년 어린이" },
      { k: "area", id: "how", label: "어떻게 불편한가요?", ph: "예: 정차한 차 뒤에서 안 보여요", req: true },
      { k: "imgs", id: "img", label: "캡처 사진 (선택)", n: 1 }] },
    "quickdraw": { type: "info", title: "Quick, Draw!", text: "모둠원이 돌아가며 20초씩 그려요. 끝나고 틀린 그림을 눌러 AI가 공부한 데이터를 구경해요.", links: [["Quick, Draw! 열기", "https://quickdraw.withgoogle.com"]] },
    "autodraw": { type: "form", title: "AutoDraw 작품", pres: "아이콘", links: [["AutoDraw 열기", "https://www.autodraw.com"]], fields: [
      { k: "imgs", id: "img", label: "내 작품 캡처 (발명품 아이콘이면 더 좋아요)", n: 1, req: true },
      { k: "text", id: "what", label: "무엇을 그렸나요?", ph: "예: 바닥 신호등 아이콘" }] },
    "tm-try": { type: "info", title: "Teachable Machine", text: "이미지 프로젝트 → 표준 이미지 모델. 친구 얼굴 대신 물건을 비춰요.", links: [["Teachable Machine 열기", "https://teachablemachine.withgoogle.com/train/image"]] },
    "tm-share": { type: "form", title: "내 AI 모델 링크", pres: "AI", links: [["Teachable Machine 열기", "https://teachablemachine.withgoogle.com/train/image"]], fields: [
      { k: "url", id: "url", label: "공유 가능한 링크 붙여넣기", ph: "https://teachablemachine.withgoogle.com/models/...", must: "teachablemachine.withgoogle.com/models/", req: true },
      { k: "text", id: "what", label: "무엇과 무엇을 구별하나요?", ph: "예: 우산 펼침 / 접힘", req: true }] },
    "team-make": { type: "team", title: "내 모둠 고르기" },
    "w1-mc-login-1": { type: "account", title: "마인크래프트 계정", which: "mc" },
    "mc-upload": { type: "file", title: "내 월드 파일 올리기", from: [1, "mc-file"] },
    "wrap-2": { type: "quiz", title: "1주차 마무리 퀴즈", items: [
      { q: "Q2. Quick, Draw!와 AutoDraw의 다른 점은?", opts: ["둘 다 똑같은 게임", "Quick, Draw!는 맞히기 게임, AutoDraw는 그림 도와주기", "AutoDraw는 사진을 찍는 앱"], answer: 1 },
      { q: "Q3. AI가 배우는 3단계 순서는?", opts: ["학습 → 데이터 → 예측", "데이터 → 학습 → 예측", "예측 → 학습 → 데이터"], answer: 1 },
      { q: "Q4. AI는 처음 보는 장면도 언제나 정확히 맞힌다", opts: OX, answer: 1 }] }
  },
  2: {
    "ice-3": { type: "quiz", title: "진짜일까? 특허 O/X", revealLinks: [["그네 타는 법 특허 영상 (YouTube)", "https://youtube.com/shorts/fEsHOYVpMs4"]], items: [
      { q: "Q1. KIPRIS에서는 누구나 무료로 특허를 찾아볼 수 있다", opts: OX, answer: 0 },
      { q: "Q2. 특허를 받으면 그 발명은 영원히 내 것이다", opts: OX, answer: 1 },
      { q: "Q3. 초등학생도 특허를 낼 수 있다", opts: OX, answer: 0 },
      { q: "Q4. 5살 아이가 '그네 옆으로 타기'로 특허를 받은 적이 있다", opts: OX, answer: 0 }] },
    "recap-1": { type: "review", hints: true, title: "1주차에 우리 모둠이 찾은 불편", from: [1, "mapping"] },
    "kipris-demo": { type: "form", title: "특허 탐정 수첩", pres: "특허", links: [["KIPRIS 열기", "https://www.kipris.or.kr"]], fields: [
      { k: "text", id: "kw", label: "검색어", ph: "예: 바닥 * 신호등", req: true },
      { k: "text", id: "name", label: "비슷한 특허 이름", ph: "예: 횡단보도 바닥 신호등 및 그 동작 방법", req: true },
      { k: "area", id: "diff", label: "우리 발명과 다른 점", ph: "예: 우리는 비 오는 날 미끄럼 주의도 알려 줘요", req: true }] },
    "roles": { type: "form", title: "내 역할", pres: "역할", fields: [
      { k: "radio", many: true, id: "role", label: "내가 맡은 역할 (혼자 하면 여러 개 골라요)", opts: ROLES, req: true }] },
    "world-plan": { type: "form", title: "월드 배치도 사진", pres: "월드", fields: [
      { k: "imgs", id: "img", label: "모둠 배치도 사진 (모둠에서 한 명만 올려도 돼요)", n: 1, req: true }] },
    "design-sheet": { type: "form", hints: true, title: "발명품 도안과 작동 원리", pres: "발명", fields: [
      { k: "text", id: "name", label: "발명품 이름 (임시)", ph: "예: 반짝 바닥 신호등", req: true },
      { k: "text", id: "s1", label: "작동 원리 ① ~하면", ph: "사람이 횡단보도 앞에 서면", req: true },
      { k: "text", id: "s2", label: "② ~하고", ph: "감지기가 알아채고", req: true },
      { k: "text", id: "s3", label: "③ ~된다", ph: "바닥 불빛이 초록으로 켜진다", req: true },
      { k: "imgs", id: "img", label: "도안 사진 (겉모습 · 속 보기)", n: 2 }] },
    "mc-login-1": { type: "account", title: "마인크래프트 계정", which: "mc" },
    "mc-upload-2": { type: "file", title: "2주차 월드 파일 올리기", from: [2, "mc-file"] },
    "wrap-4": { type: "quiz", title: "2주차 마무리 퀴즈", items: [
      { q: "Q2. KIPRIS에서 '바닥 * 신호등'의 * 는?", opts: ["두 낱말이 모두 들어간 특허만 (그리고)", "둘 중 하나만 있어도 (또는)", "그 낱말은 빼고"], answer: 0 },
      { q: "Q4. 함께 쓰는 기기에서 로그인할 때 고르는 버튼은?", opts: ["Yes", "No, this app only"], answer: 1 }] }
  },
  3: {
    "techniques": { type: "form", title: "발명 기법으로 다듬기", pres: "개선", fields: [
      { k: "text", id: "weak", label: "우리 발명의 아쉬운 점", ph: "예: 전선이 많이 필요해요", req: true },
      { k: "radio", id: "tech", label: "어떤 기법을 썼나요?", opts: TECH, req: true },
      { k: "area", id: "idea", label: "이렇게 바꿨어요", ph: "예: 태양광으로 전선 없이 켜요", req: true }] },
    "model-3d": { type: "form", title: "3D 모형 3장면", pres: "모형", fields: [
      { k: "imgs", id: "img", label: "마인크래프트 캡처 (전체 모습 · 속 보기 · 사용 장면)", n: 3, labels: ["전체 모습", "속 보기", "사용 장면"], req: true }] },
    "tm-how": { type: "info", title: "Teachable Machine 원리", text: "클래스 정하기 → 클래스마다 사진 30장 넘게 → 모델 학습시키기 → 미리보기로 시험. 오늘은 내 물건 2가지를 구별하는 연습 모델을 만들어요.", links: [["Teachable Machine 열기", "https://teachablemachine.withgoogle.com/train/image"]] },
    "tm-link-3": { type: "form", title: "3주차 AI 모델 링크", pres: "AI", links: [["Teachable Machine 열기", "https://teachablemachine.withgoogle.com/train/image"]], fields: [
      { k: "url", id: "url", label: "공유 가능한 링크 붙여넣기 (태블릿에서 안 열리면 비워도 돼요)", ph: "https://teachablemachine.withgoogle.com/models/...", must: MODEL_LINKS },
      { k: "text", id: "what", label: "무엇과 무엇을 구별하나요?", ph: "예: 연필 / 지우개", req: true }] },
    "ai-idea": { type: "form", title: "내 월드에 들어갈 AI 요소", anyOne: true, fields: [
      { k: "text", id: "where", label: "내 발명품의 어느 부품이 알아보나요?", ph: "예: 쓰레기통 뚜껑 위 카메라" },
      { k: "text", id: "what", label: "무엇과 무엇을 구별하나요? (클래스 2~3개)", ph: "예: 종이 / 플라스틱 / 캔" },
      { k: "area", id: "pics", label: "클래스마다 어떤 사진·그림이 필요할까요? (다음 주에 선생님이 출력해 와요)", ph: "예: 종이 = 신문지·종이컵 사진, 플라스틱 = 페트병 사진, 캔 = 음료 캔 사진" },
      { k: "area", id: "use", label: "AI가 알아보면 내 발명품은 무엇을 하나요?", ph: "예: 캔이면 캔 칸 뚜껑이 열려요" }] },
    "kahoot-3": { type: "info", title: "카훗 복습", text: "kahoot.it에 들어가 화면에 뜬 게임 PIN을 넣어요.", links: [["kahoot.it 열기", "https://kahoot.it"]] },
    "npc-steps": { type: "mylinks", title: "NPC에 달 링크" },
    "mc-upload-3": { type: "file", title: "3주차 월드 파일 올리기", from: [3, "mc-file"], help: true },
    "ai-train-test": { type: "aitrain", title: "모델학습 테스트", fields: [
      { k: "text", id: "what", label: "무엇과 무엇을 구별하나요?" },
      { k: "url", id: "url", label: "저장한 모델", btn: "저장한 모델 열기 ↗" },
      { k: "url", id: "sent", label: "제출한 링크", btn: "🔗 제출한 링크 열기 ↗" }] },
    "record": { type: "form", title: "기록 사진", pres: "모형", fields: [
      { k: "imgs", id: "img", label: "카메라·포트폴리오 사진 (선택)", n: 2, req: true }] },
    "wrap-6": { type: "quiz", title: "3주차 마무리 퀴즈", items: [
      { q: "Q2. NPC에 달아서 웹앱 발표문을 열 수 있는 것은?", opts: ["URL 링크 버튼", "명령 블록", "표지판"], answer: 0 },
      { q: "Q3. 인터넷 사진을 마인크래프트 안에 바로 붙일 수 있다", opts: OX, answer: 1 }] }
  },
  4: {
    "ai-train": { type: "aitrain", title: "내 발명품 AI 가르치기", pres: "AI", fields: [
      { k: "text", id: "what", label: "무엇과 무엇을 구별하나요?" },
      { k: "url", id: "url", label: "저장한 모델", btn: "저장한 모델 열기 ↗" },
      { k: "url", id: "sent", label: "제출한 링크", btn: "🔗 제출한 링크 열기 ↗" }] },
    "world-done": { type: "info", title: "월드 완성", text: "월드 지기·마을 건축가는 월드를, 특허 탐정·기록 감독은 웹앱 발표문을 동시에 다듬어요.", pres: true },
    "npc7-steps": { type: "mylinks", title: "NPC에 달 링크" },
    "scene-cap": { type: "form", world: true, title: "주요 장면 캡처", pres: "사용 장면", fields: [
      { k: "imgs", id: "img", label: "장면 캡처 5장까지 (1장만 올려도 돼요)", n: 5, px: 800, q: 0.6, labels: ["발명품 전체", "작동 모습", "NPC 대사", "장면 4", "장면 5"], req: true },
      { k: "text", id: "say", label: "어떤 장면인가요? (한 줄, 비워도 돼요)", ph: "예: NPC가 분리수거 방법을 알려 줘요" }] },
    "mc-upload-4": { type: "file", title: "완성한 월드 파일 올리기", from: [4, "mc-file"], help: true },
    "vertical": { type: "vertical", title: "세로 영상 만들기", from: [4, "video"] },
    "pres-make": { type: "pres", title: "발표문 다듬기" },
    "pres-link": { type: "mylinks", title: "발표문 링크 복사" },
    "link-3": { type: "mylinks", title: "발표문 링크 복사" },
    "survey-post": { type: "survey", title: "사후 설문", kind: "사후" },
    "kizzling": { type: "account", which: "kz", title: "키즐링에 올리기" },
    "speech": { type: "info", title: "발표 연습", text: "우리 모둠 발표문을 넘기며 한 부분씩 나눠 말해 봐요.", pres: true },
    "speech-4": { type: "info", myVideo: true, title: "발표 차례", text: "① 웹앱에 낸 세로 영상 틀기 → ② 발표문 넘기며 설명 → ③ AI 모델로 출력 그림 맞히기 → ④ 한마디·질문·칭찬", pres: true },
    "present": { type: "info", title: "발명 발표회", text: "친구 모둠 발표를 듣고 칭찬 한마디를 준비해요.", pres: true },
    "host-code": { type: "form", title: "친구 월드 참가 코드", fields: [
      { k: "text", id: "name", label: "월드 이름 (모둠·발명품)", ph: "예: 2모둠 분리수거 쓰레기통 월드", req: true },
      { k: "imgs", id: "img", label: "참가 코드 화면 캡처", n: 1, px: 1600, q: 0.85, labels: ["참가 코드"], req: true }] },
    "closing": { type: "form", title: "나의 미래 발명 한 줄 선언", fields: [
      { k: "text", id: "who", label: "나는 (누구) 사람들을 위해", ph: "예: 비 오는 날 걷는", req: true },
      { k: "text", id: "what", label: "(무엇)을 발명할 거예요!", ph: "예: 미끄럼 알림 신발", req: true }] }
  }
};

export const NO_RESP = ["info", "team", "account", "mylinks", "pres", "review", "file", "vertical"]; // file은 from(고정 칸)에서 읽어요
export const actOf = (w, id) => (ACTS[w] || {})[id] || null;
export const responds = (w, id) => { const a = actOf(w, id); return !!a && !NO_RESP.includes(a.type); };
export { SURVEY_URL };

let _deck = null;
export async function loadDeck() {
  if (_deck) return _deck;
  const meta = await (await fetch("slides/deck.json", { cache: "no-cache" })).json();
  const css = await (await fetch("slides/deck.css", { cache: "no-cache" })).text();
  const weeks = {};
  for (const [w, ids] of Object.entries(meta.weeks)) {
    const html = await Promise.all(ids.map((id) => fetch(`slides/${id}.html`, { cache: "no-cache" }).then((r) => r.text())));
    weeks[w] = ids.map((id, i) => {
      const raw = html[i];
      const notes = (raw.match(/<aside>([\s\S]*?)<\/aside>/) || [])[1] || "";
      const body = raw.replace(/<aside>[\s\S]*?<\/aside>/g, "");
      const tmp = document.createElement("div"); tmp.innerHTML = body;
      const h = tmp.querySelector("h2") || tmp.querySelector("h1");
      const idx = [...tmp.querySelectorAll(".fragment")].map((f) => Number(f.getAttribute("data-fragment-index") || 0));
      return { id, i, body, notes: notes.trim(), steps: idx.length ? Math.max(...idx) : 0,
        title: (h ? h.textContent : id.endsWith("-cover") ? `${w}주차 표지` : id).trim().replace(/\s+/g, " ") };
    });
  }
  _deck = { meta, css, weeks };
  return _deck;
}

// 결과를 읽을 칸: 다시보기·파일은 고정 칸(from), 나머지는 그 슬라이드 칸
export const srcOf = (w, id) => { const a = actOf(w, id); return a && a.from ? a.from : responds(w, id) ? [w, id] : null; };

// 슬라이드 번호 대신 id(cid·fromId)로 맞춰요: 기기마다 받은 슬라이드 목록이 달라도 같은 장을 보여요.
// 이 기기 목록에 없는 id면 목록이 옛것이라 새로고침해요.
export function syncSess(sess, list) {
  const s = { ...sess };
  if (!list.length) return s;
  const find = (id) => list.findIndex((x) => x.id === id);
  if (s.cid) { const i = find(s.cid); if (i >= 0) s.current = i; else if (reloadOnce()) return null; } // 방금 새로고침했으면 번호로 맞춰요
  if (s.fromId) { const i = find(s.fromId); if (i >= 0) s.from = i; }
  return s;
}
function reloadOnce() {
  const k = "ci-reload", t = Number(sessionStorage.getItem(k) || 0);
  if (Date.now() - t > 30000) { sessionStorage.setItem(k, String(Date.now())); location.reload(); return true; }
  return false;
}
