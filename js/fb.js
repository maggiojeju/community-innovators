import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, collection, serverTimestamp, writeBatch, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

// 로컬 테스트: http://localhost:.../?emu 로 열면 Firebase 에뮬레이터에 연결합니다.
const EMU = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("emu");
const cfg = EMU ? { apiKey: "demo-key", authDomain: "localhost", projectId: "demo-ci", appId: "demo" } : firebaseConfig;
export const app = initializeApp(cfg);
export const auth = getAuth(app);
export const db = getFirestore(app);
if (EMU) { connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); connectFirestoreEmulator(db, "127.0.0.1", 8080); }
export { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, collection, serverTimestamp, writeBatch, deleteField, onAuthStateChanged, signOut };

export const stateRef = () => doc(db, "app", "state");
export const sessRef = (w) => doc(db, "sessions", `w${w}`);
export const rosterRef = () => doc(db, "roster", "main");
export const teamCol = () => collection(db, "team");
export const teamRef = (no) => doc(db, "team", String(no));
export const accRef = (no) => doc(db, "acc", String(no));
export const studentRef = (key) => doc(db, "students", key);
export const memberRef = (uid) => doc(db, "members", uid);
export const presRef = (t) => doc(db, "pres", String(t));
export const presCol = () => collection(db, "pres");
// 활동 응답: resp/w1__mapping/u/3
export const respCol = (w, act) => collection(db, "resp", `w${w}__${act}`, "u");
export const respRef = (w, act, no) => doc(db, "resp", `w${w}__${act}`, "u", String(no));

export function anon() {
  return new Promise((res, rej) => {
    // 이미 로그인한 사람(강사 구글 계정 포함)은 그대로 써요. 익명으로 새로 들어가면 같은 브라우저의 강사 화면이 로그아웃돼요.
    let first = true;
    const off = onAuthStateChanged(auth, (u) => {
      if (u) { off(); res(u); return; }
      if (first) { first = false; signInAnonymously(auth).catch(rej); }
    });
  });
}

export async function googleLogin() {
  if (EMU) {
    const email = prompt("에뮬레이터 강사 이메일", "teacher@example.com") || "teacher@example.com";
    return (await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))).user;
  }
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  return (await signInWithPopup(auth, p)).user;
}

export function errMsg(e) {
  const c = (e && e.code) || "";
  if (c.includes("permission-denied")) return "지금은 제출할 수 없어요. 선생님이 닫았거나 모둠을 아직 안 골랐을 수 있어요.";
  if (c.includes("unavailable")) return "인터넷 연결을 확인해 주세요.";
  if (c.includes("resource-exhausted") || /size|large/i.test(String(e && e.message))) return "사진이 너무 커요. 사진 수를 줄여 주세요.";
  return "저장하지 못했어요. 다시 눌러 주세요.";
}
