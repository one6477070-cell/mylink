# 연결 지도 (mylink)

연기론 스터디가 개념을 노트로 쓰고, 잇고, 구조로 보는 지도예요. 수업 과제(마이링크)의 공동창작 도구로 시작했고, 기획은 [PRD.md](./PRD.md)에 있어요.

## 지금 되는 것

화면은 옵시디언처럼 생겼어요. 왼쪽 아이콘 줄(그래프, 구조, 캘린더, 오늘 일지, 찾기, 새 노트), 왼쪽 사이드바(노트 목록과 가까운 연결), 가운데 탭, 오른쪽 사이드바(링크된 언급, 나가는 링크, 관계)예요. 사이드바는 여닫고 가장자리를 끌어 너비를 바꿀 수 있어요.

- **개념 노트**: 개념 하나가 노트 하나예요(옵시디언의 원자 노트). 같은 개념은 누가 던져도 한 자리로 모이고, 본문은 스터디원 누구나 고쳐요.
- **링크와 백링크**: 본문에 `[[다른 개념]]`을 쓰면 그 노트로 가는 링크가 되고, 상대 노트에는 백링크가 생겨요. 아직 없는 노트는 점선 링크로 보이고, 누르면 새로 던져요.
- **관계 종류**: 이어짐, 포함(상위 → 하위), 다음 단계, 영향, 발전, 대립, 비슷함. 방향이 있는 관계는 화살표로, 종류는 선 위의 작은 글자로 보여요. 선 색은 이은 사람이에요.
- **구조 보기(시각 MOC)**: 시스템마다 한 칸이에요. '포함'으로 이은 상위·하위 관계만으로 칸 안이 정리되고, '다음 단계'로 순서가 매겨져요. 칸에서 바로 하위 개념을 더하고, 새 칸을 만들고, 아직 칸에 없는 개념을 칸에 넣어요. 영향·발전·대립 같은 유기적 연결은 그래프 뷰의 몫이라, 구조 보기에서는 개수만 보이고 누르면 그래프로 넘어가요.
- 메모(질문, 인용, 짧은 생각) 안에 `[[개념]]`을 쓰면 그 노트와 저절로 이어져요.
- **그래프 뷰**가 첫 화면이에요. 점을 누르면 고르고, 한 번 더 누르면 열려요. 표시 설정에서 메모, 일지, 외딴 노트, 관계 글자, 사람 색을 켜고 꺼요.
- **공유 캘린더**: 스터디 일정을 모두 함께 봐요. 올린 사람만 고치고 지워요.
- **훈련 일지**: 하루에 한 편씩 써요. 일지에 쓴 `[[개념]]`은 그 노트의 링크된 언급에 쌓이고, '일지 모아보기'에서 사람별로 걸러 봐요.
- 빠른 전환 ⌘O(Ctrl+O), `[[` 자동완성, `#태그`, 옵시디언 .md 파일·폴더 가져오기
- 체험 모드에서 '예시 지우고 빈 지도로 시작'을 누르면 바로 내 지도로 써요
- 구글 로그인과 초대 코드로 스터디원만 보기 (Firebase를 연결해야 켜져요)
- 로그인 없이 써 보는 체험 지도 `/demo` (연기론 예시가 들어 있어요)

## 내 컴퓨터에서 실행하기

[Node.js](https://nodejs.org) LTS가 있어야 해요.

- 쉬운 방법: Finder에서 `개발서버 실행.command`를 더블클릭해요. 처음에는 필요한 파일을 내려받느라 1~2분 걸리고, 서버가 켜지면 브라우저가 저절로 열려요.
- 터미널로: 이 폴더에서 `npm install`(처음 한 번만) 다음 `npm run dev`. 브라우저에서 http://localhost:3000 을 열어요.

끄려면 서버가 돌고 있는 터미널 창에서 Control+C를 눌러요.

| 주소 | 내용 |
| --- | --- |
| `/` | 소개 |
| `/map` | 스터디 지도 (Firebase 연결 전에는 체험 모드로 열려요) |
| `/demo` | 체험 지도. 이 브라우저에만 저장돼요 |

## Firebase 연결하기 (스터디원과 같이 쓰기)

콘솔에서 누르는 일은 직접 하고, 코드는 이미 들어가 있어요.

1. https://console.firebase.google.com 에서 프로젝트를 만들어요. 애널리틱스는 꺼도 돼요.
2. 프로젝트 설정(톱니바퀴) → 내 앱 → 웹 앱(`</>`) 추가 → 나오는 설정값을 복사해요.
3. 이 폴더의 `.env.example`을 복사해서 `.env.local`을 만들고, 설정값을 이름에 맞춰 채워요.
4. Authentication → 시작하기 → 로그인 방법 → Google 사용 설정 → 저장
5. Firestore Database → 데이터베이스 만들기 → 위치 `asia-northeast3`(서울). 시작 모드는 아무거나 골라도 돼요. 바로 다음 단계에서 규칙을 바꿔요.
6. Firestore → 규칙 탭에 `firestore.rules` 내용을 통째로 붙여 넣고 게시해요.
7. 초대 코드 만들기 (Firestore → 데이터 탭)
   - 컬렉션 시작: `spaces` → 문서 ID `main` → 필드 `name`(문자열, 예: 연기론 스터디)
   - 방금 만든 `main` 문서 안에서 컬렉션 시작: `secrets` → 문서 ID `join` → 필드 `code`(문자열, 스터디원에게 알려 줄 코드)
8. `npm run dev`를 다시 켜고 `/map` → Google로 로그인 → 초대 코드를 적으면 스터디 지도가 열려요.
9. 체험 지도에 써 둔 노트가 있으면, 같은 브라우저에서 팀 지도 메뉴(왼쪽 아래) → '체험 지도에서 옮기기'로 가져와요.
10. 스터디원에게는 배포 주소와 초대 코드만 보내면 돼요. 각자 구글 계정으로 로그인하고 코드를 한 번 적어요.
11. 운영진 정하기 (선택): Firestore → 데이터 → `spaces/main` 문서에 필드 `admins`(배열)를 더하고, 운영진의 uid(문자열)를 넣어요. uid는 `spaces/main/members` 안 문서 ID예요. 운영진은 멤버를 빼고 매뉴얼을 잠글 수 있어요. 뺀 사람이 다시 못 들어오게 하려면 초대 코드도 바꿔요.

`firestore.rules`가 바뀌었으면(캘린더 `events`, 훈련 일지 `journals`에 이어 피드백 `feedback`, 이야기거리 `posts`, 배우 페이지 `profiles`, 매뉴얼 `pages`, 수정 이력 `revisions`, 휴지통 `trash`, 한 줄 답글 `replies`, 운영진 `admins`·매뉴얼 잠금, 이름 바꾸기, 계정별 화면 설정 `settings`(색 테마 10개 포함)가 들어가면서 또 바뀌었어요) 6번처럼 다시 붙여 넣고 게시해야 해요.

초대 코드를 바꾸면 그 뒤로 들어오는 사람만 새 코드를 써요. 이미 들어온 멤버는 그대로예요.

## 배포하기 (Vercel)

1. GitHub `mylink` 저장소(Public)에 올려요.
2. https://vercel.com → Add New → Project → `mylink` Import → Deploy
3. 팀 모드를 쓰려면: Vercel 프로젝트 → Settings → Environment Variables에 `.env.local`과 같은 값을 넣고 Redeploy
4. Firebase → Authentication → 설정 → 승인된 도메인에 `○○.vercel.app` 주소를 추가해요.

### 푸시 알림 (선택)

화면 설정 → 알림에서 기기마다 켜요. 쓰려면 Vercel 환경 변수 세 개가 더 있어야 해요 (2026-12-15 Production·Preview에 넣어 둠).

1. 내 컴퓨터에서 `npx web-push generate-vapid-keys`로 키 한 쌍을 만들어요.
2. Vercel → Settings → Environment Variables에 넣고 Redeploy
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = Public Key
   - `VAPID_PRIVATE_KEY` = Private Key (**Sensitive**로. GitHub·코드에는 절대 넣지 않아요)
   - `VAPID_SUBJECT` = 사이트 주소 (예: `https://○○.vercel.app`)
3. 보안 규칙(`firestore.rules`의 push)을 콘솔에 다시 게시해요.

아이폰·아이패드는 사파리 → 공유 → 홈 화면에 추가한 앱에서만 알림을 받아요 (iOS 16.4 이상).

### 구글 캘린더 구독

캘린더 → '구글 캘린더에 넣기'에서 구독 주소를 받아 구글 캘린더의 'URL로 추가'에 넣어요. 한쪽 방향이라 구글에서 고친 건 돌아오지 않아요. 추가 설정은 없고, 보안 규칙(`firestore.rules`의 calendar·feeds)만 콘솔에 다시 게시하면 돼요. 주소를 아는 사람은 로그인 없이 일정을 볼 수 있으니 운영진은 주소가 퍼졌을 때 '새로 만들기'를 눌러요.

Firebase 값이 없으면 배포된 사이트도 체험 모드로 돌아가요. 과제 제출용 주소는 그 상태로도 열려요.

## 막힐 때

| 증상 | 해결 |
| --- | --- |
| 배포 주소에서 로그인 창이 바로 닫힘 (`auth/unauthorized-domain`) | Authentication → 승인된 도메인에 배포 주소 추가 |
| "권한이 없어요" | `firestore.rules`를 게시했는지, 초대 코드 문서 경로가 `spaces/main/secrets/join`인지 확인 |
| 카카오톡에서 연 링크로 로그인이 안 됨 | 구글이 앱 안 브라우저 로그인을 막아요. 화면의 [기본 브라우저로 열기]를 눌러요 |
| 로컬에선 되는데 배포 주소에선 체험 모드 | Vercel 환경 변수를 넣고 Redeploy |

## 폴더 구조

```text
src/
  app/                    주소별 화면 (/, /map, /demo), manifest, 아이콘
  components/map/         로그인·초대 코드 관문, 지도 불러오기
  components/workspace/   옵시디언식 화면: 리본, 탭, 사이드바, 그래프, 노트, 구조, 캘린더, 일지
  lib/store/              데이터 출입구: 체험(demo-store) / 팀(firebase-store)
  lib/keyword.ts          키워드 합치기 규칙, [[키워드]] 찾기
  lib/graph.ts            지도 계산 (연결 수, 외딴 노트, 사람별 색, 본문 링크·백링크)
  lib/relations.ts        관계 종류 (포함, 다음 단계, 영향, 발전, 대립, 비슷함)
  lib/structure.ts        구조 보기 계산 (위계 나무, 흐름 단계)
  lib/graph-data.ts       그래프에 그릴 점과 선, 가까운 연결
  lib/dates.ts, events.ts 날짜와 캘린더 일정
  lib/entries.ts          피드백·이야기거리·배우 페이지·매뉴얼 입력 규칙
firestore.rules           Firestore 보안 규칙
PRD.md                    기획 문서
CLAUDE.md                 Claude Code 작업 규칙
```

## 사용한 도구

Next.js 16 · React 19 · Tailwind CSS 4 · Firebase(Auth, Firestore) · react-force-graph-2d · Vercel · Claude
