# AGENTS.md — Nodii

이 파일은 이 저장소에서 일하는 코딩 에이전트(Codex 등)가 **매 작업마다 먼저 읽는 규칙서**입니다.
제품 결정의 기준은 `docs/`의 세 문서이고, 이 파일은 그 요약과 작업 규칙입니다. 둘이 다르면 **`docs/`가 우선**이며, 차이를 발견하면 보고하세요.

| 문서                                  | 내용                                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `docs/01-requirements.md`             | 요구사항 (ID: AUTH-, GOAL-, TODO-, CAL-, ROUT-, SYNC-, SET-, NFR-) · 확정 결정 Q1~Q11                             |
| `docs/02-system-design.md`            | 아키텍처, **DB 스키마 SQL(§4.3, §4.5)**, core 함수 명세(§5), 흐름(§6), 캐시 키(§8), 보안(§9), 테스트(§10)         |
| `docs/03-implementation-plan.md`      | 단계별 작업 체크리스트, 설계 보완 사항 G1~G6(§5), 진행 기록(§6)                                                   |
| `docs/16-v3-social-plan.md`           | **v3 소셜** 결정 D1~D34, 요구사항 SOC-, 데이터 구조·RLS(§4), 내비게이션(§5), 단계 S0~S7(§8)                       |
| `docs/16-v3-moderation/`              | 금칙어(`banned-words.csv`)·예약어(`reserved-words.csv`) 목록. DB 시드의 원본                                      |
| `docs/v3/`                            | v3 단계별 작업 지시서 (사람이 한 단계씩 넘겨줌)                                                                   |
| `DESIGN.md`                           | 비주얼 기준 (원칙, 색 역할, 목표 색 계산 규칙, 접근성 기준, 금지 사항)                                            |
| `docs/design/`                        | 토큰(`tokens.md`), 컴포넌트 스펙(`components.md`), 화면 스펙(`screens.md`), 모바일 화면 스펙(`mobile-screens.md`) |
| `mobile-designs/`, `desktop-designs/` | 와이어프레임 (로컬 전용, git 제외). 보조 자료이며 기준은 위 문서                                                  |

---

## 1. 제품 한 줄 요약

**Nodii** — 투두메이트를 대체하는, 모든 기기에서 같은 하루를 보여주는 날짜 기반 투두 앱.
앱은 **macOS**(Tauri v2, Mac App Store)와 **iOS**(Expo, App Store) 두 개이고, 서버는 Supabase(Auth + Postgres + Realtime)입니다. 두 앱이 `packages/core`·`packages/api`·`packages/i18n`을 같이 씁니다.

- v1(macOS)·v2(iOS) 기능: 이메일 OTP 로그인 · 목표(카테고리) · 날짜별 할 일 · 월간 캘린더 · 루틴(반복 할 일) · 실시간 동기화 · 설정.
- **v3(지금 진행 중): 소셜.** 팔로우(수락 없음) · 목표마다 공개 범위(`나만 / 맞팔로우 / 팔로워`) · 오늘 탭에서 친구의 하루 보기 · 반응(좋아요) · 알림 탭 · 프로필 탭 · 차단·신고. 하단 탭바 `오늘 | 알림 | 프로필`. macOS와 iOS를 **같은 날** 출시합니다(D15). 기준은 `docs/16-v3-social-plan.md`.
- 여전히 하지 않는 것: 타이머, 일기, 위젯, **오프라인 쓰기**, Google/Apple 로그인, 앱 자체 업데이트, 댓글(D11), 전체 공개 화면(enum 값만 있음, D3).

UI는 **한국어·영어**를 지원하고 기본은 OS 언어를 따릅니다(`ko*`는 한국어, 그 외는 영어). 한국어 문구는 짧고 친근한 존댓말(예: "저장하지 못했어요 · 다시 시도")로 씁니다. I2에서는 언어 설정 외 영어 문구가 한국어로 대체되며, 전체 영어 카탈로그는 I3에서 채웁니다.
사용자에게 보이는 문구는 `@nodii/i18n` 카탈로그에 넣고 `t()`로 씁니다. 컴포넌트에 문구 리터럴을 두지 않습니다(근거: `docs/14-i18n-plan.md`).

---

## 2. 기술 스택 (이미 설치된 버전 기준)

| 영역                | 사용                                                  | 비고                                                                                                      |
| ------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 모노레포            | pnpm 10 workspaces, Node 22                           | `pnpm-workspace.yaml`                                                                                     |
| 언어                | TypeScript 6 (strict)                                 | `tsconfig.base.json`                                                                                      |
| 데스크톱            | Tauri v2, Rust 셸 최소                                | 플러그인: `store`, `opener`만                                                                             |
| UI                  | React 19, Vite 8, Tailwind CSS v4                     | 이후 추가: Radix/shadcn, dnd-kit                                                                          |
| 서버 상태 / UI 상태 | TanStack Query / Zustand                              | 2~3단계에서 추가                                                                                          |
| 날짜                | `core`의 자체 ISODate 유틸                            | `@nodii/i18n`의 `formatISODate`·`weekdayName` (현재 로케일). date-fns는 꼭 필요할 때만 `apps/desktop`에서 |
| 정렬 키             | `fractional-indexing`                                 | 설계서 §4.4                                                                                               |
| 백엔드              | Supabase (`@supabase/supabase-js` v2)                 | 로컬: Supabase CLI + Docker                                                                               |
| 테스트              | Vitest 5 (+coverage-v8), Testing Library + MSW, pgTAP |                                                                                                           |
| 린트/포맷           | ESLint 10 (flat config), Prettier 3                   |                                                                                                           |

새 의존성은 **필요할 때만** 추가하고, 추가한 이유를 보고에 적습니다. `packages/core`에는 런타임 의존성을 넣지 않는 것이 원칙입니다(`fractional-indexing` 같은 순수 라이브러리는 예외로 허용, 보고에 명시).

---

## 3. 저장소 구조와 의존 방향

```
apps/desktop/            Tauri v2 앱 (macOS)
  src/                   React (app/, features/{auth,calendar,day-list,goals,routines,settings}/, components/ui/, lib/)
  src-tauri/             Rust 셸 · tauri.conf.json · tauri.appstore.conf.json · Entitlements · Info.plist
apps/mobile/             Expo 앱 (iOS, Expo Router)
packages/core/           순수 TS 도메인 로직 (타입, 날짜, 반복 규칙, 집계, 정렬 키, 팔로우 버튼 상태 같은 소셜 규칙)
packages/api/            Supabase 클라이언트, repository, query 훅, realtime
packages/i18n/           문구 카탈로그(한국어·영어), 날짜 형식
supabase/                config.toml · migrations/ · tests/(pgTAP) · templates/otp.html
scripts/build-appstore.sh
docs/
```

**의존 방향:** `apps/desktop`·`apps/mobile` → `packages/api` → `packages/core`. 역방향 import 금지. 두 앱끼리 서로 import하지 않습니다.

- `core`: React, Supabase, Tauri, DOM, `Date.now()` 직접 호출 금지 (오늘 날짜는 인자로 받음).
- `api`: Tauri import 금지 (저장소는 `AuthStorage` 인터페이스로 주입받음 — 모바일 재사용 때문).
- Tauri API(`@tauri-apps/*`)는 `apps/desktop`에서만 사용하고, `isTauri()`로 브라우저 미리보기(`pnpm dev:web`)에서도 죽지 않게 합니다.

---

## 4. 명령어

```bash
pnpm install
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test   # 기본 검증 (CI와 동일)
pnpm test:coverage                                              # core 커버리지 확인
pnpm db:start        # 로컬 Supabase (Docker 필요). API http://127.0.0.1:54321, 메일함 http://127.0.0.1:54324
pnpm db:reset        # 마이그레이션 전체 재적용 + seed
pnpm db:test         # pgTAP (supabase/tests/*.sql)
pnpm db:types        # packages/api/src/database.types.ts 재생성 (마이그레이션 변경 후 필수)
pnpm dev             # Tauri 앱 / pnpm dev:web: 브라우저 미리보기
```

**작업을 끝내기 전에 반드시** `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`를 통과시키고, DB를 건드렸다면 `pnpm db:reset && pnpm db:test && pnpm db:types`도 실행합니다. 실행할 수 없는 검증(Docker 미실행, 네트워크 차단 등)은 **건너뛰었다고 명시**하고, 통과했다고 쓰지 않습니다.

---

## 5. 반드시 지킬 도메인 규칙

### 날짜와 시간

- 할 일 날짜는 **로컬 달력 날짜 `ISODate`('YYYY-MM-DD')** 문자열이고 DB 타입은 `date`입니다. 시각(`timestamptz`)으로 바꾸지 마세요.
- `core`의 날짜 계산은 **문자열 ↔ UTC 기준 일수(epoch day)** 로 합니다. 로컬 `Date` 객체의 `setDate`/`getTime` 차이로 일수를 세면 DST 전환일에 하루가 틀어집니다.
- "오늘"은 `todayISO(timeZone, now)`로 계산하고(`Intl.DateTimeFormat`), 컴포넌트는 스토어의 `today` 값을 씁니다. 자정이 지나면 갱신합니다(6단계).

### 목표 · 할 일

- 모든 할 일은 목표에 속합니다. **활성 목표는 항상 1개 이상** (클라이언트에서 막고 DB 트리거 `ensure_active_goal`로도 강제).
- 목표·할 일·루틴은 **소프트 삭제**(`deleted_at`). 조회는 항상 `deleted_at is null`. 루틴 기록(`routine_logs`)만 실제 삭제.
- 목표는 **보관(`archived_at`)**이 기본. 보관한 목표에는 새 항목을 추가할 수 없고, 과거에 만든 할 일은 그 날짜에서 계속 보입니다.
- 정렬: 목표 `sortKey` 순 → 목표 안에서 항목 `sortKey` 순. 정렬 키는 `fractional-indexing`으로 만들고, 비교는 **바이트 순서**(`a < b`, `localeCompare` 금지). 순서 변경 시 한 행만 UPDATE.
- ID는 클라이언트에서 `crypto.randomUUID()`로 만들어 INSERT에 포함합니다(낙관적 업데이트).
- 지난 미완료 할 일은 **자동 이월하지 않습니다.** 오늘 화면 메뉴의 "지난 미완료 할 일 가져오기"에서 **사용자가 고른 지난 날짜 하루**의 미완료만, 보관 목표 제외, 목표별 맨 아래로 이동(`move_todos` RPC). 기간 제한은 없고 오늘·앞날은 고를 수 없습니다(요구사항 TODO-10 v2.1). 예전 7일 규칙(`OVERDUE_LOOKBACK_DAYS`, `['overdue', today]`)은 macOS 전환 때 지웁니다.

### 루틴

- 루틴은 **가상 전개**: 규칙만 저장하고 날짜별 항목은 `core`에서 계산. 완료/건너뛰기만 `routine_logs`에 기록. 미래 행을 미리 만들지 마세요.
- 반복: 매일/N일마다, 매주 요일들/N주마다, 매월 날짜들/N개월마다. **그 날짜가 없는 달은 말일에 표시**(31일 규칙 → 30일, 2월 28/29일).
- 규칙(`freq`, `repeatEvery`, `byWeekday`, `byMonthday`, `startDate`)을 바꾸고 시작일이 오늘 이전이면 **적용 범위를 묻습니다**: 과거까지 모두 → 같은 행 UPDATE / 오늘부터 → `split_routine` RPC. 제목·목표만 바뀌면 묻지 않고 UPDATE.
- 종료: "오늘부터 그만하기" = `end_date = 어제` / "완전 삭제" = `deleted_at`.

### 동기화 · 상태

- **서버가 기준 데이터.** 클라이언트는 TanStack Query 캐시만 가집니다. 서버 데이터를 Zustand에 복사하지 마세요(Zustand는 선택 날짜, 보기 모드 같은 UI 상태만).
- 모든 쓰기는 **낙관적 업데이트**: `onMutate` 스냅샷 → 캐시 수정 → 요청 → 실패 시 롤백 + 토스트. **실패를 조용히 삼키지 않습니다**(NFR-12).
- 쿼리 키는 설계서 §8을 따릅니다: `['goals']`, `['routines']`, `['todos', monthKey]`, `['routineLogs', monthKey]`, `['overdue', today]`(macOS 전용, 폐지 예정).
  - ⚠️ 월 캐시 범위는 **42칸 그리드**라서 인접한 달과 날짜가 겹칩니다. 할 일/로그를 패치할 때는 해당 날짜를 범위에 포함하는 **캐시된 모든 monthKey**를 패치하세요.
  - 그리드 범위는 주 시작 요일에 따라 달라지므로, 주 시작 요일을 바꾸면 월 캐시를 무효화합니다.
- 하루 목록과 캘린더 집계는 별도 요청 없이 캐시에서 `core.buildDay`/`summarizeMonth`로 계산(`useMemo`).
- 충돌 정책은 Last-Write-Wins. Realtime 이벤트는 `updated_at`이 캐시보다 **새로울 때만** 반영.

### 소셜 (v3)

- **공개 범위는 서버(RLS)가 지킵니다.** 친구의 목표·할 일·루틴·루틴 기록은 SELECT 정책의 `can_view_goal(goal_id)`로만 걸러지고, 쓰기 정책은 지금처럼 본인만입니다. 화면에서 숨기는 것은 보조일 뿐이며, 클라이언트에서 범위를 다시 계산해 데이터를 거르지 않습니다(필요한 것은 서버가 이미 걸러서 줍니다).
- 관계 단계: 없음 0 · 팔로워 1 · 맞팔로우 2 · 본인 3. 목표 범위 `public`·`followers`·`mutual`·`private`가 요구하는 단계는 0·1·2·3. **어느 방향이든 차단이 있으면 단계를 계산하기 전에 거부**합니다(기준: `docs/16-v3-social-plan.md` §4.2).
- `goal_visibility`에 `public`이 있지만 v3 화면에는 3단계만 보여 줍니다(D3). DB도 `profiles.default_visibility`에는 `public`을 넣을 수 없게 막습니다.
- 반응은 `react` RPC로만 남깁니다(볼 수 있는가 + 지금 완료 상태인가 확인). 루틴 반응은 `routine_logs`를 외래 키로 참조하지 않습니다(완료 취소 때 로그가 물리 삭제되므로, D8).
- 친구의 하루는 **읽기 전용**: 이름표 `+`, 밀기, 길게 누르기, 하루 메뉴를 숨기고 끝낸 줄에 하트만 둡니다(SOC-32). 내 화면 코드에 `isOwner` 분기를 흩뿌리지 말고 읽기 전용 모드를 한 곳에서 내려 줍니다.
- 목표 색 동그라미는 양쪽 앱의 **`GoalMark`** 하나로만 그립니다(색·공개 범위·크기를 받아 동그라미 또는 범위 아이콘). 아바타는 **`Avatar`** 하나(사진 또는 기본 싹이, 크기, 선택 테두리). 화면마다 따로 만들지 않습니다.
- 핸들·닉네임·소개는 **서버에서** 금칙어·예약어를 검사합니다(SOC-02, SOC-64). 앱은 같은 목록으로 입력 중 안내만 하고, 어떤 단어가 걸렸는지는 보여 주지 않습니다.
- 사용자 사진은 업로드 전에 기기에서 정사각형으로 자르고 다시 인코딩해 **EXIF를 지웁니다**(SOC-04). 원본을 그대로 올리지 않습니다.
- 소셜 화면은 `app_config.social_enabled`가 켜졌을 때만 보입니다. 꺼져 있으면 v2와 같은 화면(탭바 없음)으로 동작해야 합니다.
- 화면 문구에서는 `handle`을 **"ID"**라고 부릅니다("핸들"이라고 쓰지 않음, D31). 코드·DB·i18n 키 이름은 `handle` 그대로.
- 새 문구(알림 문장, 공개 범위 설명, 확인 창)는 한국어·영어 카탈로그에 같이 넣습니다. 알림 문장의 이름·개수는 `t()`의 변수로 넘기고 문자열을 이어 붙이지 않습니다.

---

## 6. 보안 · 배포 제약 (App Store)

- 앱에는 **publishable(anon) 키만** 넣습니다. `service_role` 키는 어디에도 두지 마세요.
- 모든 테이블 RLS 필수. 새 테이블/RPC를 만들면 RLS 정책(또는 `security invoker`)과 pgTAP 허용 1개 + 거부 1개 테스트를 같이 추가합니다. RPC는 `anon` 실행 권한을 회수합니다.
- `security definer` 함수는 `set search_path = ''`와 스키마를 명시한 이름(`public.goals`)만 사용하고, 꼭 필요한 곳(가입 트리거, 계정 삭제)에만 씁니다.
- 테이블 권한은 Supabase 기본 GRANT에 기대지 말고 **명시**합니다(`init` 마이그레이션 참고): `anon`에는 주지 않고, TRUNCATE는 누구에게도 주지 않고, 물리 DELETE는 꼭 필요한 테이블(현재 `routine_logs`)에만. 목표·할 일·루틴의 삭제는 `deleted_at` UPDATE입니다 (설계서 §4.2, ADR-017).
- 스키마 변경은 **마이그레이션 파일로만** (`supabase migration new <name>`). 이미 커밋된 마이그레이션은 수정하지 말고 새 파일을 추가합니다.
- Tauri: 새 플러그인·capability·Rust 명령을 추가하지 않는 것이 기본입니다. 추가가 필요하면 이유를 보고하세요. **`plugin-updater`, `shell` 플러그인 금지.** 외부 링크는 `plugin-opener`.
- 새 외부 호스트에 연결하면 `tauri.conf.json`의 CSP `connect-src`를 갱신해야 합니다. 폰트·스크립트를 CDN에서 불러오지 마세요(번들에 포함).
- 비밀 값 커밋 금지: `.env.local`, `.env.production.local`, `*.provisionprofile`, 인증서, 심사 계정 비밀번호. 환경 변수는 `apps/desktop/.env.example`에 키 이름만 추가합니다.
- 번들 ID `com.sungjunlee.Nodii`, `Entitlements`, `Info.plist`, `tauri.appstore.conf.json`, `scripts/build-appstore.sh`는 지시가 없으면 건드리지 않습니다.
- 성능 목표: 조작 반영 100ms 이하, 월 이동 300ms 이하, 설치 파일 15MB 이하. 무거운 UI 라이브러리를 들이지 마세요.
- v3에서 새로 다루는 것: Supabase Storage(`avatars` 버킷, 본인 폴더만 쓰기), 푸시 토큰(iOS), 신고 메일(Resend, 서버에서만). Storage·Edge Function의 비밀 값은 대시보드/CLI secret으로만 두고 앱에 넣지 않습니다.

---

## 7. 코드 스타일

- 기존 코드 스타일을 따릅니다: named export, 함수 컴포넌트, 파일당 한 가지 책임, Prettier 설정 준수.
- `any` 금지(불가피하면 `unknown` + 좁히기). 공개 함수에는 짧은 한국어 JSDoc으로 **왜**를 적고, 요구사항 ID를 달면 좋습니다(`// ROUT-04`).
- DB 행(snake_case) ↔ core 타입(camelCase) 변환은 `packages/api`의 매퍼 한 곳에서만 합니다.
- UI 컴포넌트는 `features/<기능>/` 아래에 두고, 공용 프리미티브만 `components/ui/`에 둡니다.
- 접근성: 체크박스·버튼에 레이블, 키보드로 조작 가능, 다크 모드 대응, 보이는 포커스 링. 기준은 `DESIGN.md` §7.

### 디자인

- **UI 코드를 쓰기 전에 `DESIGN.md`와 `docs/design/`을 읽습니다.** 색·크기·모서리·모션 값은 `docs/design/tokens.md`의 토큰만 씁니다. 필요한 값이 없으면 새로 만들지 말고 보고하세요.
- 목표 색이 들어가는 자리(이름표, 체크, 미리보기)는 `@nodii/core`의 `goalTint`·`goalInk`·`checkColor`를 거칩니다. 사용자가 HEX를 직접 넣어도 대비가 유지돼야 합니다(GOAL-03).
- 되돌릴 수 있는 동작에는 5초 실행 취소 토스트를, 되돌릴 수 없는 동작에는 함께 사라지는 개수를 적은 확인 창을 붙입니다.
- v3 화면 이름과 시안: `docs/design/screens.md`(macOS)·`mobile-screens.md`(iOS)의 "v3 소셜" 절, 공통 컴포넌트는 `components.md`의 `GoalMark`·`Avatar`·`FollowButton`·탭바.
- **와이어프레임**이 저장소 루트의 `mobile-designs/`(iOS)와 `desktop-designs/`(macOS)에 **PNG**로 있습니다. git에는 올리지 않는 로컬 참고 자료입니다(`.gitignore`). 화면을 만들기 전에 해당 파일을 **이미지로 열어서 레이아웃·배치·여백을 눈으로 확인합니다.** 파일 이름은 한국어 화면 이름입니다(`오늘.png`, `제스처.png`, `메뉴 시트.png` 등). 폴더가 비어 있거나 그 화면 파일이 없으면 그냥 넘어갑니다.
- 와이어프레임 폴더는 버전별 하위 폴더로 나뉩니다: `v1/`·`v2/`(기존 화면), **`v3/`(소셜)**, **`v3.1/`(TestFlight 피드백으로 고친 화면, S8)**. 같은 화면이 `v3.1/`에 있으면 `v3/`보다 `v3.1/`이 기준입니다. v3 단계에서는 `mobile-designs/v3/`와 `desktop-designs/v3/`를 먼저 보고, 바뀌지 않은 기존 화면만 `v2/`(iOS)·루트/`v2/`(macOS)를 봅니다. v3 파일 이름은 한국어 화면 이름이라 시안(아트보드) 이름과 1:1로 대응표가 없을 수 있으니, 폴더를 나열하고 그림을 열어 맞춰 봅니다. 연 파일 이름은 보고에 적습니다.
- `mobile-designs/`와 `docs/design/mobile-screens.md`의 대응: `로그인`=`MobileLogin` · `오늘`/`오늘 · 다크`=`MobileToday` · `할 일 추가 시트`=`MobileAdd` · `메뉴 시트`=`MobileMenu` · `제스처`=`MobileGestures` · `삭제 · 실행 취소`=`MobileUndo` · `월간 펼침`=`MobileMonth` · `목표 관리`=`MobileGoals` · `루틴 관리`=`MobileRoutines` · `루틴 편집 시트`=`MobileRoutineEdit` · `설정`=`MobileSettings`.
- **기준 순서는 이번 단계 지시서 → `DESIGN.md`·`docs/design/*.md` → 와이어프레임**입니다. 지시서는 단계를 쪼개면서 라벨이나 범위를 일부러 줄여 둔 경우가 있으니 **지시서가 가장 셉니다.** 와이어프레임이 문서와 다르면 **문서를 따르고 차이를 보고**하세요. 와이어프레임에서 새 색·간격 값을 뽑아 쓰지 않습니다(토큰만 씁니다).
- 와이어프레임에 있는 화면이 문서에 없으면 **구현하지 말고 보고**하세요. 그린 것과 정해진 것은 다릅니다.
- 테스트는 구현 옆에 `*.test.ts(x)`로. `core`는 **테스트 먼저** 작성하고 커버리지 90% 이상.

---

## 8. 작업 방식

1. **시작 전**: 지시서와 관련 문서 절을 읽고, `git status`가 깨끗한지 확인하고, `feat/<단계>-<이름>` 브랜치를 만듭니다(v3는 `feat/s1-db`처럼 단계 번호를 씁니다).
2. **범위 준수**: 지시서의 "하지 말 것"과 다음 단계 작업을 미리 하지 않습니다. 관련 없는 리팩터링·포맷 변경을 섞지 않습니다.
3. **모호하거나 문서끼리 충돌할 때**: 제품 동작을 임의로 정하지 말고, 문서에 가장 가까운 **보수적인 해석**을 택한 뒤 코드 주석과 최종 보고의 "결정이 필요한 사항"에 적습니다.
4. **커밋**: 작은 단위로, 요구사항 ID 포함. **커밋 메시지는 항상 영어로** 씁니다 (Conventional Commits). 예: `feat(day-list): move todo to another date (TODO-05)`, `test(core): show monthly day-31 routine on last day of month (ROUT-04)`.
5. **문서 갱신**: 끝낸 항목은 `docs/03-implementation-plan.md` 체크박스를 체크하고 §6 진행 기록에 한 줄 추가합니다(v3는 해당 지시서의 체크리스트와 `docs/v3/README.md`의 진행 기록). 설계를 바꿔야 했다면 `docs/02-system-design.md`·`docs/16-v3-social-plan.md`를 직접 고치지 말고 보고에 제안으로 남깁니다.
6. **건드리지 말 것**: `Claude outputs/` 폴더(이전 작업의 사본, CI 설정 원본은 `.github/workflows/`), `.env.local`, `.env.production.local`, `src-tauri/profiles/`의 실제 파일.
7. **최종 보고 형식** (한국어):
   - 한 일 (요구사항 ID별)
   - 실행한 검증 명령과 결과 (건너뛴 것은 이유와 함께)
   - 새로 추가한 의존성과 이유
   - 결정이 필요한 사항 / 문서와 다르게 구현한 부분
   - 사람이 직접 확인해야 할 것 (예: `pnpm dev`로 화면 확인, Supabase 대시보드 설정)
