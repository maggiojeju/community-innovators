// Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹)에서 복사한 값입니다.
// 이 값은 공개되어도 괜찮은 식별자이고, 접근 제어는 firestore.rules가 맡습니다.
export const firebaseConfig = {
  apiKey: "AIzaSyCxhFNjA8brzv5QQEdPwe50GF2mC2kSf_Q",
  authDomain: "community-innovators-34ad9.firebaseapp.com",
  projectId: "community-innovators-34ad9",
  storageBucket: "community-innovators-34ad9.firebasestorage.app",
  messagingSenderId: "764165776951",
  appId: "1:764165776951:web:1880b7798d3a0c4efc01b2"
};
export const TITLE = "우리마을 발명탐정단";
export const PLACE = "서귀포시청소년문화의집";
export const SURVEY_URL = "https://newsac.kosac.re.kr/public/survey";
// 강사 계정은 저장소에 적지 않습니다. Firestore 콘솔에서 admins 컬렉션에
// 문서 ID = 강사 Google 이메일 로 문서를 하나 만들면 됩니다.
