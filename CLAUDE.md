@AGENTS.md

# 작업 규칙

- 작업 전에 `PRD.md`를 읽고, 7장 체크리스트에서 지금 단계를 기준으로 작업한다.
- 한 번에 기능 하나. 끝나면 `npm run lint`와 `npm run build`가 통과하는지 확인하고, PRD 체크리스트를 고친다.
- 화면 문구는 한국어 해요체. 같은 동작은 끝까지 같은 말로 부른다: 던지기 → 던졌어요, 잇기 → 이었어요, 끊기 → 끊었어요, 지우기 → 지웠어요, 고치기 → 고쳤어요.

# 구조

- `src/lib/store/types.ts`의 `MapStore`가 데이터의 유일한 출입구다. 화면 컴포넌트에서 Firebase를 직접 부르지 않는다.
- 기능을 더하면 `demo-store.ts`(체험, localStorage)와 `firebase-store.ts`(팀, Firestore) 둘 다 구현한다.
- Firestore 경로나 필드를 바꾸면 `firestore.rules`도 같이 바꾸고, README의 Firebase 단계도 맞는지 본다.
- 비밀 키를 코드에 넣지 않는다. Firebase 설정값은 `.env.local`과 Vercel 환경 변수(`NEXT_PUBLIC_*`)에만 둔다.
- 그래프 그리기는 `src/components/workspace/graph-canvas.tsx`. 물리 엔진이 위치를 노드 객체에 적으므로 노드 객체를 캐시해서 다시 쓴다.
- 지도 화면은 `next/dynamic`의 `ssr: false`로 브라우저에서만 그린다 (`map-loader.tsx`).

# 디자인 메모

- 방향: 공유형 옵시디언 (사용자 결정, 2026-12-11). 밝고 깔끔한 3단 화면. 예전 무대 테이프 디자인은 걷어 냈다.
- 색 토큰은 `src/app/globals.css`: 바탕 `app #ebe4df`, 칸 `surface`, 카드 `raised`, 글자 `ink/ink-2/ink-3`, 강조 `accent #4f53b8`. 흐린 글씨 `ink-3`도 칸 바탕에서 4.5:1 이상 (더 어두운 `app` 바탕 위 글씨는 `ink-2`). 어둡게는 `html[data-theme='dark']`에 같은 이름의 색을 다시 잰 것. 강조색 위 글씨는 `text-on-accent`, 그림자는 `rgb(var(--shadow)/…)`로 쓴다 (색을 코드에 박지 않는다).
- 색 테마 10개 (사용자 결정 2026-12-23): 이름은 `src/lib/settings.ts`의 `PALETTES`, 색은 `globals.css`의 `[data-palette]`, `firestore.rules`의 `settings.theme` 목록과 함께 고친다 (규칙을 먼저 게시하고 배포). 기본 색의 밝게·어둡게·기기 따라와 하나의 값(`theme`)을 나눠 쓴다. 색만 바꾸고 글꼴·배치는 그대로. 그래프는 `--graph-*`를 읽는다.
- 앱 업데이트 소식: `src/lib/updates.ts`에 적어 배포하면 스터디원 모두의 새 소식·오늘에 한 번 보인다.
- 강조색은 UI의 '고름·켜짐·링크'에만. 사람 색(`src/lib/colors.ts`의 8색)은 '누가'를 뜻할 때만 (일지 점, 메모 띠, 사람 색 보기).
- 아이콘은 lucide 한 세트, `strokeWidth 1.75`, 기본 `ink-2`, 켜진 것만 `accent`. 이모지는 쓰지 않는다 ("짜치지 않게").
- 글꼴은 Pretendard 하나.
- 외딴 노트와 아직 없는 노트로 가는 [[링크]]는 점선.
- 관계 종류(포함, 다음 단계, 영향, 발전, 대립, 비슷함)는 색이 아니라 선 위 작은 글자와 화살표로만 구분한다.
- 시각 MOC는 따로 쓰지 않고 관계에서 계산한다 (사용자 결정). 구조 보기는 상하 관계('포함')만으로 규정한다: 하위 개념을 가진 맨 위 개념 하나 = 시스템 한 칸, 칸 안 순서는 '다음 단계'. 영향·발전·대립·비슷함 같은 유기적 연결은 그래프 뷰가 맡고, 구조 보기에서는 그 수만 보여 주고 그래프로 넘긴다 (2026-12-11, "이론을 위한 이론이 되면 안 된다"). `src/lib/structure.ts`, `workspace/structure-view.tsx`.
- 화면 이름: 키워드 = 개념(개념 노트), 생각 = 메모, 둘을 함께 부를 때 노트. `#태그`는 태그만, 링크는 `[[ ]]`만.
- 내 화면 설정(밝기·본문 글자 크기·본문 폭·글꼴·처음 열 화면·고정 노트·아이콘 줄 순서·단축키)은 계정별로 저장한다 (사용자 결정, 2026-12-11): 팀은 `spaces/{id}/settings/{uid}`(본인만), 체험은 localStorage. `src/lib/settings.ts`, `workspace/settings-hook.ts`, `workspace/settings-dialog.tsx`.
- 화면 크기에 달린 것(사이드바 여닫기·너비, 열어 둔 탭, 그래프 표시, '이 기기에서만' 글자 크기)은 기기마다 localStorage에 둔다 (`workspace/prefs.ts`).
- 명령은 `workspace.tsx`의 commands 한 목록을 명령 찾기(⌘P)와 단축키가 같이 쓴다. 기본 단축키는 `workspace/commands.ts`, 브라우저가 먼저 쓰는 키(⌘W ⌘T ⌘N 등)는 피한다.
- 노트로 가는 버튼에는 `data-preview="노트 id"`를 달면 마우스를 올렸을 때 미리 보기가 뜬다 (`workspace/link-preview.tsx`).
- 화면은 왼쪽 정렬. 가운데로 몰지 않는다.
- 네 층위 (사용자 결정, 2026-12-11). 지식 = 개념 노트·메모(그래프 뷰, 구조 보기)는 영구 노트. 기록 = 훈련 일지·피드백 보관함·이야기거리 판. 사람 = 배우 페이지. 운영 = 캘린더·매뉴얼. 리본 아이콘도 이 순서로 묶는다. 층위 사이는 [[링크]]와 '같은 날·같은 사람'으로만 잇는다.
- 이야기거리 판(발제·담론)은 공통 인박스: 그래프에 넣지 않는다. 카드 종류(질문·소통 지점·발제)는 색이 아니라 작은 글자로만. 영구 노트로 가는 길은 '노트로 만들기' 하나.
- 피드백은 일지 안에 섞지 않는다. 일지·일정에는 수와 링크만 두고, 읽고 쓰는 곳은 보관함.
- 배우 페이지는 자유 형식(틀 없음). 양식은 사용자가 필요하면 나중에 더한다.
- 긴 글(노트 본문·일지·배우 페이지·매뉴얼)은 쓰는 대로 저장한다 (`workspace/autosave.ts`). 쓴 글을 버리는 버튼은 두지 않는다 (사용자 제보: 글이 사라져요).
- '새' 표시는 강조색 작은 글자 하나로만. 본 때는 보는 사람의 기록이라 localStorage에만 (`workspace/seen.ts`). 매뉴얼은 남이 고치면 새 소식·아이콘 점으로 알리고, 내가 마지막으로 본 글을 이 브라우저에 두고 줄 단위로 견줘 '지난번 읽은 뒤 바뀐 곳'을 보여 준다 (사용자 요청 2026-12-13). 매뉴얼은 모두 읽어야 하는 글이라 열기만 해서는 읽음이 되지 않고 '다 읽었어요'를 눌러야 칠과 점이 사라진다. 바뀐 곳은 본문에도 칠하고(`Markdown changed`, `data-line`) 새 소식·바뀐 줄을 누르면 그 자리로 간다. 내가 고친 것도 새 소식과 '내가 고친 곳'에 보이되 점·'새'로는 세지 않는다.
- 푸시 알림 (사용자 요청 2026-12-13): 기기마다 켜고 종류를 고른다(화면 설정 → 알림, `workspace/push-settings.tsx`, `lib/push.ts`). 구독은 `spaces/{id}/push/{uid_해시}`. 보내기는 저장에 성공한 브라우저가 `store.notify`로 `/api/push`에 부탁하고, 서버는 보낸 사람의 ID 토큰을 확인한 뒤 그 토큰으로 구독을 읽어(규칙이 그대로 걸림) web-push로 보낸다. 서비스 워커는 `public/sw.js`(캐시 안 함). 비밀 키 `VAPID_PRIVATE_KEY`는 Vercel에만.
- 일지 쓰기 알림 (사용자 결정 2026-12-20, 자동만): Vercel 예약(`vercel.json` crons, 매일 12:30 UTC = 21:30 KST, 무료 요금제라 최대 1시간 늦음)이 `/api/cron/journal`을 부른다. 오늘 시간이 정해진 일정이 있는 날만, 오늘 일지 본문이 빈 사람의 기기 중 '일지 쓰기 알림'(종류 `journal`)을 켠 기기에 보낸다. 읽기는 읽기 전용 서비스 계정 키 `FIREBASE_READER_KEY`(Cloud Datastore 뷰어), 호출 확인은 `CRON_SECRET` — 둘 다 Vercel 환경 변수에만. 이 종류가 생기기 전에 알림을 켠 기기는 켬으로 본다(`JOURNAL_KIND_SINCE`).
- 일정 메모의 [[링크]]는 '그날 할 훈련'. 노트 오른쪽 '링크된 언급'에 일정으로만 보이고 그래프에는 넣지 않는다 (사용자 결정 2026-12-13).
- 구글 캘린더 (사용자 결정 2026-12-13): 구독 주소 한쪽 방향. 열쇠는 `spaces/{id}/calendar/feed`(처음 연 멤버가 만들고, 바꾸기는 운영진), 일정 사본은 `spaces/{id}/feeds/{열쇠}`(로그인 없이 get만, list 막음). 일정을 더하고 고치고 지우고 되돌릴 때 그 브라우저가 사본을 새로 쓰고, `/api/calendar/[key]`가 .ics로 내준다 (`lib/ical.ts`, `workspace/calendar-feed.tsx`). 양쪽 동기화는 하지 않는다.
- 마크다운 (사용자 결정, 2026-12-13): 읽을 때는 노션처럼(`workspace/markdown.tsx`, `.prose-note`), 링크·태그는 옵시디언처럼. 저장은 늘 마크다운 글자 그대로. 고칠 때는 화면 설정 `livePreview`(기본 켬)에 따라 바로 보기(`workspace/live-editor.tsx`, CodeMirror 6, 쓰는 줄만 글자 표시) 또는 글자 그대로(`workspace/source-editor.tsx`). 둘 다 `workspace/editor-commands.ts`의 [[ · # · / 메뉴와 휴대폰 도구 줄(`editor-toolbar.tsx`)을 같이 쓴다. 콜아웃 쓰기 도구는 빼 둠(읽기만 인용으로).
- 새 노트 (사용자 요청 2026-12-15): '새 노트'와 '메모 던지기'는 창이 아니라 노트 모양의 쓰기 화면 탭(`kind: 'new'`, `workspace/new-note.tsx`)을 연다. 위에 기본 틀(던진 사람·만든 때·고친 사람·태그)이 깔리고, 개념 노트는 제목을 적고 Enter → 만들고 곧장 본문 고치기(`note` 탭 `edit`). 태그는 개념 노트는 본문 맨 위 #태그 줄, 메모는 글 끝. 노트 화면도 고친 사람·태그 칸을 비어 있어도 늘 보인다. 쓰기 화면은 기억하지 않고, 만든 뒤에는 탭과 뒤로 기록 모두 그 노트로 바뀐다.
- 노트 제목 바꾸기는 id를 그대로 두고 예전 이름을 `aliases`에 남긴다. `[[제목]]`을 id로 바꿀 때는 늘 `model.idOf`를 쓴다 (`keywordId`를 바로 쓰면 예전 이름 링크가 끊긴다).
- '오늘' 칸은 컴퓨터에도 있다 (사용자 요청 2026-12-15): 아이콘 줄의 예전 '오늘 내 훈련 일지' 자리, 처음 열 화면 '오늘'(설정값 이름은 예전 그대로 `journal`). 일지는 '오늘'의 일지 쓰기로 연다.
- 휴대폰(767px 이하) (사용자 결정 2026-12-15, 계획서 https://claude.ai/artifact/LPNPBHcDyoBzfJFcPwPcQn, 같은 날 OT 뒤 다듬음): 첫 화면은 늘 '오늘'(`workspace/today-view.tsx`: 오늘 일정·그날 훈련, 일지 쓰기·메모 던지기, 오늘의 피드백 바로 쓰기, 읽을 것, 이번 주). 위는 탭 줄 대신 `workspace/mobile-top-bar.tsx`(노트 서랍·뒤로·앞으로·칸 이름·링크 서랍). + 바로 쓰기는 없앴다(사용자 요청). 아래는 4칸 + 더 보기 또는 옆으로 밀기(`workspace/mobile-bar.tsx`, 계정별 `mobileStyle` 기본 'more', `mobileOrder/mobileHidden`; 기본 오늘·피드백·새 소식·캘린더, 오늘 일지는 더 보기 안). 메모는 새 노트 쓰기 화면(메모), 오늘의 피드백은 `today-feedback.tsx`의 `TodayFeedback`(날짜는 늘 오늘). 피드백 보관함은 받은 피드백 읽기·댓글 위주(기본 '나에게 온', 쓰기 버튼 대신 '오늘에서 쓰기', 댓글 달면 상대에게 푸시). 사람 목록(`bits.tsx`의 `currentPeople`)은 팀에서 지금 멤버만: 나간 사람의 글은 남기고 고르기·배우 페이지에서만 숨긴다. 일지 템플릿에 그날 일정 메모의 [[훈련]]이 들어감. 캘린더는 휴대폰에서 '이번 주' 목록부터(`workspace/week-list.tsx`). 일지 사진은 하지 않음(유료 요금제 안 씀). 홈 화면 앱 위·아래 여백은 `--safe-top/--safe-bottom`(globals.css, 아이폰 홈 화면 앱은 최소 16px/12px, 사용자가 52/20은 너무 넓다고 함).

# 명령어

```bash
npm run dev     # http://localhost:3000
npm run lint
npm run build
```
