# Nodii 구현 계획서 (MVP)

> 버전 1.0 · 2026-09-17 · 근거 문서: `01-requirements.md` v1.1, `02-system-design.md` v1.2
> 상태: **v1 8단계 완료, v2 M6 출시 준비 코드·자동 검증 완료 (M4~M6 실기기 확인/TestFlight·설치 크기 대기, 2026-10-12).** 단계가 끝날 때마다 체크박스와 §6 진행 기록을 갱신합니다.

---

## 1. 원칙

1. **가장 불확실한 것부터 확인한다.** 가장 큰 리스크는 기능이 아니라 "Tauri 앱이 App Sandbox를 켜고 서명되어 TestFlight까지 가는가"입니다. 빈 앱으로 0단계에서 한 번 끝까지 통과시킵니다.
2. **아래에서 위로, 세로로 자른다.** DB와 `@nodii/core`는 UI 없이 테스트로 먼저 굳힙니다. 그 위로는 "화면 하나가 실제 데이터로 끝까지 동작"하는 단위로 쌓습니다.
3. **외부 대기 시간이 긴 일은 먼저 걸어 둔다.** 도메인 DNS(SPF/DKIM 전파), Apple 인증서·프로비저닝 프로파일, App Store 심사.
4. **Must 먼저, 실사용은 빨리.** 루틴(5단계)까지 되면 dev 빌드로 투두메이트를 대체해서 쓰기 시작하고, 남은 기간 동안 실사용 피드백을 반영합니다.
5. **각 단계는 완료 기준을 통과해야 다음으로 넘어간다.**

---

## 2. 전체 일정 (대략)

주 15~20시간 기준 약 12주. 심사 기간은 별도입니다.

| 단계 | 내용 | 기간 | 관련 시나리오 / 요구사항 |
|---|---|---|---|
| 0 | 기반 셋업 + 배포 스파이크 | ~1주 | NFR-05, NFR-13 |
| 1 | DB 마이그레이션 + `@nodii/core` | ~1.5주 | NFR-06, NFR-08, NFR-10 |
| 2 | 인증 + 앱 셸 | ~1주 | AUTH-01~04, 07, 08 · SET-05 |
| 3 | 목표 + 하루 목록 | ~1.5주 | S1, S2 · GOAL-01/02/05/07 · TODO-01~04, 09 |
| 4 | 캘린더 + 날짜 이동 + 가져오기 | ~1주 | S3, S4, S6 · CAL-01~04 · TODO-05, 10 |
| 5 | 루틴 | ~2주 | S5 · ROUT-01~10 |
| 6 | 실시간 동기화 + 오프라인 읽기 | ~1주 | SYNC-01~04 |
| 7 | 설정 + Should 항목 | ~1주 | AUTH-06 · SET-01~03, 07 · GOAL-03/04/06 · TODO-06 |
| 8 | 출시 준비 + 심사 | ~1~2주 + 심사 | 완료 기준 4, 5 · NFR-14, 15 |

---

## 3. 단계별 작업

### 0단계 · 기반 셋업 + 배포 스파이크 (~1주)

**저장소**
- [x] pnpm 모노레포: `apps/desktop`, `packages/core`, `packages/api`
- [x] 공통 tsconfig, ESLint, Prettier, Vitest
- [x] `supabase/` 초기화 (`config.toml`: OTP 6자리, 재전송 60초)
- [x] GitHub Actions CI: lint · typecheck · test (빌드·배포는 8단계)
- [x] 환경 점검 스크립트: `pnpm check-env` (배포 준비물까지 `pnpm check-env --release`)
- [x] App Store용 설정 분리: `tauri.appstore.conf.json`, `Entitlements.plist`, `Info.plist`, `scripts/build-appstore.sh`

**로컬 환경 (내 맥에서)**
- [x] Node 22, pnpm 10, Rust stable, Xcode Command Line Tools
- [x] `rustup target add aarch64-apple-darwin x86_64-apple-darwin`
- [x] Docker Desktop + Supabase CLI (`brew install supabase/tap/supabase`)
- [x] `pnpm install` → `pnpm dev` 로 창이 뜨는지 확인

**배포 스파이크 (손으로 한 번)**
- [x] Apple Developer: App ID `com.sungjunlee.Nodii`, Apple Distribution / Mac Installer Distribution 인증서, Mac App Store Connect 프로비저닝 프로파일
- [x] 프로파일을 `apps/desktop/src-tauri/profiles/Nodii_MAS.provisionprofile`에 둔다 (git에는 올리지 않음)
- [x] Supabase 클라우드 프로젝트 `nodii` 생성 (us-west-1), `apps/desktop/.env.production.local`에 URL과 publishable 키
- [x] `scripts/build-appstore.sh` 로 Universal `.app` → `.pkg` 생성 → Transporter 앱으로 업로드
- [x] TestFlight로 설치해서 스파이크 화면의 두 항목(네트워크, 저장소)이 모두 성공인지 확인

**외부 준비 (기다리는 동안 다른 작업)**
- [x] 도메인 `nodii.app` 구매 (Q9), Resend 가입, 발신 도메인 `mail.nodii.app` SPF·DKIM Verified
- [x] Resend API 키 → Supabase `nodii`에 SMTP 연결 (발신 `no-reply@mail.nodii.app`), 메일 템플릿·OTP 설정 (가이드 C3~C5)

**완료 기준:** TestFlight 설치본에서 창이 뜨고, Supabase 헬스 체크와 plugin-store 쓰기/읽기가 샌드박스 안에서 성공한다. → ✅ **통과 (2026-09-17)**. ADR-006(pnpm 모노레포) 확정.

### 1단계 · DB + `@nodii/core` (~1.5주, 병행 가능)

**DB**
- [x] `20260917103537_init.sql`: 설계서 §4.3 (테이블, 트리거, RLS, Realtime publication)
- [x] `20260917103538_rules_rpc.sql`: 설계서 §4.5 (`ensure_active_goal`, `split_routine`, `move_todos`, `app_config`)
- [x] `20260917103539_account.sql`: `delete_my_account()` RPC (§5 보완 사항)
- [x] pgTAP: 정책별 허용 1개 + 거부 1개, 마지막 활성 목표 보관 거부, `split_routine` 3케이스, `move_todos` 남의 할 일 무시, 가입 시 기본 목표 생성
- [x] `supabase gen types typescript --local > packages/api/src/database.types.ts`

1a 구현 보완(설계서 §4.3·§4.5 반영 제안): `set_updated_at`의 `search_path`를 고정하고 테이블 권한을 명시했다. 로컬 기본 권한의 `TRUNCATE`가 RLS를 우회하므로 회수했으며, 물리 DELETE는 `routine_logs`에만 허용한다(계정 삭제의 FK cascade는 유지). `app_config`는 읽기만 허용한다. 두 연결이 서로 다른 마지막 목표를 동시에 보관하면 활성 목표가 0개가 되는 설계 SQL의 경쟁 조건을 재현하여 `ensure_active_goal`에 사용자별 트랜잭션 잠금을 추가했다. 수정 후 한 요청이 거부되고 활성 목표 1개가 남는 것을 독립 연결 두 개로 확인했다. 테이블·컬럼 및 RPC 시그니처는 설계대로 유지한다. → **설계서 v1.3에 반영함** (§4.2, §4.3, §4.5, §9, §10, ADR-017).

**core (테스트 먼저)**
- [x] 날짜 유틸: `todayISO(tz, now)`, `addDays`, `daysBetween`, `startOfWeek`, 월 그리드(42칸) 범위·중첩 월 키 (1b 공개 API 명세)
- [x] `occursOn` — 설계서 §5.3 엣지 케이스 전부, `nextOccurrences` (검색 상한 1,098일)
- [x] `expandRoutines`, `buildDay`, `summarizeMonth`
- [x] `ruleChanged`, `needsScopePrompt`, `validateRoutineRule`, `planOverdueMove`
- [x] 정렬 키 헬퍼 (`fractional-indexing` 래핑: 맨 아래, 두 항목 사이), 제목·HEX 색상 검증

1b 검증: ADR-003은 가상 전개·완료/건너뛰기 로그·분할 전후·보관 당일 포함을, ADR-004는 바이트 정렬·100회 연속 사이 삽입·목표별 가져오기 키를, ADR-005는 UTC epoch day·윤년/세기 예외·Vancouver DST·시간대별 날짜를 단위 테스트로 검증했다. I1~I3를 적용했으며, 공개 API는 1b 지시서의 명시적 시각 주입·객체 인자·`startOfWeek` 이름을 따른다. ADR-003·004의 UI 통합 확인은 아래 검증 시점 표대로 5·7단계에 남는다. 설계서 ADR 상태 변경은 제안으로 남긴다.

1b 후속 보완(TODO-10, ROUT-01): 사용자 지시에 따라 `planOverdueMove`의 `todayTodos`를 `todayItems: readonly { goalId: string; sortKey: string }[]`로 교체했다. 호출자는 오늘 날짜로 전개한 할 일과 루틴을 함께 전달하며, 가져오는 할 일은 목표별 전체 항목의 마지막 키 뒤에 붙는다. `validateRoutineRule`은 반복 종류에 맞지 않는 비어 있지 않은 배열을 `weekday_not_allowed`/`monthday_not_allowed`로 거부한다. null·빈 배열은 모두 허용한다. 설계서 §4.5의 "빈 배열이 아니라 null" 설명은 §4.3의 실제 cardinality check와 차이가 있어 정정을 제안한다(설계서 자체는 수정하지 않음).

**완료 기준:** `supabase test db` 통과, core 커버리지 90% 이상. ADR-003·004·005 확정.

### 2단계 · 인증 + 앱 셸 (~1주)

- [x] `@nodii/api`: plugin-store 저장소 어댑터를 넣은 Supabase 클라이언트
- [x] 로그인 화면: 이메일 → 6자리 코드 (붙여넣기, 60초 재전송 카운트다운, 오류 안내)
- [x] 심사 계정 분기: `REVIEW_ACCOUNT_EMAIL`일 때만 비밀번호 입력 (AUTH-08)
- [x] 세션 복원, 로그아웃 시 Query 캐시와 인증 저장소 삭제 (persister 삭제는 지시서대로 6단계에서 `logout`에 추가)
- [x] AUTH-03 후속: 네트워크 오류에도 로컬 로그아웃을 완료하고 결과·토스트로 구분, 그 외 오류는 실패 유지
- [x] AUTH-03 CI 인증 테스트 안정화: 설정 버튼은 상단 도구 영역, 로그아웃은 설정 창으로 탐색 범위를 한정하고 캐시 삭제·재로그인 검증 유지
- [x] 로그인 직후 `profiles.timezone`을 실제 시간대로 갱신 (§5 보완 사항)
- [x] 최소 지원 버전 확인 (§6.7), QueryClient · 레이아웃 뼈대 · 토스트
- [x] 로컬 개발은 Supabase 로컬 메일 확인 도구(`localhost:54324`)로 OTP 수신

**완료 기준:** 새 이메일로 가입 → 기본 목표 "할 일" 생성 → 앱 재실행 시 로그인 유지 → 로그아웃 시 로그인 화면.

**2단계 검증·보완 (2026-09-17)**
- AUTH-01/02/03/07/08: OTP·심사 계정 API, 세션 저장/복원, 로그아웃 정리, 한국어 오류, 6칸 붙여넣기·자동 제출·60초 재전송 구현. `plugin-store`는 쓰기/삭제 뒤 `save()`까지 기다림.
- SET-05·G2: 숫자 단위 버전 비교, 최소 버전 조회 실패/잘못된 값 통과, 3초 요청 제한, 시간대가 다를 때만 UPDATE 및 Query 재시도. `getVersion()`은 Tauri에서만 사용하고 브라우저는 앱 패키지 버전을 사용.
- 기본 opener 권한은 `macappstore://`를 허용하지 않아 기존 capability에 `macappstore://apps.apple.com/app/id*`만 추가. Rust·플러그인·DB 스키마 변경 없음.
- 문서 차이: 기존 가입 트리거의 기본 목표 색은 `#4F7CFF`, 새 디자인 토큰은 코랄 `#F0715A`. 기존 마이그레이션은 유지했으며 후속 단계에서 새 마이그레이션으로 맞출지 결정 필요. GoTrue의 `otp_expired`는 틀린 코드에도 올 수 있어 해당 응답은 새 코드 요청 안내로 처리하고, 별도의 invalid 응답은 틀린 코드 문구를 사용.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core 141 + api 28 + desktop 17 = 186검사. core 커버리지 문장/함수/라인 100%, 분기 98.99%. `pnpm build:web` 통과(단일 JS 청크 약 566.5KB 경고, 폰트 2.06MB 번들). DB 스키마 변경이 없어 `db:reset`·`db:test`·`db:types`는 실행하지 않음.
- 로컬 실제 검증: `stage2-smoke-0917@example.com` 신규 가입 → 메일함 54324의 6자리 코드 붙여넣기 → 메인 → 새로고침 후 세션 유지 → 로그아웃 후 로그인 화면. DB에서 `profiles.timezone = America/Vancouver`, 기본 목표 “할 일” 생성 확인. `otp.html`의 `{{ .Token }}`과 6자리/600초 설정 확인.
- 사람 확인: Tauri 앱 완전 종료·재실행의 세션 유지와 로그아웃, 실제 App Store ID 설정 후 업데이트 이동, macOS 라이트·다크 확인. 계획서의 persister 정리는 아직 도입하지 않은 6단계 작업임.

### 3단계 · 목표 + 하루 목록 (S1, S2) (~1.5주)

- [x] 공통 낙관적 업데이트 헬퍼 (스냅샷 → 요청 → 실패 시 롤백 + "저장하지 못했어요 · 다시 시도")
- [x] `['goals']`, `['todos', monthKey]` 쿼리 → `buildDay`로 선택 날짜 목록
- [x] 할 일 추가(목표 옆 `+`), 체크, 인라인 수정, 삭제
- [x] 목표 관리 시트: 생성, 이름·프리셋 색상, 보관/보관 해제, 마지막 활성 목표 버튼 비활성화
- [x] 날짜 헤더, ←/→ 이전·다음 날
- [x] 하루 목록 CI 테스트 안정화: 초기 추가 버튼 탐색을 목록 영역으로 한정해 캘린더 접근성 탐색 비용 제거 (TODO-01/09)
- [x] 인라인 제목 수정 CI 테스트 안정화: 반복 탐색을 하루 목록으로 한정하고 Esc·빈 제목 취소와 Enter 저장 검증 유지 (TODO-03)

**완료 기준:** S1, S2를 실제 데이터로 수행. 네트워크를 끊고 체크하면 롤백과 토스트가 뜬다.

**3단계 검증·보완 (2026-09-17)**

- GOAL-01/02/05/07·TODO-01~04/09: 목표 생성·이름/프리셋 수정·보관/해제, 마지막 활성 목표 방어, 날짜 이동·목표별 목록·연속 입력·체크·인라인 편집·소프트 삭제 구현. 한국어 IME의 조합 중 Enter, Esc 취소, 우클릭/키보드 메뉴, 로딩·조회 오류/재시도, 라이트·다크 대응.
- GOAL-03 대비 계산: 순수 `goalTint`·`goalInk`·`checkColor`, 프리셋 11색과 흰색/검정의 두 테마 이름표 4.5:1·체크 3:1 검사. HEX 입력 UI는 지시대로 7단계에 유지.
- 공통 낙관적 헬퍼는 캐시된 모든 인접 월을 스냅샷·패치하고 서버 행(`updatedAt`·`doneAt` 포함)으로 교체. 실패한 행만 복원하여 동시에 성공한 다른 행을 보존하며, 로그아웃으로 제거한 캐시는 늦은 응답으로 다시 만들지 않음. API의 기본 1000행 상한을 넘긴 목록도 페이지를 이어 읽음. `profiles.week_start`를 받은 뒤 월 쿼리를 시작하고 서버 데이터는 Query 캐시에만 저장.
- 문서 해석: 계획서의 삭제 실행 취소는 7단계 항목이지만 요구사항 TODO-04와 DESIGN §3/컴포넌트 기준을 따라 3단계에서 5초 실행 취소를 구현. 보관도 실행 취소 제공. I3에 따라 보관 목표에 당일 할 일이 있으면 그 날짜에 계속 표시하고 추가 버튼만 숨김(지시서의 사람 확인 문구 “오늘 목록에서 사라짐”은 오늘 항목이 없는 경우로 해석). 목표별 전체 할 일/루틴 개수는 3단계 API 범위에 집계가 없어 아직 표시하지 않으며 후속 관리 UI에서 연결 필요.
- macOS 12 초기 WebView에서도 작동하도록 네이티브 `dialog` 대신 공통 시트에 포커스 순환·복원·Esc/바깥 클릭 닫기를 구현. CSS `color-mix()`·`:has()`와 새 UI 라이브러리를 사용하지 않음. 새 의존성·DB 스키마·Rust·capability 변경 없음.
- `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 39 + desktop 31 = 226검사). core 커버리지 문장 99.55%, 분기 99.07%, 함수 100%, 라인 99.46%. `pnpm build:web` 통과(약 597KB 단일 JS 청크의 기존 500KB 경고는 유지). 셸의 pnpm 12가 네트워크 제한으로 지정 버전 확인에 실패하여, 이미 설치된 pnpm 10.28.0을 임시 PATH로 지정해 검증함.
- 로컬 실제 검증: 별도 개발 계정으로 OTP 로그인 → 할 일 5개 연속 추가 → 2개 체크 → 목표 총 3개 생성·이름/색 변경 → 목표 보관 시 오늘 빈 그룹 숨김·전날 기록 보존 → 할 일 삭제/실행 취소 → 새로고침 후 데이터 유지. 브라우저 라이트·다크(임시 테마 검증 페이지, 확인 후 삭제), 880×600 목록·시트 확인. 실패/롤백은 서버 중단 대신 MSW 403 및 DB 제약 오류로 검증하여 실행 중인 로컬 DB를 중단하지 않음.
- DB 변경이 없어 `pnpm db:reset`·`pnpm db:test`·`pnpm db:types`는 실행하지 않음. 사람이 남겨서 확인할 것: 실제 Tauri/macOS 12 WebView에서 한국어 입력·키보드·시트, 체크 반영 100ms 이하 체감, 시스템 테마 전환. 앱 설치 파일 크기와 네이티브 실행 검증은 출시 단계에서 확인.

### 4단계 · 캘린더 + 날짜 이동 + 가져오기 (S3, S4, S6) (~1주)

- [x] 월간 캘린더 (남은 개수, 완료 표시, 오늘 강조, [오늘] 버튼), 이전/다음 달 prefetch
- [x] 컨텍스트 메뉴: 내일로 · 오늘로 · 날짜 선택 (두 monthKey 캐시 패치)
- [x] `['overdue', today]` 쿼리 + 가져오기 배너 + `move_todos`

**완료 기준:** S3, S4, S6. 월 이동 300ms 이하.

**구현·검증 기록 (2026-09-17)**

- CAL-01~05: 프로필 주 시작 요일의 42칸 캘린더, `summarizeMonth` 메모 집계, 지난날·앞날 도장/완료 체크, 오늘·선택 날짜, 방향키/Enter 탐색, 하루 목록과 월 선택 연동, 이전·다음 월 prefetch. 주 시작 설정 변경 시 월 캐시 무효화.
- TODO-05: Radix 우클릭/더보기 메뉴, 할 일 날짜 기준 내일로·오늘로·달력 팝오버 이동. 목적 날짜 목표의 마지막 키 계산, 원래/새 날짜를 포함하는 모든 월 캐시 패치·실패 롤백·5초 실행 취소.
- TODO-10: 오늘 화면에서만 최근 7일 미완료 조회, 보관 목표 제외, `buildDay`의 `todayItems`를 넘긴 하나의 계획으로 배너 개수와 RPC 대상 일치. 가져오기 낙관적 반영·원래 월/오늘 월/overdue 롤백·실행 취소. 체크·삭제·이동 성공 후 overdue 무효화.
- 검증: lint·format:check·typecheck·test, 웹 빌드 결과는 아래 §6에 기록. API의 월 경계 이동/다른 월 이동/3종 캐시 롤백/로그아웃 보호, 화면의 메뉴·팝오버·완료 표시·오늘 복귀·배너 숨김/실패/실행 취소·루틴 뒤 정렬을 검사.
- 브라우저: 임시 검증 데이터로 달력 팝오버 이동 후 양쪽 날짜 집계와 수동 가져오기 후 배너 제거·목록 추가 확인. 라이트 1120×740, 다크 880×600 확인(최소 창 scrollWidth=880, scrollHeight=600). 임시 HTML·데이터 파일은 확인 후 제거. 독립 UI 검토 결과 Ship.
- 새 의존성: `@radix-ui/react-context-menu`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-popover` — 지시서의 우클릭 메뉴와 더보기·팝오버의 키보드/포커스/충돌 배치 처리. core·DB·Tauri 변경 없음.
- 문서 차이: 날짜 선택은 이번 지시서의 **팝오버**를 따름(`components.md`는 왼쪽 달력 선택 모드). 다크의 완료 체크·선택 날짜 글자는 흰 `ink` 위 대비를 위해 `bg`를 사용(`tokens.md`의 잉크 표면 규칙 적용).
- 사람이 확인할 것: 실제 Tauri/WebView에서 빠른 연속 월 이동 300ms 이하, 월 경계 이동 후 양쪽 월 숫자, 실제 서버에서 8일 전 제외·저장 유지. 브라우저 검증은 모의 데이터였으며 실제 DB 쓰기/네이티브 성능은 미검증. DB 변경이 없어 db:reset·db:test·db:types는 실행하지 않음.

### 5단계 · 루틴 (S5) (~2주)

- [x] `['routines']`, `['routineLogs', monthKey]` 쿼리, `buildDay`·`summarizeMonth`에 루틴 합치기
- [x] 루틴 편집 모달: 매일/매주/매월 + N, 요일·일 선택, 시작·종료일, 다음 5회 미리보기
- [x] 완료 / 완료 취소 / 이날은 건너뛰기
- [x] 수정: 제목·목표는 바로 적용, 규칙 변경 시 적용 범위 다이얼로그 → UPDATE 또는 `split_routine`
- [x] 종료("오늘부터 그만하기") / 완전 삭제, 루틴 목록 화면

**완료 기준:** S5. 분할 직후 어제와 오늘의 표시가 설계대로 나온다.
**→ 이 시점부터 dev 빌드로 투두메이트 대신 사용 시작.**

**구현·검증 기록 (2026-09-18)**
- ROUT-01~04: 매일/매주/매월·간격·요일/날짜·시작/종료일, 활성 목표 선택, 필드별 오류와 다음 5회 미리보기. 말일 규칙은 core를 재사용하고 기존 3년 탐색 한도로 5회 미만일 수 있음을 안내.
- ROUT-05~07: 하루 목록·월 집계에 가상 루틴/로그 연결. 완료·취소·건너뛰기의 겹치는 모든 월 캐시 낙관적 갱신·롤백, 건너뛰기 5초 실행 취소, 인접 월 로그 prefetch. 할 일 날짜 이동도 목적 날짜의 루틴을 포함해 맨 아래로 정렬.
- ROUT-08: 제목·목표·종료일 단독 변경은 UPDATE. 과거 시작 규칙 변경은 범위 확인과 2주 미리보기, 오늘부터 분할 시 어제까지 규칙·로그 보존, 미래 로그 ID 이동. RPC의 미사용 요일/날짜 배열은 null. 분할 성공 후 종료일 저장만 실패하면 실제 분할 상태를 유지하고 오류/종료일만 재시도(중복 분할 방지).
- ROUT-09~10: 목표별 관리·규칙 요약·종료된 루틴 섹션, 종료/삭제 확인·5초 실행 취소. 오늘/미래 시작 종료는 소프트 삭제. 이미 종료된 루틴의 재종료는 기존 기간을 늘리지 않도록 UI·낙관적 캐시·repository에서 방어.
- 검증: `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 60 + desktop 59 = 275검사). `pnpm --filter @nodii/core test:coverage` 통과(문장 99.55%, 분기 99.07%, 함수 100%, 줄 99.46%). `pnpm build:web` 통과(JS 722.98KB, 기존 500KB 청크 경고 유지). 설치된 pnpm 10.28.0을 임시 PATH로 사용. 새 의존성·DB 변경 없음으로 db:reset·db:test·db:types는 미실행.
- 화면 검증: 모의 데이터로 관리·편집·분할 직후 과거 표시, 라이트/다크·최소 880×600 스크롤 확인. 실제 브라우저 반복 방향키 선택, 테스트에서 완료/건너뛰기/실행 취소·저장 실패·분할 실패·종료일 재시도 확인. 임시 검증 파일 제거. 독립 검토의 종료 기간·라디오 접근성/다크 선택 표시 2건을 수정 후 해결 판정받음. Impeccable 전용 에이전트 대신 일반 독립 에이전트로 검토/문서 대조를 수행했으며 기존 디자인 문서는 유지.
- 문서 차이/결정 제안: 범위 선택은 stage-5와 설계서의 직접 적용 버튼을 따름(screens.md는 라디오 선택 후 별도 확인). 관리 행 수정 버튼은 키보드·발견성을 위해 상시 표시. 세그먼트의 얇은 그림자는 토큰 값이 없어 생략하고 기존 focus 링으로 선택 표시; 디자인 문서에 작은 그림자 값을 확정할지는 후속 결정. 기존 증감·메뉴 글리프를 재사용하고 루틴 아이콘은 SVG로 구현. 완전 삭제는 소프트 삭제라 로그 행은 보존되며, 확인 문구는 루틴 1개와 모든 날짜의 기록이 숨겨짐을 설명.
- 사람이 확인할 것: 실제 Tauri/VoiceOver·실계정에서 매월 31일의 9월 30일/2월 말일, 두 범위 적용 후 지난주 표시와 재실행 저장 유지, 건너뛰기→실행 취소. 실제 서버 쓰기·네이티브 성능은 이번 모의 브라우저 검증에 포함되지 않음.

### 6단계 · 실시간 동기화 + 오프라인 읽기 (~1주)

- [x] Realtime 채널 구독, 이벤트를 `updated_at` 비교 후 캐시에 패치
- [x] DELETE 이벤트 처리 (내 캐시에 있는 키만 반영, 버전별 구독 차이는 아래 기록)
- [x] 오프라인 배너, TanStack Query persister (plugin-store)
- [x] 자정이 지나면 `today` 갱신

**완료 기준:** 앱 두 개에 같은 계정으로 로그인해서 한쪽 변경이 몇 초 안에 다른 쪽에 반영 (MVP 완료 기준 2).

**구현·검증 기록 (2026-09-19)**
- SYNC-03: 사용자별 단일 Realtime 채널, 매퍼 기반 캐시 패치·마이크로초 정밀도의 `updated_at` 비교. 할 일 날짜 이동은 기존 모든 월에서 제거하고 새 날짜가 속한 캐시된 월에만 삽입. 목표/할 일/루틴 소프트 삭제와 로그 복합 PK 변경·DELETE 처리, overdue 무효화. 재연결 시 모든 서버 쿼리 무효화, 주 시작 요일 변경은 기존 채널에서 최신 설정을 읽음. StrictMode/빠른 재로그인 시 해제 중인 topic을 재사용하지 않도록 구독별 이름을 부여.
- SYNC-04·AUTH-03: 사용자별 QueryClient와 저장 키로 계정 격리, 별도 `query-cache.json`(브라우저는 localStorage), 앱 버전 buster·7일 maxAge/gcTime. 복원 완료 후 쿼리/prefetch/구독 시작, 낙관적 쓰기가 끝나기 전에는 디스크 캐시 저장 보류. 로그아웃 시 진행 중 저장/복원을 폐기하고 직렬 삭제해 늦은 응답으로 캐시가 되살아나지 않게 함. 보관 실패는 토스트로 안내.
- SYNC-04·NFR-12: navigator·online/offline·포커스·실제 fetch 실패를 onlineManager와 `useConnectivity`에 연결하여 쓰기 가능 여부를 `navigator.onLine && !requestFailed`로 판정. 채널 상태는 `useConnectionStatus` 배지에서만 추가로 반영하여 오프라인과 실시간 연결 단절을 구분(사용자 요청 후속 수정). 모든 데이터 mutation은 onMutate 및 요청 직전에 검사하여 오프라인 캐시 변경·요청·큐잉 차단. 상단 안내와 체크/목표 추가 비활성 스타일, 저장 시도 시 한국어 토스트. 갱신 실패에도 기존 목록 유지.
- NFR-01·날짜: 저장된 계정/Query 캐시를 먼저 읽어 만료 토큰 갱신과 버전 조회가 느려도 목록을 표시(버전 미달 결과가 도착하면 기존 차단 화면 적용). 1분 간격 및 focus/visibilitychange에서 기기 시간대로 today 재계산. 오늘을 보던 경우만 선택 날짜 이동, overdue 키도 새 날짜로 변경.
- 검증: `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 72 + desktop 79 = 307검사). `pnpm build:web` 통과(JS 734.40KB, 기존 500KB 청크 경고 유지). pnpm 10.28.0을 임시 PATH로 사용. 오프라인 쓰기 3종·큐 없음, 사용자/버전/기간 분리·저장/삭제 경합·만료 세션의 느린 초기화 중 900ms 이내 캐시 화면 복원, 자정/복귀 및 최신 weekStart/재연결/해제를 테스트.
- 실제 연동: 로컬 Supabase의 독립 JS 클라이언트 2개를 같은 OTP 계정으로 연결해 추가·완료 체크·월 경계 이동·루틴 완료/취소·분할 후 로그 ID 변경까지 실제 이벤트/캐시 반영 확인. 기본 replica identity의 DELETE에 `(routine_id, date)`가 모두 오는 것 확인. 모의 데이터 브라우저에서 880×600 라이트/다크, 오프라인 배너·체크 차단 토스트·scrollWidth=880/scrollHeight=600 확인. 임시 검증 파일 제거.
- 새 의존성: `@tanstack/react-query-persist-client` 5.103.1 — 지시서의 캐시 복원/영속화 수명 관리. 추가된 간접 의존성은 `@tanstack/query-persist-client-core`이며, 저장소 어댑터는 기존 plugin-store로 구현. core·DB 스키마·Tauri 권한 변경 없음. DB 스키마 변경이 없어 db:reset·db:test·db:types는 실행하지 않음.
- 문서 차이/설계 제안: **4개 사용자 필터 구독 + 루틴 로그 DELETE 전용 무필터 구독 1개**를 단일 채널에 연결. 로컬 Realtime v2.130.0은 DEFAULT replica identity에서 `user_id` 필터가 있는 구독에 DELETE를 전달하지 않음(같은 삭제를 무필터 진단 구독은 수신). PK만으로 충분하므로 FULL/스키마 변경 대신 실제 물리 삭제를 허용한 로그만 보완하고 내 캐시에 있는 키만 제거. 최신 [Supabase DELETE 문서](https://supabase.com/docs/guides/realtime/postgres-changes#delete-events)와 로컬 검증이 지시서/G4의 ‘필터가 적용되지 않음’ 설명과 다름. 설계서 §6.2/G4 및 지시서에 이 버전 차이를 반영할 것을 제안하며 기준 설계 문서는 직접 수정하지 않음.
- 사람이 확인할 것: **MVP 완료 기준 2의 Tauri + 브라우저 조합은 아직 수동 확인 필요.** `pnpm dev`/`pnpm dev:web` 동일 계정에서 양방향 변경, Wi-Fi 끄기/켜기와 끊긴 동안 다른 기기의 변경 복구, Tauri 완전 종료 후 오프라인 실행 시 plugin-store 복원, 네이티브 시작 1초 이하 성능. JS 클라이언트 연동과 jsdom/브라우저 검증이 네이티브 검증을 대신하지 않음.

### 7단계 · 설정 + Should 항목 (~1주)

- [x] 설정 화면: 주 시작 요일, 테마, 로그아웃, **계정 삭제**, 개인정보처리방침·이용약관·지원 링크, 앱 버전
- [x] 단축키: `⌘N`, `⌘T`, `←/→`, `⌘,` (메뉴와 연결)
- [x] 드래그 정렬(목표, 할 일), HEX 색상 입력, 목표 완전 삭제 확인 창, 할 일 삭제 실행 취소 검증(3단계 구현)
- [x] Could 항목(메뉴 막대 빠른 추가, 캘린더로 드래그, 다른 목표로 이동, 복제)은 출시 후로

**구현·검증 기록 (2026-09-22)**
- GOAL-03/04/06·TODO-06: HEX 입력 검증·대비 미리보기, 활성 목표 및 같은 목표 안 할 일 정렬, 한국어 키보드 드래그 안내, 손잡이/8px 활성화 거리. 루틴은 드롭 이웃으로 포함하되 직접 드래그는 불가. 이동한 행 하나의 `sortKey`만 갱신하며 실패하면 겹치는 월 캐시도 롤백.
- GOAL-06: 관리 시트 전체의 개수를 관계 집계 한 번으로 조회(1,000개 목표를 넘으면 페이지 추가), 삭제 확인은 `count: exact, head: true`로 최신 개수 재확인. 목표·할 일·루틴을 한 트랜잭션에서 소프트 삭제하고 마지막 활성 목표·타인·anon은 DB에서도 거부. 클라이언트는 관련 캐시에서 즉시 제거하고 실패한 목표의 행만 복원.
- TODO-04: 기존 5초 토스트를 재사용하며 연속 삭제의 독립적인 실행 취소, 원래 날짜/키 복원 검증. AUTH-06: 계정 삭제 후 서버 signOut 오류에도 로컬 캐시·세션 정리 검증. 로그아웃의 갱신 정지는 유지하고 재로그인/창 표시에서 재개하도록 수명 관리 보완.
- 검증: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과(core 156 + api 74 + desktop 94 = 324검사). `pnpm build:web` 통과. JS 본문 약 800KB로 기존 500KB 청크 경고는 남음. A 묶음에서 `pnpm db:reset`, `pnpm db:test`(8파일 138검사), `pnpm db:types` 통과했고 이후 DB 변경 없음.
- 실제 연동: 로컬 OTP 일회용 계정으로 목표별 관계 집계 HTTP 200 및 계정 삭제 HTTP 204 확인 후 정리. `pnpm dev` 실행 성공. 자동화 도구의 기존 설치본 선택을 피하려고 같은 debug 실행 파일을 `/private/tmp` 임시 앱으로 감싸 네이티브 로그인 화면·한국어 메뉴 및 입력창 ⌘A/⌘C/⌘X/⌘V 유지 확인(저장소 번들 ID/Info.plist 변경 없음).
- 의존성: `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0 — 포인터/키보드 정렬. 간접 의존성 accessibility/utilities 추가. 새 Tauri capability·플러그인·Rust 변경 없음. 메뉴는 기존 `core:default`, 외부 링크는 기존 opener 권한 사용.
- 문서 차이/결정: 설정은 7단계 지시서의 `SettingsSheet` 채택(화면 스펙의 별도 창과 차이). 계정 삭제는 디자인의 개수·이해 체크와 지시서의 이메일 재입력을 모두 요구. 정렬 이웃 키가 동시 편집으로 같아진 경우는 한 행 UPDATE 원칙을 유지해 오류 안내 후 재시도하며 자동 전체 재정렬은 하지 않음. 디자인에 드래그 상태 스펙이 없어 기존 표면·모션·간격 토큰을 재사용.
- 사람이 확인할 것: 테스트 계정 삭제 후 Studio의 사용자/하위 데이터 제거, 로그인한 Tauri에서 ⌘N/⌘T/⌘,/⌘W/⌘Q·최소화, 실제 포인터/키보드 드래그 후 재실행·다른 창에서 순서 유지, 테마의 plugin-store 재실행 유지. 배포용 개인정보처리방침·이용약관·지원 HTTPS URL을 환경에 설정(미설정 시 준비 중). Could 항목은 구현하지 않았으며 출시 후로 유지.

### 7d · 실사용 피드백 반영

- [x] F1·F2: 창 높이 고정, 목표별 목록과 관리 시트·루틴 편집 본문만 스크롤. 스크롤바 숨김, 키보드 포커스 여백, 목표 추가·루틴 저장 버튼 고정.
- [x] F1 후속(2026-10-30): 데스크톱 전체에 `overscroll-behavior: none`을 적용해 트랙패드의 경계 튕김·상위 영역 스크롤 전파를 막고, 목록·시트·로그인의 정상 스크롤은 유지.
- [x] TODO-10~12: 가져오기 배너를 하루 메뉴로 통합. 선택 날짜의 미완료 할 일만 일괄 이동·삭제, 개수 확인, 오프라인/쓰기 중 비활성 이유, 5초 실행 취소.
- [x] API: 200개 단위 일괄 소프트 삭제·복원, 기존 `move_todos`와 월/overdue 캐시 재사용, 낙관적 갱신·실패 롤백. 대상 날짜는 `profile.timezone`의 `buildDay`로 전개해 마지막 루틴 뒤에 정렬.
- [x] CAL-07·NFR-05: 최소 400×600, CSS 760px 미만 주간 스트립·상단 관리 메뉴. 공통 `CalendarGrid` 셀·키보드, 달을 걸치는 주는 두 월의 기존 캐시를 구독.
- [x] CAL-02·F5: 라이트/다크 `stamp-empty`, 다른 달 빈 상자 흐림, 빈 날짜의 스크린 리더 레이블 유지.
- [x] ROUT-10·F6: 하루 목록의 루틴 추가 제거, 루틴 관리의 새 루틴 및 기존 행 메뉴 유지.
- [x] `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (core 156 + api 78 + desktop 104 = 338), `pnpm build:web` 통과.

7d 검증·제약:

- 브라우저 모의 데이터(할 일 40개·루틴 20개)로 1120×740과 400×600에서 문서 크기가 정확히 창 크기와 같고 가로 넘침이 없음을 확인. 목록만 세로 스크롤, 숨겨진 스크롤바, 키보드 정렬 중 목록 스크롤과 문서 스크롤 0, 759/760px 캘린더 전환, 좁은 창 관리 메뉴·관리 시트·루틴 편집의 고정 헤더/버튼, 삭제 확인의 취소 포커스, 다크 빈 도장 색 확인. 임시 검증 파일은 제거.
- 테스트: 일괄 삭제·복원 401개 분할과 오류 전파, 겹치는 월/overdue의 낙관적 갱신·롤백, 이동 전후 월 복원, 완료·루틴 제외, 세 동작 실행 취소, 대상 날짜의 루틴 뒤 정렬, 오프라인/쓰기 중 비활성, 주 시작 요일·월 경계·주 이동·키보드·선택 날짜 추적. CSS 전환은 jsdom의 `matchMedia`로 상태를 재구현하지 않고 실제 브라우저에서 검증하며, jsdom은 기본 넓은 창 가시성만 보조 CSS로 설정.
- 문서 차이: `tokens.md`의 최소 880px은 최신 지시서·요구사항의 400px을 우선. 날짜 선택은 지시서대로 기존 팝오버를 공유하며 `components.md`의 왼쪽 캘린더 선택 모드는 적용하지 않음. 일괄 삭제는 이번 지시서대로 되돌릴 수 있어도 확인 창 제공. 설계서 §7의 예전 배너 ASCII 그림보다 최신 표와 화면 스펙을 따름.
- 200개 초과 삭제/복원은 여러 HTTP 요청이므로 중간 실패 시 일부 서버 변경이 남을 수 있음. 캐시 롤백 후 서버 상태를 무효화·재조회하고 오류/재시도를 제공한다. DB 스키마·RPC 변경 없이 요청 전체의 원자성까지 보장하지는 않음.
- 새 의존성·Tauri 플러그인·capability·DB/core 변경 없음. DB 검증과 core 커버리지는 변경 범위가 없어 별도 실행하지 않음. 웹 빌드는 기존 500KB 경고 유지(JS 본문 807.45KB).
- 사람이 확인할 것: 실제 Tauri 창을 400×600 ↔ 1120×740으로 바꿀 때 자연스러운 전환, 트랙패드·포인터 드래그 자동 스크롤, 실데이터에서 하루 메뉴 세 동작과 각 실행 취소, 캘린더 도장/날짜 구분.

### 8단계 · 출시 준비 + 심사 (~1~2주 + 심사)

- [x] CI 배포 파이프라인 (설계서 §11.3): `release.yml`(태그·수동 실행 → 검증 → 서명 → 업로드), `scripts/bump-version.sh`
- [x] GitHub Secrets · Variables 등록 후 `workflow_dispatch`로 첫 실행 (런북 1장)
- [x] 클라우드 `nodii` 프로젝트: 마이그레이션 적용, 커스텀 SMTP 연결, 이메일 템플릿에 `{{ .Token }}`, 스파이크·베타 테스트 계정 정리
- [x] 개인정보처리방침 · 이용약관 · 지원 페이지 초안 (`site/`) + GitHub Pages 워크플로 (`pages.yml`)
- [x] 페이지의 `[[TODO]]` 채우기 · 도메인 연결 · 게시 후 `VITE_*_URL` 설정 (런북 2.6)
- [x] 심사 대비 코드 점검 (설계서 §11.4): 최상위 Error Boundary, 개인정보 로그·CSP·capability·크기 점검
- [x] 출시 런북 `docs/05-release-runbook.md` (Secrets, Supabase, 심사 계정, App Store Connect, 릴리스 순서, 수동 E2E, 거절 대응)
- [x] 심사용 데모 계정 + 예시 데이터
- [x] App Store Connect: 스크린샷, 개인정보 라벨, 심사 노트
- [x] 개발에 쓰지 않은 다른 맥에서 TestFlight 설치 확인 (MVP 완료 기준 4)
- [x] 1주일 동안 Nodii만 사용 (MVP 완료 기준 3)
- [x] 설계서 §11.4 체크리스트 확인 후 심사 제출

**8단계 코드 점검 기록 (2026-09-25)**
- 빈 창·멈춤: Supabase 설정 누락(`App` 안내 화면), 오프라인 시작(최소 버전 조회 3초 제한 후 진행, 저장된 캐시 표시), 로그인 실패(오류 코드별 문구), 데이터 0개(하루·루틴·보관 목표 빈 상태), 목록·캘린더·관리 시트의 불러오기 실패(다시 시도)가 이미 처리되어 있음을 확인. 빠져 있던 **최상위 Error Boundary**("문제가 생겼어요 · 다시 시도")만 `main.tsx`에 추가하고 오류 내용은 기록하지 않음.
- 콘솔 로그: `apps/`, `packages/`의 비테스트 코드에 `console.*` 호출 없음.
- CSP: `connect-src`는 `'self'`, `https://*.supabase.co`, `wss://*.supabase.co`만 허용(폰트는 번들 포함, 외부 링크는 opener). 제안: 출시 후 프로젝트 호스트 `hwipekipumrnpriytqbe.supabase.co`로 좁힐 수 있음(프로젝트를 바꾸면 함께 수정 필요).
- capability: `core:default`(JS 메뉴·창), `store:default`(세션·캐시), `opener:default` + App Store URL 범위 — 모두 사용 중, 불필요한 권한 없음.
- 크기(NFR-04): `pnpm build:web` 2.8MB — Pretendard 가변 폰트 woff2 2.06MB, JS 809KB(gzip 238KB), CSS 26KB. 0단계 스파이크 `.pkg` 3.1MB에 더하면 약 6MB로 추정되어 15MB 이내. 가장 큰 위험 요소는 폰트이며, 필요하면 Pretendard 부분 집합(subset) 폰트로 바꾸는 방안을 검토할 수 있음.
- 빌드 번호: 스파이크 빌드(`202609170301`)보다 작은 `run_number`는 App Store Connect에서 거절되므로 CI와 로컬 스크립트 모두 UTC `YYYYMMDDHHMM`을 사용(로컬 기본값을 현지 시각 → UTC로 변경).

### v2 M0 · Expo 셋업 + TestFlight 스파이크

- [x] `apps/mobile` Expo SDK 57 앱과 pnpm·Metro 모노레포 설정
- [x] React 19.2.3으로 Expo·공유 API·데스크톱 개발 환경 호환성 정렬
- [x] `@nodii/core`·`@nodii/api` 런타임 스모크와 SecureStore `AuthStorage` 어댑터
- [x] `packages/i18n` 한국어 카탈로그·조사 헬퍼·단위 테스트 (SET-06)
- [x] Expo Router 단일 스택·safe area·44·라이트/다크 스파이크 화면 (MOB-04)
- [x] EAS development·preview·production 프로필, 동일 번들 ID, iOS 16.4 최소 지원
- [x] 시뮬레이터/실기기에서 Supabase 헬스·2KB SecureStore·재실행 유지 확인
- [x] iOS Simulator 실행 명령의 개발 서버 주소를 localhost로 고정하고 ATS 연결 오류 재시작 안내 추가
- [x] `ios` 명령에 IPv4 우선·Expo Go·캐시 초기화 옵션을 포함해 시뮬레이터 실행 단일 명령으로 통일
- [x] EAS production 빌드 → TestFlight 설치 및 두 항목 성공 확인

**완료 기준:** TestFlight 설치본에서 Supabase 헬스 체크와 SecureStore 읽기/쓰기·재실행 유지를 확인한다. → ✅ **통과 (2026-10-09)**

**구현 결정 (2026-10-09)**

- Expo Router를 선택했다. 탭 없는 오늘 중심 push 구조를 파일 스택으로 늘리기 쉽고, M0은 화면 하나로 제한할 수 있다.
- Expo SDK 57의 React 19.2.3 제약을 따라 `@nodii/api` peer를 `^19.2.3`으로 넓혔고, pnpm 모노레포의 중복 React를 피하려고 개발·데스크톱 직접 버전도 19.2.3으로 고정했다.
- Expo SDK 57의 최소 iOS가 16.4이므로 같은 값을 선택했다. 더 낮은 OS를 위해 구버전 SDK를 쓰지 않는다.
- 최신 Expo는 모노레포를 자동 설정하여 Doctor가 수동 Metro 설정을 경고하지만, M0 지시서의 `watchFolders`·`nodeModulesPaths`·`unstable_enableSymlinks`를 유지했다. 실제 iOS Hermes 번들 생성으로 공유 패키지 해석을 검증했다.


### v2 M1 · 인증 + 앱 셸 (iOS)

- [x] `min_ios_app_version = 0.1.0` 마이그레이션과 anon 읽기·쓰기 거부 pgTAP (SET-05)
- [x] `fetchMinAppVersion(client, key)` 플랫폼 키 명시 및 데스크톱 호출부 회귀 검증
- [x] 기존 인증 함수 재사용, SecureStore 클라이언트 및 AppState 자동 갱신 시작·정지 (AUTH-01/02)
- [x] 이메일 → 6자리 자동완성·자동 제출, 이메일별 60초 재전송 제한, 심사 계정 분기 (AUTH-07/08)
- [x] GestureHandler·SafeArea·Query·토스트 Provider, 버전 → 세션 게이트·스플래시·오늘 자리
- [x] 시스템 라이트/다크 토큰, 번들 Pretendard, KeyboardAvoidingView + ScrollView (MOB-04/05)
- [x] 카탈로그 인증·오류 문구와 시간대 동기화 (SET-06, G2)
- [x] 서버 → Query 취소/정리 → SecureStore 인증 키 정리, 네트워크 실패 로컬 로그아웃 (AUTH-03)
- [x] 단위·RN Web 화면 테스트, 전체 필수 검사·DB 검사·iOS Hermes 번들
- [x] 로컬 시뮬레이터 새 이메일 → Mailpit 코드 → 오늘 → 완전 종료/재실행 유지 → 로그아웃
- [ ] TestFlight/dev client 실기기 가입·Keychain 재실행·토큰 만료 후 복귀·한국어 키보드/safe area 확인

**검증 및 구현 결정 (2026-10-09)**

- 공유 API 변경은 지시서가 명시한 `app-config.ts`와 테스트뿐이다. 인증 함수·client·core는 변경하지 않았다. `packages/api` 수정 중단 규칙은 명시된 최소 버전 인자 변경 이외의 변경에 적용했다.
- `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과: core 156 + i18n 5 + api 80 + desktop 112 + mobile 38 = 391검사. `pnpm db:reset`·`pnpm db:test`(145검사)·`pnpm db:types` 통과, 생성 타입 변경 없음. 로컬 Supabase security advisor 경고 없음.
- iOS Hermes export 통과(1,711모듈·4.5MB 번들, Pretendard 정적 4굵기 약 6.3MB 에셋 포함; 설치 파일 크기는 EAS 빌드에서 확인 필요). Simulator iPhone 17 Pro / iOS 26.4.1 / Expo Go에서 실제 로컬 OTP·완전 종료/재실행 세션 유지·로그아웃 확인. Metro localhost의 IPv6 바인딩은 `NODE_OPTIONS=--dns-result-order=ipv4first`로 해결했다.
- 화면 자동 테스트는 기존 Vitest에 RN Web + Testing Library를 사용한다. React Native의 Flow 변환·네이티브 모듈은 Metro 환경이 필요하여 별도 Jest/RNTL 환경을 도입하지 않았다. 자동 테스트는 네이티브 키보드·자동완성 제안·Keychain·실제 스플래시/터치 크기를 대신 검증하지 않는다.
- `expo-font`는 로컬 Pretendard 로드, 개발 의존성 `@testing-library/react`·`jsdom`은 화면 상호작용 검증을 위해 추가했다. 인증·상태 관리 라이브러리는 추가하지 않았다.
- Expo Router가 `src/app`을 우선 라우트로 탐색하므로 셸 구현은 `src/shell`에 두고 라우트/Provider는 기존 `app/`에 유지했다. 모바일 화면의 16px 본문·52pt 입력·12/14 모서리는 `mobile-screens.md` 값을 우선했다. 시안의 제목은 문서/데스크톱 문구와 달라 문서대로 구현했다. 실제 Simulator 라이트/다크 스냅샷에서 색과 글꼴 굵기를 확인했다.
- 기존 AGENTS의 macOS MVP·모바일 제외 요약보다 `docs/` v2 및 M1 지시서의 iOS 범위를 우선했다. iOS에서 Variable 폰트를 단일 별칭으로 로드하면 600/700 굵기가 적용되지 않아 동일 Pretendard의 400/500/600/700 정적 파일을 번들로 로드한다. 글꼴 종류·크기·굵기 값은 그대로이며 데스크톱 Variable 폰트는 유지한다. 그 외 제품/DB 설계 변경 제안 없음. 로컬 디자인 PNG 제외 `.gitignore` 변경을 유지하며 생성된 `.impeccable` 캐시만 포맷 검사에서 제외했다.


### v2 M2a · 오늘 화면 + 빠른 추가 (iOS)

- [x] Zustand 선택 날짜·오늘·직전 추가 목표, 자정/DST·포그라운드 복귀 갱신 (MOB-02)
- [x] CI 시간대 데이터 차이 대응: 실제 DST 전환이 있었던 2025년 Vancouver 날짜로 23/25시간 자정 테스트 고정 (MOB-02)
- [x] 프로필 주 시작 요일·7칸 스트립·주 이동·빈/남음/완료 도장·월 경계 두 기존 캐시 합치기 (CAL-02/05/07, MOB-02)
- [x] `buildDay` 기반 목표별 SectionList·실제 표시 항목 요약·보관 목표 과거 표시 (TODO-09, GOAL-05)
- [x] 행별 독립 낙관적 체크·겹치는 월 캐시 패치·실패 롤백/토스트·44pt 터치 영역 (TODO-02, MOB-04)
- [x] 48pt + safe area 고정 추가 바·목표 선택·클라이언트 UUID·제목 검증·연속 입력·고유 정렬 키 (TODO-01, MOB-03)
- [x] KeyboardAvoidingView·추가 시트/버튼 키보드 회피·미저장 닫기 확인·Modal 토스트 포털·모션 감소 대응 (MOB-05, NFR-12)
- [x] 전체 문구 카탈로그·할 일 제목 조사 헬퍼 (SET-06)
- [x] 단위·실제 RNTL 컴포넌트 테스트 및 필수 4종 검사·iOS Hermes export
- [x] Simulator 날짜 선택 → 3개 추가 → 체크 → 같은 로컬 계정의 맥 브라우저 목록/완료 상태 확인
- [x] Simulator 한국어 소프트웨어 키보드 위 입력·추가 버튼 및 라이트/다크 확인
- [ ] 실기기 30개 스크롤·100ms 체크 체감·한국어 하드웨어 Enter 조합·Dynamic Type·홈 인디케이터 확인

**구현·검증 기록 (2026-10-10)**

- 목표 그룹을 섹션으로 유지하고 긴 목록에서 보이는 행을 가상화하기 위해 `SectionList`를 선택했다. 루틴/로그는 빈 배열이며 M2b 줄 제스처·메뉴, M3 월간/날짜 선택·가져오기, M4 루틴, M5 설정·netinfo·캐시 영속화는 구현하지 않았다.
- 고정 바 높이는 `48 + max(insets.bottom, 34)`이고, 목록 `paddingBottom`은 그 높이 + 기존 16pt 토큰이다. 바가 실제 화면 하단을 담당하도록 인증 뒤 AppGate SafeAreaView의 아래 inset은 중복 적용하지 않는다. 체크는 24px 글리프 안에 44×44pt 터치 영역을 두며 생성/체크 중인 해당 ID만 잠근다.
- 시트 전체를 iOS `KeyboardAvoidingView(padding)` 안에 두고, 내부 ScrollView와 `keyboardShouldPersistTaps=always`로 추가 버튼을 키보드 위에 유지한다. `submitBehavior=submit`으로 연속 입력 때 포커스를 보존하며, 새 키는 렌더 배열 대신 최신 낙관적 월 캐시에서 구한다. 시트를 요청 중 닫아도 실패 토스트/롤백과 성공한 마지막 목표 기억이 실행된다.
- core/api 소스·테스트와 DB 스키마는 변경하지 않았다. 모바일에서 기존 Query 키/프로필 키만 사용하며 서버 데이터를 Zustand로 복사하지 않는다. API의 `monthKeysContaining` 기반 캐시 패치를 그대로 재사용한다.
- 필수 검사 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과: core 156 + i18n 5 + api 80 + desktop 112 + mobile Vitest 49/RNTL 7 = 409검사. `expo export --platform ios` 통과(1,728모듈, Hermes 약 4.5MB). 스키마 변경 없음으로 `db:reset`·`db:test`·`db:types`는 미실행했다. 로컬 테스트 데이터 생성·체크·임시 항목 소프트 삭제만 수행했다.
- 런타임 의존성: 지시서가 지정한 `zustand`(UI 상태), `expo-crypto`(Hermes/iOS 클라이언트 `crypto.randomUUID()`). 테스트 의존성: `@testing-library/react-native`, `jest`, `jest-expo`, `@react-native/jest-preset`, `react-test-renderer`, Jest/renderer 타입. 기존 Vitest/RN Web 검사는 유지하고 네이티브 컴포넌트 검사만 Expo Jest 프리셋으로 별도 실행한다. React Query 테스트 캐시의 gcTime을 Infinity로 설정해 테스트 종료를 지연시키는 타이머도 제거했다.
- 테스트가 대신하지 못하는 부분: 실제 프레임률·응답 시간, 긴 목록 실기기 성능, Dynamic Type, 모든 기기 safe area, 실제 OS 키보드 조합 이벤트. iPhone 17 Pro / iOS 26.4.1 / Expo Go에서 3개 연속 추가·체크·날짜 이동·한국어 소프트웨어 키보드와 라이트/다크를 확인했고, 맥 로컬 브라우저에 같은 계정으로 로그인해 세 항목/완료 상태가 일치했다. 한국어 소프트웨어 [완료]는 UIKit이 글자를 확정하며 추가하는 것을 확인했다.
- 문서 차이/결정이 필요한 사항: RN iOS `onSubmitEditing`은 `isComposing`을 제공하지 않는다. 전달되는 조합 플래그/229는 차단하고 iOS는 UIKit 제출 이벤트를 사용하지만, **한국어 하드웨어 Enter의 조합 중 제출 차단은 미보장**이며 실기기 검증 또는 별도 네이티브 입력 지원 결정이 필요하다. 이를 휴리스틱으로 추정하거나 RN을 패치하지 않았다. M1 로그아웃은 M5 설정 진입 전까지 목록 끝에 유지한다. 기존 AGENTS의 모바일 제외 요약보다 docs의 v2/M2a 범위를 우선했다. 토큰은 기존 공통/모바일 문서 값을 사용했다.

---

### v2 M2b · 제스처 · 줄 메뉴 · 실행 취소 (iOS)

- [x] 공통 `SwipeableRow` · 순수 거리 판정 · 오른쪽 완료/취소 · 왼쪽 내일로/삭제 (TODO-02/04/05, MOB-01)
- [x] 열린 행 하나 유지 · 수평 활성화/수직 실패 · Native 목록 제스처 동시 관계 · 행별 쓰기 잠금
- [x] 400ms 길게 누르기 · 축소 모션 대응 · Light 햅틱 한 번 · 해제 후 메뉴 (MOB-04)
- [x] 목표/제목 머리말 · 56pt 메뉴/20pt 글리프 · outlined 취소 · 핸들 아래 밀기 닫기
- [x] 메뉴와 VoiceOver actions에 완료/취소·이름 수정·내일로·삭제 제공, 동작 목록 공용화 (MOB-01)
- [x] 별도 이름 수정 시트 · 제목 정규화 · 전달된 IME 조합 플래그 제출 차단 · 실패 시 입력 보존 (TODO-03)
- [x] 기존 API 훅으로 낙관적 반영/롤백 · 내일 목표 맨 아래 이동 · 겹치는 월 캐시 갱신 재사용
- [x] 5초 개별 실행 취소 큐 · 행 언마운트 뒤 소프트 삭제 복원 · 복원 실패 재시도 · 고정 바/키보드 위 토스트 (TODO-04)
- [x] 임계값/메뉴/큐 단위 검사 · 네이티브 gesture callback/메뉴/실패/연속 3복원 회귀 검사
- [x] CI의 루트 `test:coverage`에 모바일 Vitest + Jest/RNTL 포함 (커버리지 수집은 Vitest만)
- [x] 모바일 `@babel/runtime` 직접 의존성 · frozen lockfile 설치 · 캐시 없는 네이티브 검사
- [x] `swipe` 값으로 방향 분리 · leading 단일 계약 · 선언 순서 변경/leading 누락·중복 회귀 검사 (MOB-01)
- [x] Simulator 길게 누르기 메뉴 · 이름 수정 · 내일로/이동 취소 · 삭제 · 라이트/다크 메뉴 확인
- [ ] Simulator 실제 오른쪽 밀기 완료/취소 · 왼쪽 밀기 내일로/삭제 · 삭제 직후 실행 취소 확인
- [ ] 실기기 밀기/햅틱 감각 · 긴 목록 세로 스크롤 · VoiceOver 로터 · Dynamic Type · 양 테마 밀기 칸 대비 · 연속 3삭제/복원

**구현·검증 기록 (2026-10-10)**

- 전체 실행은 행 너비의 65%, 수평 활성화 12pt, 활성화 전 수직 8pt 초과 시 실패다. 속도만으로 삭제하지 않아 빠른 짧은 제스처의 오작동을 줄인다. 왼쪽 72pt × 2칸을 드러낸 중간 거리(144pt 이상, 65% 미만)는 버튼을 누를 수 있도록 유지하고 짧은 제스처는 돌아온다. 다른 행을 시작하거나 해당 행의 쓰기가 진행되면 열린 칸·접근성 상태를 함께 닫는다. `Gesture.Native()` 목록과 동시 관계를 선언하고 `Gesture.Race(pan, longPress)`로 길게 누르기/밀기를 구분한다. 최종 native translation으로 빠른 밀기도 판정한다.
- 메뉴에도 완료/완료 취소를 넣어 MOB-01의 핵심 규칙을 만족한다. 이름 수정·내일로·삭제만 적힌 항목 목록보다 모든 밀기 동작의 메뉴 제공을 우선했다. 루틴/목표 제스처, 날짜 선택, 월간 펼침, 가져오기, 설정은 후속 단계로 유지한다.
- 복원 작업은 화면 Provider의 큐에 보존하고 각각 5초 만료한다. 요청 중 항목은 보존하며 실패하면 롤백·오류 토스트·재시도 버튼을 유지한다. 완료/이동의 이전 취소는 이후 삭제한 행을 복원하지 않고 실패로 알린다. 삭제 복원만 `deletedAt: null`을 쓴다. 서버 데이터는 Query 캐시에만 있고 core/api/DB는 변경하지 않았다.
- 지시서의 `segBg`·`toastBg`·`toastInk` 별칭은 기존 side/ink/bg 역할로 해석했다. 삭제 칸의 흰 글자 대비를 위해 두 테마 모두 기존 채움 danger를 사용한다. 문서에 수치가 없던 "살짝 커짐"은 1.02로 보수적으로 해석해 `docs/design/tokens.md`에 기록했으며 실기기 확인이 필요하다. 실행 취소 글자는 기존 데스크톱 토스트처럼 반전된 글자색을 사용했다. 와이어프레임의 날짜 선택/루틴 건너뛰기는 구현하지 않았다.
- 추가 의존성은 지시서가 지정한 `expo-haptics ~57.0.3` 하나다. Gesture Handler/Reanimated/Worklets는 기존 설치를 재사용하며 Jest에는 공식 제스처/애니메이션 mock을 연결했다.
- 필수 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과: core 156 + i18n 5 + api 80 + desktop 112 + mobile Vitest 60/RNTL 20 = 433검사. `pnpm --filter @nodii/mobile exec expo export --platform ios`도 통과(1,737모듈, Hermes 약 4.6MB). DB 변경 없음으로 `pnpm db:reset`·`pnpm db:test`·`pnpm db:types`는 미실행했다. 별도 검토에서 이전 완료 취소의 삭제 행 재등장과 잠금 뒤 숨은 동작 버튼의 접근성 잔류를 발견해 수정했고, 두 회귀 테스트로 확인했다. RN Web의 Keyboard API 차이도 보완해 미리보기 검사를 유지했다.
- 자동 CUA 드래그를 여러 번 시도했으나 시뮬레이터에서 반응을 확정하지 못했다. 네이티브 callback 검사가 통과해도 실제 인식·스크롤 충돌·햅틱 세기·VoiceOver 로터를 입증하지 못하므로 위 수동 항목은 미완료로 남긴다. 메뉴 경로의 이름 수정/내일 이동/이동 취소/삭제, 길게 누르기와 라이트/다크 메뉴는 실제 Expo Go에서 확인했다. 연속 3삭제/복원과 실패 경로는 RNTL에서 확인했다. 한국어 하드웨어 Enter 조합 중 제출 차단은 M2a와 동일하게 미보장이다.

**CI·의존성·방향 분리 후속 (2026-10-11)**

- 기존 `.github/workflows/ci.yml`은 루트 `pnpm test:coverage` → `pnpm -r test:coverage`를 실행했으나 모바일 스크립트가 Vitest만 실행해 M2a/M2b RNTL이 CI 경로에서 제외됐다. 모바일 스크립트를 `vitest run --coverage && pnpm test:native`로 바꾸고 CI 단계 이름에 두 실행기를 명시했다. Jest 커버리지는 추가하지 않았다.
- `@babel/runtime ^7.29.7`을 모바일 런타임 의존성으로 선언하고 기존 lockfile의 7.29.7을 직접 연결했다. 수정 전 현재 환경의 캐시된 Jest 검사는 통과했지만 모바일 기준 `require.resolve`는 `interopRequireDefault`/`interopRequireWildcard` 모두 실패했다. 수정 후 두 helper 해석 및 `pnpm install --frozen-lockfile`, `pnpm --filter @nodii/mobile test:native --no-cache`(2스위트·20검사)가 통과했다.
- **M3 후속 정정:** 루트·desktop·core·api·i18n에 Babel runtime 해석이 필요 없다고 판단한 것은 잘못이었다. 모바일 Jest가 core/api/i18n 소스도 변환하므로 헬퍼는 변환 파일 위치에서 해석되어야 한다. 당시 pnpm 실행 래퍼 경로의 통과만으로 이를 보장하지 못했다. M3 후속에서 root 개발 의존성과 NODE_PATH를 비운 파일 위치별 해석 검사를 추가했다.
- `TodoRow`는 배열 인덱스 대신 `splitSwipeActions`에서 `swipe === 'leading'/'trailing'`으로 나눈 결과를 사용한다. `SwipeableRow` 계약에 따라 leading은 정확히 하나여야 하며 0개·복수이면 구성 오류를 던진다. 첫 동작을 임의 선택하지 않고 테스트가 선언 오류를 발견하게 한다. 같은 방향의 버튼 순서는 선언 순서를 유지한다. 순서 변경·누락·중복 회귀 검사 3개를 추가했다.
- 필수 검사 첫 실행에서 기존 `AppGate` 검사 하나가 업데이트 화면 DOM은 표시됐지만 스플래시 종료 effect는 아직 실행되지 않아 실패했다. 스플래시 종료 호출을 `waitFor`로 기다리도록 보완했고 앱 동작이나 시간 제한은 변경하지 않았다.
- 수정 후 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 모두 통과: core 156 + i18n 5 + api 80 + desktop 112 + mobile Vitest 63/RNTL 20 = 436검사. CI와 같은 루트 `pnpm test:coverage`도 436검사 통과했고 로그에서 모바일 `vitest run --coverage` 63개 뒤 `jest --runInBand`의 `Today.native.test.tsx`·`SwipeableRow.native.test.tsx` 2스위트·20개 실행을 확인했다. 커버리지는 Vitest만 수집한다. 로컬 명령 검증이며 수정된 브랜치의 GitHub Actions 실행은 미실행이다. DB 변경 없음으로 DB reset/test/types는 미실행했다. 기존 실기기/VoiceOver 확인 항목은 그대로 남긴다.
- 이후 제공받은 GitHub Actions 로그에서는 lint·format·typecheck와 모바일 Vitest 63/RNTL 20이 실제 통과했다. 실패는 데스크톱 `RoutineEditor.test.tsx`의 완료/건너뛰기/실행 취소 초기 버튼 조회와 서로 다른 루틴 연속 체크 2검사였다. 전체 화면의 캘린더까지 반복 조회하던 역할 검사를 하루 목록 region의 `within`으로 한정했다(ROUT-06/07). 임시 진단에서 초기 todos 조회를 850ms 지연하면 기존 검사는 같은 버튼 조회 오류로 실패하고 수정된 검사는 통과했으며 진단 파일은 제거했다. 접근성 역할·이름·클릭 경로·검증 조건·기본 1초 대기/5초 테스트 제한은 유지했다. 제품 코드·의존성·CI 설정 변경은 없다.


### v2 · M3 · 월간 펼침 · 날짜 옮기기 · 하루 메뉴

- [x] 42칸/64pt 월간 격자 · 주간과 공용 도장/날짜 알약 · 인접 월 할 일 prefetch (CAL-01/03/04, MOB-02)
- [x] UI 스토어의 펼침/표시 월 · 날짜 선택 시 보기 유지(2026-10-28 사용자 결정으로 초기 M3의 자동 접기 대체) · 선택한 날 제목 고정/목록만 스크롤
- [x] 공용 날짜 시트 · 오늘/내일/다음 주 즉시 선택 · 같은 날짜는 쓰지 않고 닫기
- [x] 밀기/메뉴/VoiceOver 공용 `move` 선언 · 목적 날짜 토스트 · 원래 날짜/키 실행 취소 (TODO-05, MOB-01)
- [x] 추가 시트의 날짜 줄도 같은 시트 사용 · 목적 월 조회 뒤 맨 아래에 추가 (MOB-03/05)
- [x] 날짜 제목 오른쪽 하루 메뉴 · 세 항목 순서/비활성 이유 · 개수 삭제 확인 (TODO-10/11/12)
- [x] 기존 가져오기/묶음 이동/삭제 훅 · 날짜별 준비/쓰기 잠금 · 모든 겹치는 월 캐시 패치
- [x] 묶음 실행 취소 · 원래 날짜별 가져오기 복원 · 실패한 날짜 그룹만 재시도
- [x] 월/주 도장 일치 · 날짜 계산 · 메뉴 판정 · 밀기=메뉴 계약 · RNTL 두 달 패치/복원/실패/다른 날짜 조작 검사
- [x] 필수 4종 · CI 동일 루트 coverage(Jest/RNTL 포함) · iOS Hermes export 통과
- [ ] Simulator 완료 흐름: 펼침 → 지난 날짜 → 밀기 옮기기 → 다음 달 → 실행 취소 → 오늘 → 가져오기
- [ ] 실기기: 월/줄 밀기 분리 · 64pt 터치 · VoiceOver · Dynamic Type · 라이트/다크 대비 · 묶음 전체 복원

**구현·검증 기록 (2026-10-11)**

- `WeekStrip`과 `MonthGrid`가 `DayCell`을 공유하고 집계도 기존 `weekSummary` → `core.summarizeMonth`를 함께 사용한다. 월 격자는 `monthGridRange` 기준 42칸이다. `DatePickSheet` 안에서도 같은 `MonthGrid`를 사용하며, 줄 밀기·줄 메뉴·VoiceOver는 `TodoRow`의 같은 시트 상태로 연결되고 추가 시트와 하루 메뉴도 같은 날짜 시트를 사용한다. 새 쿼리 키/RPC/DB 변경은 없다.
- 준비 중에는 원래 날짜의 전체 목록·추가만 잠근다. 이동된 행이 목적 날짜에서 보이면 해당 묶음 요청이 끝날 때까지 그 행만 잠그고 기존 목적 날짜 행은 조작할 수 있다. 다른 날짜의 묶음/행 쓰기는 계속 가능하다. 같은 날짜의 행 쓰기가 진행 중이면 하루 메뉴의 묶음 동작을 비활성으로 두어 스냅샷 충돌을 막는다. 날짜별 잠금은 화면 훅에만 있고 서버 행은 Query 캐시에만 둔다.
- `useMoveTodo`/`useBulkMoveTodos`/`useImportOverdue`/`useBulkDeleteTodos`의 기존 `beginTodoMove`·`commitTodoMove`를 사용한다. API의 `cachedTodoKeys`가 `monthKeysContaining`으로 원래 날짜/목적 날짜를 포함하는 **모든 캐시된 42칸 월 범위**를 찾는다. RNTL에서 9월/10월의 10월 1일을 11월 1일로 이동해 10월/11월 반영과 9월 제거, 실행 취소 후 원래 날짜·정렬 키 복원을 확인했다.
- 가져오기는 `planOverdueMove`로 최근 7일 활성 목표 미완료만 각 목표 아래로 붙인다. 완료/보관/범위 밖 항목은 제외한다. 묶음 이동·삭제는 목록의 미완료 **할 일**만 대상으로 한다. 루틴 전개는 M4이므로 이번 RNTL은 루틴 캐시를 건드리지 않는 것까지 검증하며 실제 루틴 표시와 함께하는 흐름은 검증하지 않았다.
- 기존 RPC가 목적 날짜 하나를 받으므로 가져오기 실행 취소는 원래 날짜별 요청이다. 성공한 그룹은 기록해 복원 실패 뒤 재시도에서 제외한다. 기존 삭제/복원 repository의 200개 단위 요청은 그대로이며, 200개 초과 요청 중 일부 성공/실패의 서버 통합 검사는 이번에 추가하지 않았다.
- M2b의 밀기=메뉴 검사는 계약과 방향/순서/leading 누락·중복 검증을 유지하고 예상 ID만 `tomorrow` → `move`로 바꿨다. 이는 M3에서 내일 즉시 이동을 날짜 선택으로 바꾸라는 요구 때문이다. 메뉴 라벨은 "날짜 옮기기", 밀기/VoiceOver 라벨은 "옮기기"이며 같은 선언의 ID를 읽는다.
- 와이어프레임은 5주만 있지만 지시서의 6주/42칸을 우선했다. `MobileToday`의 오래된 가져오기 배너 글 스펙도 이번 지시서/요구사항 TODO-10~12에 따라 하루 메뉴로 해석했다. 64pt는 이미 명시된 모바일 칸 높이를 `metrics.height.calendarCell`로 이름 붙였고 새 디자인 값/의존성은 추가하지 않았다.
- **이전 검증 기록 정정:** 기존의 "전체 458검사/RNTL 35검사 통과"라는 무조건적인 기록은 철회한다. 후속 시작 때 지정 pnpm의 기본/캐시 없는 스크립트 실행은 `3 passed, 35 passed`였지만, 실행 래퍼를 거치지 않고 `pnpm --filter @nodii/mobile exec node node_modules/jest/bin/jest.js --runInBand --no-cache`로 실행하면 `Today`(api/client.ts)·`MonthGrid`(core/day.ts)가 Babel 헬퍼 해석에서 실행 전 실패했다. 실제 실패 출력은 **2 failed, 1 passed, 3 total / 5 passed, 5 total**이다. 스크립트 통과와 모든 환경의 헬퍼 해석을 구별하지 않은 것이 문제였다.
- **후속 실제 출력:** `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`를 순서대로 실행해 모두 통과했다. lint·format은 개수를 출력하지 않으며 typecheck는 `Scope: 5 of 6 workspace projects`와 각 패키지 `Done`을 출력한다. `pnpm test`의 검사 수는 core **156**, i18n **5**, api **80**, desktop **112**, mobile Vitest **80**, Jest/RNTL **3스위트·43개**다. 합계를 명령 출력의 숫자로 오인하지 않도록 별도 합산 값은 적지 않는다.
- CI와 같은 `pnpm test:coverage`도 실행해 통과했다. 로그의 실제 검사 수는 core 156·i18n 5·api 80·desktop 112·mobile Vitest 80, Jest/RNTL `3 passed, 43 passed`다. 최종 Node 직접 실행의 `--no-cache` 검사도 `3 passed, 43 passed`다. GitHub Actions 원격 실행은 미실행이고 Jest 커버리지는 수집하지 않는다. 기존 RN reduced-motion/가상 목록 타이머의 `act` 경고는 남아 있지만 이번 검사 실패나 실행 전 실패는 없다.
- Babel 수정 직후 네이티브 스크립트와 Node 직접 실행 모두 `3 passed, 35 passed`를 확인했고, 오류 원인 회귀 검사 8개를 추가한 뒤 `pnpm --filter @nodii/mobile test:native` 출력은 `3 passed, 43 passed`다. 여섯 워크스페이스의 두 Babel 헬퍼를 변환 파일 위치에서 해석하는 검사도 추가했으며 자식 Node 프로세스의 `NODE_PATH`를 비워 실행 래퍼에 의한 우연한 통과를 막는다.
- `@babel/runtime ^7.29.7`을 root **devDependencies**에 명시하고 기존 lockfile의 7.29.7 snapshot을 재사용했다. `pnpm install --frozen-lockfile --offline --store-dir /Users/anderpudding/Library/pnpm/store/v10` 통과. 각 워크스페이스가 root의 헬퍼를 해석하므로 core에 런타임 의존성은 추가하지 않았고 모바일의 기존 런타임 선언도 유지했다.
- `moveTo`·`importOverdue`·`deleteTodos`는 로컬 `DayActionGuardError`와 요청 시작 여부로 안내를 분리한다. `day_busy`는 "다른 저장이 끝난 뒤 다시 선택해 주세요.", `todos_changed`는 "할 일이 바뀌었어요. 목록을 확인하고 다시 선택해 주세요.", 요청 전 준비 실패는 "할 일을 준비하지 못했어요 · 다시 시도", 실제 저장 요청 실패는 기존 `todo.save.failed`다. 모두 카탈로그를 거친다. 데이터 변경 안내에는 "다시 시도"가 없으며 세 동작의 사전 조건 실패에서 서버 요청 없이 잠금을 풀고 최신 캐시를 보존하는 검사를 추가했다.
- 초기 M3 iOS Hermes export 통과(약 4.6MB 번들). 이번 후속은 번들 재검증을 하지 않았고 DB 변경이 없어 DB reset/test/types도 미실행했다. 후속에서 root Babel 개발 의존성만 추가했다. 수정한 것은 모바일 UI/카탈로그/검사/진행 문서이며 루틴/Realtime/오프라인/설정/목표 관리/캘린더 드래그는 후속 단계에 남겼다.
- 초기 M3의 실행 환경 기록: 지정 pnpm 10.28.0은 기존 `/private/tmp/nodii-ci-tools/pnpm` 경로로 실행했다. Homebrew pnpm 12의 버전 자동 선택은 네트워크 서명 검증에서 실패했고, offline 설치 시도는 TTY 없이 모듈 폴더를 지울 수 없어 중단됐다. 의존성/lockfile 변경 없이 기존 지정 버전으로 검증했다.
- Simulator 기기를 부팅해 확인했지만 현재 Xcode 경로에 Simulator.app이 없고 해당 기기에 Expo Go도 없어 UI 흐름을 실행하지 못했다. Metro는 종료하고 검증용 기기도 종료했다. 실제 밀기 인식/네이티브 시트 전환/키보드 복귀/테마 대비는 위 수동 항목으로 남긴다. RNTL의 responder callback 검사는 실기기 제스처를 입증하지 않는다.


**M3 CI 하루 목록 시간 초과 후속 (2026-10-12, TODO-01)**

- 첨부 Actions 로그의 실패는 lint가 아니라 desktop `test:coverage`의 "추가 요청 완료 전에 표시하고 연속 입력·정렬 키·IME·Esc를 지원한다" 검사에서 발생한 기본 5초 시간 초과다. 로컬의 수정 전 단독 coverage 검사는 통과해 CI의 시간 초과 자체는 재현하지 못했다.
- 해당 검사에서 입력·새 항목 역할 조회를 목표별 하루 목록 region의 `within`으로 한정하고, Esc 포커스 복원은 처음 누른 추가 버튼 객체로 확인한다. 전체 화면의 42칸 캘린더까지 반복 접근성/스타일 계산을 하던 비용을 제거했다. 같은 접근성 역할·이름·타이핑·서버 응답 gate·연속 입력·정렬 키·ID·IME·입력 비움·Esc 조건과 기본 대기/5초 제한을 유지했다. 제품 코드나 CI 설정은 바꾸지 않았다.
- 임시 진단에서 `window.getComputedStyle` 호출 수는 302 → 103회, 검사 본문 시간은 909 → 355ms였다. 진단용 복제 파일은 제거했다. 두 결과는 같은 로컬 환경의 단일 측정이며 CI 속도나 실패 지점을 입증하지 않는다.
- 필수 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`를 순서대로 실행하고 CI와 같은 루트 `pnpm test:coverage`도 실행해 모두 통과했다. 두 테스트 명령의 출력 검사 수는 core 156·i18n 5·api 80·desktop 112·mobile Vitest 80, Jest/RNTL 3스위트·43개다. 새 의존성·DB 변경 없음으로 DB 검증은 미실행이며 새 수동 UI 확인 항목은 없다. 원격 Actions 재확인은 필요하다.

---

### v2 · M4 · 루틴

- [x] 실제 루틴·월별 로그 구독 → `buildDay` 혼합 목록·`summarizeMonth` 주/월/날짜 시트 도장 집계 (ROUT-05/06)
- [x] 공용 체크·제목 렌더러로 할 일과 같은 모양 · 루틴별 쓰기 잠금 · 실패 롤백/토스트
- [x] 할 일·루틴 두 동작 선언의 밀기=메뉴 계약 · 루틴 건너뛰기/5초 실행 취소 · 하루 메뉴의 할 일만 처리 회귀 검사 (ROUT-07, TODO-04, MOB-01)
- [x] 오늘 목록 하단 임시 [루틴 관리] · 목표별 진행/종료 목록 · 왼쪽 종료 밀기/줄 메뉴 · 고정 [루틴 만들기] (ROUT-10)
- [x] 만들기/편집 시트 · core 규칙/제목 검증 · 간격/요일/월 날짜 · M3 날짜 시트 재사용 · 말일 안내 (ROUT-01~04)
- [x] 규칙 변경/과거 시작일만 범위 선택 · 오늘부터 기본 · 두 14칸 미리보기/범례 · 기존 split RPC · 과거 기록 유지 (ROUT-08)
- [x] 종료/전체 삭제 결과 설명 · 기존 종료/삭제 훅 · 분할 후 종료일 부분 실패는 새 행의 종료일만 재시도 (ROUT-09)
- [x] 필수 lint/format:check/typecheck/test · 별도 test:native 실제 출력 확인 · iOS Hermes export
- [x] 루틴 토스트의 받침/비한글 조사 통일 · 관리 줄 동작 선언과 명시적 leading 없음 계약 회귀 검사 (ROUT-05/07/10, MOB-01)
- [ ] Simulator: Mac 루틴 → 같은 날짜 표시 → 완료 → 건너뛰기/실행 취소 → 오늘부터 규칙 적용 → 과거 보존 → 종료
- [ ] 실기기: 루틴 10개 이상 스크롤/연속 체크 · 할 일과 같은 모양 · 작은 화면 미니 캘린더 · VoiceOver/Dynamic Type/키보드/safe area/라이트·다크
- [ ] Mac↔iPhone 실제 Supabase 데이터의 규칙·기록 일치 확인

**구현·검증 기록 (2026-10-12)**

- `todoActions`(완료/이름/이동/삭제)와 `routineActions`(완료/건너뛰기/편집/그만두기)를 분리했다. 양쪽 모두 같은 `splitSwipeActions`와 메뉴/VoiceOver 선언을 사용하며 각각 계약을 검사한다. 관리 줄은 날짜별 완료가 없어 왼쪽 종료만 열고 메뉴에서도 같은 종료 선택을 제공한다. `SwipeableRow`의 leading 생략은 관리 줄에만 적용하며 하루 줄의 leading 1개 계약은 유지한다.
- 루틴 관리의 임시 진입점은 오늘 화면의 목록 하단 [루틴 관리]다. M5에서 설정으로 옮긴다. 서버 데이터는 Query 캐시만 사용하고 화면 상태만 React에 둔다. 반복 전개/검증/RPC/캐시 롤백은 기존 core·api를 사용했으며 해당 패키지와 DB를 변경하지 않았다. 새 의존성 없음.
- 범위 판정은 기존 core의 **수정 전 시작일** 기준이다. 과거 루틴의 시작일을 오늘 이후로 옮겨도 과거 표시가 바뀌므로 범위를 묻는다. 종료된 루틴 또는 과거 종료일 초안은 기존 RPC가 오늘 분할을 거부하므로 오늘부터 적용을 비활성화하고 모두 적용을 안내한다. 설계서 변경은 하지 않았다. 건너뛴 줄은 core 규칙대로 숨겨지고 5초 토스트에서 복원한다.
- 미니 캘린더는 이번 주+다음 주 로그를 기존 월 옵션으로 읽고 `occursOn`/`buildDay`를 사용한다. 미래 완료 기록, 목표 보관일의 프로필 시간대, 기존/새 목표의 표시도 함께 유지한다. 제목·목표·종료일만 바꿀 때는 범위를 묻지 않는다. 다음 5회 미리보기는 없다.
- `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 모두 통과. 최종 실제 출력은 core **156**, i18n **5**, api **80**, desktop **112**, mobile Vitest **18파일·91개**, Jest/RNTL **5스위트·63개**다. 별도 `pnpm --filter @nodii/mobile test:native`도 **5 passed, 63 passed**를 확인했다. 출력된 스위트는 `Today.native.test.tsx`, `RoutineEditor.native.test.tsx`, `RoutineRow.native.test.tsx`, `SwipeableRow.native.test.tsx`, `MonthGrid.native.test.tsx`다. 기존 reduced-motion/가상 목록의 `act` 경고는 남아 있으나 검사 실패는 없다.
- `EXPO_OFFLINE=1 EXPO_NO_DOTENV=1 pnpm --filter @nodii/mobile exec expo export --platform ios --output-dir /private/tmp/nodii-m4-ios-final` 통과(Hermes 번들 **4.7MB**). 번들 생성이며 설치/실행 검증은 아니다. DB 변경 없음으로 `db:reset`/`db:test`/`db:types`는 미실행했다. 원격 Actions와 별도 coverage는 이번에 실행하지 않았다.
- 390pt/320pt 고정 데이터 웹 프리뷰에서 관리/편집/범위 시트 배치를 확인하고 임시 route·Metro를 제거했다. 웹에는 기존 SecureStore 미지원 오류가 있어 이 확인은 인증·실제 저장 흐름을 입증하지 않는다. 현재 Xcode 개발자 경로에 Simulator.app이 없고 부팅된 기기도 없어 네이티브 완료 흐름은 미실행이다. 실제 제스처/햅틱/키보드 복귀/테마 대비/기기 간 동기화·DB 통합은 위 수동 확인 항목으로 남긴다.

**M4 토스트·관리 동작 선언 후속 (2026-10-12, ROUT-05/07/10, MOB-01)**

- `routineToastMessage`가 할 일과 같은 `withParticle(title, '을/를').slice(title.length)`를 사용한다. 완료는 "'러닝 5km'를 완료했어요", 건너뛰기는 "'운동'을 오늘은 건너뛰었어요", 건너뛰기 취소는 "'운동'을 다시 하기로 했어요"로 안내한다. 받침 있음/없음/비한글 끝과 완료 취소 문구를 단위 검사 10개로 확인하고 실제 완료·건너뛰기 네이티브 검사에서도 조사 포함 문장을 단언했다.
- `routineManagementActions`는 편집(`swipe: null`)과 그만두기(`swipe: trailing`)를 선언한다. 관리 줄의 밀기·메뉴·VoiceOver가 모두 이 선언을 읽고 `splitSwipeActions(..., 'none')`으로 방향을 분리한다. 기본 모드는 기존대로 leading이 정확히 1개여야 하고, 명시적인 `none` 모드는 정확히 0개여야 한다. 잘못된 leading 선언을 조용히 숨기지 않고 거부하며 반환 타입도 `undefined`로 구분한다. 할 일/하루 루틴/관리 루틴 세 선언에 같은 밀기=메뉴 계약 검사를 적용한다.
- 단위 `actions.test.ts` 실제 출력 **12개** 통과. 관리 화면 RNTL은 실제 `SwipeableRow`에 전달된 trailing이 그만두기 하나이며 leading이 없음을 확인하고 종료 콜백·줄 메뉴 두 항목·VoiceOver 편집/종료 연결을 검증한다. 처음 시도한 화면 전체의 제스처 이벤트 검사는 Reanimated의 shared-value mock이 렌더마다 새 값을 만드는 한계가 있어, 거리 판정은 기존 `SwipeableRow.native.test.tsx`(leading 없는 줄의 오른쪽 무동작/왼쪽 종료 포함)에 맡기고 관리 화면에서는 실제 전달된 동작의 연결을 검사했다. 실기기 제스처를 검증했다는 뜻은 아니다.
- `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test` 모두 통과. 실제 출력은 core **156**, i18n **5**, api **80**, desktop **112**, mobile Vitest **19파일·106개**, Jest/RNTL **5스위트·64개**다. 별도 `pnpm --filter @nodii/mobile test:native`도 **5 passed, 64 passed**를 직접 확인했다. 스위트는 `Today.native.test.tsx`, `RoutineEditor.native.test.tsx`, `RoutineRow.native.test.tsx`, `SwipeableRow.native.test.tsx`, `MonthGrid.native.test.tsx`다. 기존 `act` 경고는 남아 있다.
- 의존성·core·api·DB 변경 없음으로 DB reset/test/types는 미실행했다. 이번 후속의 iOS export/coverage/원격 Actions/실기기 확인도 미실행이며 기존 M4 수동 확인 항목은 유지한다. 실제 토스트 말투와 관리 줄의 밀기/길게 누르기/VoiceOver는 기기에서 확인한다.

**M4 CI 데스크톱 드래그 검사 후속 (2026-10-12, TODO-06)**

- 첨부 로그의 실제 실패는 lint가 아니라 desktop `test:coverage`의 `DayView.test.tsx` "메인 할 일은 손잡이와 앞 여백 없이 행 전체를 드래그 영역으로 쓴다" 검사다. 초기 `screen.findByRole('button', { name: '책 읽기 완료' })`가 기본 대기 시간 안에 행을 찾지 못했다.
- 초기 버튼 대기와 드래그 group 조회를 `목표별 할 일 목록` region의 `within`으로 한정해 캘린더 42칸을 반복 검사하는 비용을 줄였다. 같은 접근성 역할/이름, 행 전체 드래그 group, 손잡이·앞 여백 부재, 목표 관리 시트의 목표 정렬 버튼 검증과 기본 대기/검사 시간 제한을 유지했다. 제품 코드·CI 설정·의존성은 바꾸지 않았다.
- 수정 전 정상 응답의 단독 coverage 검사는 **1 passed, 28 skipped**로 통과했다. 임시 진단 파일에서 할 일 조회만 850ms 지연했을 때 수정 전은 같은 버튼 조회 오류로 **1 failed**, 수정 후는 같은 지연 조건에서 **1 passed**였다. 진단 파일은 제거했다. 이는 로컬 지연 응답에 대한 회귀 확인이며 CI의 전체 실행 환경을 재현한 것은 아니다.
- `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test`와 CI의 `pnpm test:coverage`를 실행해 모두 통과했다. 두 전체 테스트 명령의 실제 출력은 core **156**, i18n **5**, api **80**, desktop **20파일·112개**, mobile Vitest **19파일·106개**, Jest/RNTL **5스위트·64개**다. coverage 로그에서도 `Today.native.test.tsx`, `RoutineEditor.native.test.tsx`, `RoutineRow.native.test.tsx`, `SwipeableRow.native.test.tsx`, `MonthGrid.native.test.tsx` 실행과 통과를 확인했다. 기존 모바일 `act` 경고는 남아 있다.
- DB·의존성 변경이 없어 DB reset/test/types는 미실행이다. 새 수동 UI 확인 항목은 없고 푸시 후 원격 Actions 결과 확인은 필요하다.

---

### v2 · M5 · 동기화·설정·목표 관리

- [x] 기존 `subscribeUserChanges`/`applyRealtimeEvent` 재사용 · 사용자별 단일 채널 · AppState 백그라운드 해제/복귀 재구독 + 캐시 무효화 (SYNC-03)
- [x] NetInfo → onlineManager · 기기 네트워크만 근거로 오프라인 띠 · 체크/추가/밀기/메뉴/편집 쓰기 비활성 + 이유 (SYNC-04, MOB-01)
- [x] 사용자별 AsyncStorage 서버 캐시 · 버전 buster/7일 maxAge · 토큰/mutation 제외 · 낙관적 저장 제외 · 재조회 실패 뒤 마지막 성공 데이터 유지 · 로그아웃/계정 변경 시 영속 캐시 삭제
- [x] SecureStore의 기존 `readStoredSession`으로 오프라인 만료 토큰 갱신 대기 없이 읽기 계정 복원 · 세션은 캐시에 저장하지 않음 (AUTH-03, SYNC-04)
- [x] 설정 네 그룹 카드 · 서버 주 시작 요일/월 캐시 무효화 · 기기별 자동/라이트/다크 저장 · 오늘 하단 임시 루틴 관리/로그아웃 제거 (SET-01/02)
- [x] 계정 삭제 개수 + 이해 체크 · 기존 delete_my_account RPC · 삭제 후 로그인/로컬 세션·캐시 정리 · 정보 링크/버전 (AUTH-06, SET-07)
- [x] 목표 목록/추가/편집/보관함 · 공용 개수 조회 · 11색/HEX/대비 계산 · 보관/해제 5초 실행 취소 · 기존 delete_goal RPC 한 번 (GOAL-01~03/05~07)
- [x] 목표용 edit/reorder/archive/delete 선언 · leading 없음 · 밀기=메뉴/VoiceOver 계약 · 마지막 활성 목표 밀기 시 칸 없이 토스트 (MOB-01, GOAL-07)
- [x] 공용 SwipeableRow의 400ms 길게 누르기 드래그 · 실측 높이 기반 위치 · 기존 정렬 키로 한 행만 UPDATE · 메뉴/VoiceOver 대체 경로 (GOAL-04)
- [x] 관리 화면 safe area/가장자리 뒤로 가기 · 중첩 모달 최상단 토스트 · 고정 추가 버튼 위 토스트 (MOB-04)
- [x] 필수 lint/format:check/typecheck/test · 루트 test:coverage · iOS Hermes export
- [ ] 실기기 Mac↔iPhone 추가/체크 양방향 반영 속도 · 오래 백그라운드에 둔 뒤 변경 복구
- [ ] 비행기 모드에서 완전 종료/재실행 후 마지막 캐시 읽기 · 재연결 후 쓰기
- [ ] 목표 드래그/마지막 목표 밀기/보관함 실행 취소 · 가장자리 뒤로 가기 · VoiceOver/Dynamic Type · 자동/라이트/다크 확인
- [ ] 테스트 계정으로 계정 삭제 완료 확인 · 새 네이티브 모듈을 포함한 개발 빌드 · 법적 고지 URL 배포 설정

**구현·검증 기록 (2026-10-12)**

- 저장소는 AsyncStorage를 선택했다. 필요한 계약이 비동기 문자열 읽기/저장/삭제뿐이고 Expo 호환 버전을 사용할 수 있어 MMKV 구성을 추가하지 않는다. 모바일 직접 의존성은 NetInfo `12.0.1`, AsyncStorage `2.2.0`, `@tanstack/react-query-persist-client`(기존 데스크톱과 같은 TanStack Query 계열) 세 개를 추가했다. 세션은 SecureStore에만 남고 영속화 허용 목록은 profile/goals/todos/routines/routineLogs/overdue다.
- AppState가 active를 떠나면 기존 API 구독을 해제하고 다시 active가 되면 같은 함수를 재호출한 뒤 전체 서버 캐시를 한 번 무효화한다. 구독 함수의 onReconnect도 무효화하며 이벤트는 최신 weekStart를 캐시에서 읽는다. 채널 상태와 HTTP 요청 실패를 NetInfo의 쓰기 가능 상태에 섞지 않는다. 요청 실패는 기존 롤백/토스트로 알린다.
- 목표 동작은 `goalActions` 한 선언을 밀기/메뉴/VoiceOver가 공유한다. 마지막 활성 목표는 trailing archive를 제외하고 밀기 종료 때 안내만 한다. 순서 변경은 실측 행 높이와 기존 keyBetween으로 계산하고 한 행만 갱신한다. 스크롤은 공용 SwipeRows와 협조하며 움직이지 않은 길게 누르기는 메뉴를 연다. 기존 M4 관리 줄은 이미 routineManagementActions 기반이라 선언을 다시 만들지 않았다.
- 실제 명령 출력: core **9파일·156개**, i18n **2파일·5개**, api **11파일·80개**, desktop **20파일·112개**, mobile Vitest **23파일·121개**, RNTL **8스위트·77개**. RNTL 스위트는 `Today.native.test.tsx`, `Goals.native.test.tsx`, `Settings.native.test.tsx`, `UserData.native.test.tsx`, `RoutineEditor.native.test.tsx`, `RoutineRow.native.test.tsx`, `SwipeableRow.native.test.tsx`, `MonthGrid.native.test.tsx`다. 루트 coverage도 통과했고 core statements **99.55%**, branches **99.07%**다. 기존 모바일 act 경고는 남아 있다. 검증은 캐시된 pnpm 10.28.0을 임시 PATH로 사용했다.
- iOS Hermes export는 **4.8MB**로 성공했다. 로컬 Xcode.app의 Developer/Applications 경로가 없어 Simulator UI 확인은 하지 못했다. 모의 RNTL은 실제 소켓·서버 RPC·기기 저장소·스크롤 감각을 증명하지 않으므로 위 실기기 항목은 미완료로 남긴다. 원격 CI 실행도 하지 않았다.
- 지시서/문서 차이: 지시서는 캐시 영속화가 packages/api에 있다고 했지만 실제 기존 어댑터는 apps/desktop/lib에 있다. 모바일 저장소 어댑터와 사용자별 persister는 apps/mobile/lib에 두고 API/도메인은 그대로 재사용했다. §14.2의 요청 실패 결합보다 이번 MobileOffline 지시의 **기기 네트워크만** 규칙을 우선했다. 계정 삭제 확인은 최신 모바일 지시의 개수+이해 체크를 적용한다(데스크톱 7단계의 이메일 재입력은 추가하지 않았다).
- 관리 화면은 기존 M4의 전체 화면 Modal 구조를 유지하면서 가장자리 뒤로 가기를 추가했다. 문서의 push 흐름은 별도 화면/뒤로 가기로 구현하지만 Expo Router push 경로를 새로 구성하지 않았다. 실제 iOS 전환 감각은 사람 확인 사항이다. 와이어프레임에 없는 법적 링크는 SET-07 문서를 따라 정보 카드에 넣었으며 URL이 비어 있으면 준비 중이다. 새 EXPO_PUBLIC_PRIVACY_URL/TERMS_URL/SUPPORT_URL 이름만 .env.example에 추가했다.
- core/api 코드·기존 테스트·DB 변경 없음. DB reset/test/types는 변경이 없어 미실행했다. 출시 스크린샷/TestFlight/심사 준비(M6)는 진행하지 않았다.

### v2 · M6 · iOS 출시 준비

- [x] Mac 체크와 같은 디자인 언어의 iOS 1024×1024 불투명·바깥 모서리 없는 아이콘, 벡터 원본/스플래시 정리 (MOB-04)
- [x] 첫 로그인 기기별 AsyncStorage 안내 · 밀기/길게 누르기 두 가지 · 건너뛰기/닫기/완료 저장 · 저장 오류 토스트 · 메뉴 대체 경로 검사 (MOB-01)
- [x] 기본 목표만 있는 빈 하루·활성 목표 0개 안내/설정 진입 · 글 스펙 추가/미작성 목록 정리
- [x] URL/키 누락·세션 실패·오프라인 빈 캐시·손상 캐시 안내, 최상위 Error Boundary/재시도, 폰트·테마·버전·세션/캐시 초기 대기 제한, 개인정보가 포함될 수 있는 캐시 파싱 오류 정규화 (NFR-12)
- [x] 실제 법적 URL 3개 기본 연결/.env.example 공개 값 · site/ 개인정보/약관 iOS 포함 · 지원 FAQ · 법적 시행일/EULA 확인 TODO (SET-07)
- [x] 버전 도우미 `--platform desktop|ios|all` · EAS remote buildNumber 유지 · 버전 정책 두 선택지/근거 보고 (SET-05)
- [x] `docs/13-ios-release-runbook.md` · iOS 심사 답장/기기 녹화 초안 · 최소 지원 버전은 출시 후 갱신하도록 안내 · 서버 변경 없음 (AUTH-06/08, NFR-09/16)
- [x] 필수 lint/format:check/typecheck/test · 버전 도우미 4검사 · bash -n · iOS production Hermes export · 앱 작성 코드 console 호출 0개 확인
- [x] M6 후속: 정적 4벌 상용 한글 subset·전체 기존 비한글/앱 문자 보존·윤곽/폭 검증·tokens.md §7 실제 적용 기록 (NFR-04)
- [x] M6 후속: mobile/desktop .env.example의 심사 이메일·Store ID·법적 URL 3개를 빈 값 + 주석 규칙으로 통일 (SET-07)
- [x] 기존 EAS 프로젝트/인증서로 production 소스 업로드 요청: 표시 버전 0.1.0, 원격 빌드 번호 5 (폰트 서브셋 적용 전 빌드)
- [x] EAS 네이티브 빌드 성공/실제 IPA 20,388,201 bytes · 압축 해제 페이로드 42,698,061 bytes · 최소 iOS 16.4/번들 ID 확인
- [ ] TestFlight 제출·개발에 쓰지 않은 기기 설치 · 첫 안내/빈 화면/법적 링크/맥↔폰 동기화/오프라인/삭제/최소 버전 안내 수동 E2E
- [ ] 실제 iPhone 설치 크기·50~100개 목록 프레임 측정 · VoiceOver/Dynamic Type/키보드/다크·틴티드 아이콘 확인
- [ ] 출시 버전 정책/번호·법적 시행일/EULA·개인정보 라벨 확정 · 사이트 iOS 변경 게시 · 심사 계정 실제 로그인/심사 제출

**M6 검증·결정·사람 확인 기록 (2026-10-12)**

- 실제 필수 검증 출력: core **9파일·156개**, i18n **2파일·5개**, api **11파일·80개**, desktop **20파일·112개**, mobile Vitest **24파일·123개**, RNTL **10스위트·87개**, 총 **563개** 통과. `node --test scripts/bump-version.test.js` **4개**, `bash -n scripts/*.sh`도 통과. 기존 RNTL act 경고는 남아 있으며 테스트 실패는 없다.
- 처음 검증에서 신규 테스트의 잘못된 레이블/손상 캐시 폐기 후 새 프로필 저장을 무시한 단언, 미초기화 getSession mock 큐, ErrorBoundary override/포맷 문제를 수정했다. 최종 통과 출력은 `/tmp/nodii-m6-tests.log`에 확인했다. 검증 때문에 제품 동작/기본 대기 시간을 완화하지 않았다.
- Hermes **4,800,268 bytes**, 정적 Pretendard 4파일 **6,318,784 bytes**, export 전체 **11,144,030 bytes**다. 실제 설치 크기와 다르며 Simulator.app 경로/실기기 실행 경로가 없어 50개 이상 목록 프레임/설치 크기는 미측정이다. 폰트 subset은 제안만 했다. 앱 작성 코드에는 console 호출이 없지만 Hermes에 라이브러리 console 관련 심볼 **4개**가 남음을 확인했다. 기기 로그에서 실제 개인정보 출력 여부는 수동 확인이 필요하다.
- URL 3개는 실제 `nodii.app`에서 HTTP 200을 확인했다. iOS 지원 문구 변경의 게시/설정에서 실제 Safari 진입은 사람이 확인한다. 심사 계정은 같은 프로젝트·AUTH-08 코드로 재사용할 수 있으나 실제 비밀번호 로그인/샘플 데이터는 이번에 조회하지 않았다. iOS 답장 초안은 실제 라벨 확인 후 UTF-8 **2,698 bytes**다.
- [M6 EAS production 빌드](https://expo.dev/accounts/anderpudding/projects/nodii/builds/b596dcb1-7fef-4d84-8885-b12e5b5e568b): 기존 CLI 24.12.1/원격 인증서 사용, **네이티브 빌드 성공**(Vancouver 2026-10-12 17:12), 표시 버전 **0.1.0**, 원격 buildNumber **5**. 실제 IPA **20,388,201 bytes**, 압축 해제 앱 페이로드 **42,698,061 bytes**, Info.plist에서 최소 iOS **16.4**·기존 번들 ID 확인. EAS Submit/TestFlight 설치/App Store Connect 메타데이터·심사는 실행하지 않았다. 새 인증서/비밀번호 파일을 만들지 않았다.
- 문서 차이: 설계서 §14.6의 별도 앱 레코드 가능성보다 M6의 **같은 번들 ID/유니버설 구매 확정**을 우선했다. AUTH-04 기본 목표를 없애지 않고 목표 0개 응답도 안내했다. M1 정적 폰트 4개는 M6의 가변 폰트 2MB 예상과 다르다. 설계서 수정은 제안만 남긴다.
- 버전 정책은 같은 번호/플랫폼별 번호 둘 다 Apple이 허용한다. 지원 기록 단순화와 플랫폼별 출시 독립성의 선택을 런북 §3에 남겼으며 현재 버전/최소 지원 버전을 임의로 올리지 않았다. 별도 다크/틴티드 아이콘은 선택 지원이고 기본 체크 아이콘의 시스템 변환을 실기기에서 확인한 뒤 필요성을 결정한다.
- 새 의존성·core/api 코드·DB 변경 없음. `pnpm db:reset/db:test/db:types`는 DB 변경이 없어 미실행했다. CI EAS 추가·서버 변경·min_ios_app_version 변경 없음. 남은 사람 작업은 런북 §1~10을 따른다.

### v2 · M7 · 오늘 화면 디자인 수정

- [x] 월 제목·오늘 글자 버튼·W/M 직접 선택·하루 메뉴·설정으로 상단 줄 구성 (MOB-02/04, TODO-10~12)
- [x] 주간·월간 캘린더를 안정적인 SectionList 헤더로 이동하고 수평 12pt/수직 8pt 제스처 축 분리 (MOB-02)
- [x] 큰 날짜 제목·개수 요약·하단 추가 바 및 미사용 문구 제거, 로딩·실패·빈 날 안내 유지 (TODO-09)
- [x] 목표 이름표 + → 목표 맨 아래 인라인 입력·Enter 연속 추가·빈 제출/바깥 탭 닫기·기존 날짜 시트 연결 (TODO-01, MOB-03)
- [x] 기존 추가 mutation의 낙관적 반영·실패 롤백·제목 복원·토스트 유지, 오프라인/보관/날짜 잠금 비활성 이유 제공 (TODO-01, SYNC-04)
- [x] iOS 키보드 액세서리 48pt·KeyboardAvoidingView·입력 위치 스크롤 및 가상화 구간의 제한된 재시도 (MOB-05)
- [x] 모바일 파란 포커스 테두리 제거·입력 중 1.5px 먹색 테두리와 목표 색 캐럿·선택/접근성 상태 유지 (MOB-04)
- [x] 오늘의 side 배경을 상단 safe area까지 확장, 관리/설정의 side와 로그인 bg·테마별 상태 표시줄 글자색 유지 (MOB-04)
- [x] W/M 직접 선택·상단 하루 메뉴·목표별 연속 추가/입력 인스턴스 유지·오프라인 비활성·날짜 선택 중 blur·주월 스크롤 헤더 회귀 검증
- [ ] 실기기: 캘린더 동반 세로 스크롤, 가로 밀기 축 충돌, 긴 목표 목록의 키보드 회피/날짜 시트 복귀, 모든 화면의 포커스·다크 상태 표시줄 확인

- [x] M7 후속: 사용자 요청으로 빈 날 안내 문구와 여백·미사용 카탈로그 키 제거, 목표 + 추가 및 목표 없는 상태의 설정 안내 유지 (TODO-01/09)

**M7 검증·문서 차이 (2026-10-19)**

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과. 실제 출력: core **156**, i18n **5**, api **80**, desktop **112**, mobile Vitest **122**, Jest/RNTL **10스위트·89개**, 합계 **564개**. 삭제한 하단 바 전용 단위 검사 1개 대신 기존 흐름을 갱신하고 네이티브 통합 검사 2개를 추가했다. 기존 비동기 `act` 경고는 남아 있다.
- `pnpm --filter @nodii/mobile exec expo export --platform ios --output-dir /tmp/nodii-m7-final-ios` 통과(1,799 모듈, Hermes 약 4.8MB). 네이티브 설치/실기기 동작을 입증하는 검증은 아니다. 로컬 `simctl` 서비스 확인 후에도 부팅된 기기가 없고 Simulator.app 경로가 없어 화면 실행은 미실행했다.
- `mobile-designs/`의 오늘·다크·월간·목표 + 입력과 로그인·목표·루틴·설정 PNG를 열어 배치와 여백을 참고했다. 루틴 편집 시안에 남아 있는 파란 선택 링은 M7 §6을 우선해 먹색으로 표시한다.
- 요구사항 MOB-02의 월 제목 탭과 MOB-03의 하단 고정 추가, DESIGN.md §7의 공통 포커스 링 규정은 이번 단계 지시서/개정 모바일 스펙보다 이전 내용이다. M7을 우선해 W/M·목표 이름표 +·모바일 먹색 입력 표시로 구현했다. 설계서 직접 수정 없이 해당 요구사항 설명의 후속 정합성 정리를 제안한다.
- `segBg`는 tokens.md §8의 기존 side 역할, `inputBg`는 tokens.md §1의 입력 중인 줄 side 역할을 쓴다. 1.5px 입력 테두리는 개정 mobile-screens.md §1의 값이며 새 토큰/HEX는 추가하지 않았다. `colors.focus` 토큰은 유지한다. 데스크톱은 수정하지 않았다.
- `CalendarArrow`는 날짜 선택 시트에서 계속 사용하므로 유지하고, 추가 시트와 고정 바 전용 높이 계산만 제거했다. 날짜/요약 카탈로그 키는 데스크톱을 포함한 실제 사용처가 없어 삭제했고, 다른 편집 시트가 사용하는 입력 폐기 확인 문구는 유지했다.
- 최종 반복 검증에서 루틴 실패 토스트가 Query observer의 목록 롤백보다 먼저 표시되는 타이밍 차이로 기존 동기 단언 1개가 실패했다. 복원된 체크박스를 목록 안에서 `findByRole`로 기다리고 월간 도장도 `waitFor`로 검증하도록 고쳐, 같은 복원 조건과 기본 대기 제한을 유지했다.
- iOS export와 동시에 실행한 검사에서 기존 데스크톱 `UserCache.test.tsx`의 초기 버튼 조회 1개가 기본 대기 제한 안에 끝나지 않았다. 데스크톱 코드·검사 제한을 바꾸지 않고 export 종료 뒤 `pnpm test`를 단독 재실행해 전체 **564개**가 통과했다. 최종 소스의 iOS export도 다시 통과했다.
- 새 의존성·core/api·DB 변경 없음. DB reset/test/types는 변경이 없어 미실행했다. 기기 검증·원격 CI·TestFlight/배포는 실행하지 않았다.

### v2 · M8 · 디자인 시스템 v2 (데스크톱 + 모바일)

- [x] 1. core: 실제 chip 바탕의 `goalInk` 대비·v2 잉크·최대 4색 하드 스톱 `stampFill`과 회귀 검사 (GOAL-03, CAL-02)
- [x] 2. core: 문서와 동일한 싹이 path·숫자 좌표/굵기 상수 및 공개 export·문자열 일치 검사 (CAL-02)
- [x] 3. 목표 프리셋 11색을 앱별 별도 커밋으로 교체, 기존 목표 색·기본 블루 유지 (GOAL-02)
- [x] 4. 데스크톱: v2 토큰과 없어진 토큰 사용처를 별도 커밋으로 정리, 먹색 포커스·대비 높이기 적용
- [x] 5. 데스크톱: 회색 알약·목표 색 점·실제 바탕 대비를 사용하는 목표 이름표 (GOAL-03)
- [x] 6. 데스크톱: 할 일·루틴을 별도 커밋으로 싹이 체크·완료 모션·동작 줄이기·취소선 없는 제목으로 변경 (TODO-02, ROUT-05/07)
- [x] 7. 데스크톱: 월간/주간의 완료·남음·앞날·빈 날 싹이 도장, 완료 목표 색 순서·건너뜀 제외 검사 (CAL-02)
- [x] 8. 데스크톱: 버튼·세그먼트·입력·아이콘 버튼·토스트·확인 창/시트·메뉴를 컴포넌트별 커밋으로 변경
- [x] 9. 데스크톱: 메인·로그인·업데이트 필요·설정·목표 관리/추가/수정/보관/삭제·루틴 편집/목록/범위를 화면별 커밋으로 정리 (AUTH-01, SET-02/05, GOAL-02~06, ROUT-01/02/08)
- [x] 10. 모바일: v2 LIGHT/DARK·크기/모서리/서체 토큰과 기존 사용처 정리, 상단 safe area의 bg 유지 (MOB-04)
- [x] 11. 모바일: Pretendard ExtraBold 800 서브셋·등록·공통 서체, 재현 스크립트와 5종 글꼴 검사 확장 (NFR-04)
- [x] 12. 모바일: Expo 호환 `react-native-svg`와 lockfile만 단독 커밋
- [x] 13. 모바일: 공용 26pt 싹이 체크·이름표·완료/건너뜀·모션/대비 높이기, 오른쪽 완료 밀기의 goalTint 유지 (GOAL-03, TODO-02, ROUT-05)
- [x] 14. 모바일: SVG 하드 스톱 도장·주간/월간/날짜 시트 연결·상태/목표 색 순서·주월 일치 검사 (CAL-02)
- [x] 15. 모바일: 오늘·인라인 추가·메뉴·실행 취소·로그인·설정·목표·루틴 관리/편집/범위를 화면별 커밋으로 정리 (MOB-01/02, TODO-01/04, AUTH-01, SET-02, GOAL-02, ROUT-01/02/08)
- [x] 16. M8 체크리스트·검증·문서/이미지 차이·진행 기록 작성
- [ ] 사람 확인: Tauri와 Expo Go에서 모든 화면 라이트/다크 비교, 완료 팝 모션·동작 줄이기·대비 높이기·먹색 키보드 포커스·예전 목표 색 보존
- [ ] 사람 확인: 모바일 실기기의 주월 칸 높이·그라디언트·SVG 체크 그림자·ExtraBold 한글/fallback·밀기/키보드/긴 목록 확인

**M8 검증 (2026-10-27)**

- `feat/m8-design-system-v2`에서 지시서 1~16을 각각 하나 이상의 커밋으로 남겼다. 앱별 프리셋·데스크톱 토큰/사용처·할 일/루틴 체크·공통 컴포넌트·각 화면을 분리했으며, 마지막 기록을 포함해 **49개 커밋**이다. push/PR은 하지 않았다.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 모두 통과. 실제 출력: core **167**, i18n **5**, api **80**, desktop **115**, mobile Vitest **123**, Jest/RNTL **12스위트·91개**, 합계 **581개**. pnpm 10.28.0을 임시 PATH로 사용했다. 비동기 `act` 및 복수 GoTrueClient 진단 경고는 남아 있다.
- `pnpm --filter @nodii/core test:coverage` 통과: 문장 **99.57%**, 분기 **99.08%**, 함수 **100%**, 라인 **99.48%**. 프리셋 11색과 흰색/검정색의 라이트·다크 chip 대비 4.5:1, 하드 스톱 1~5색·중복/순서·빈 입력, 문서 path 일치를 검사했다.
- `FONT_SUBSET_PYTHON=/tmp/nodii-m8-fonttools/bin/python node scripts/subset.js --check` 통과. 글꼴 **5종**, 보존 **5,944 코드포인트**, 최종 앱/공유 소스 **177파일·UI 624문자**, 신규 누락 **0**. 원본부터 없는 `☰`의 시스템 fallback은 유지한다. ExtraBold는 원본 Pretendard 1.3.9에서 **747,336bytes**로 서브셋했으며 기존 4종 파일은 유지했다. FontTools 4.61.1은 저장소 밖 임시 venv 도구다.
- `pnpm build:web` 통과(315모듈, JS 788.68KB, 기존 500KB 청크 경고 유지). `EXPO_OFFLINE=1 pnpm --filter @nodii/mobile exec expo export --platform ios --output-dir /tmp/nodii-m8-ios` 통과(1,917모듈, Hermes 약 5MB, ExtraBold 포함).
- 참고 이미지 **데스크톱 13개·모바일 12개**를 이미지로 열었다. 모바일은 사용자 지정대로 `mobile-designs/v1/`을 사용했다. 데스크톱은 임시 모의 데이터 진입점으로 메인 라이트/다크·설정 다크·목표 목록/추가·로그인·400×600 좁은 창을 브라우저에서 확인했다. 임시 파일과 서버는 제거했다. 월간 최소 높이 78이 남는 모바일 문제는 회귀 검사로 재현해 66으로 수정했다.
- 추가한 프로젝트 의존성은 **`react-native-svg` 15.15.4 하나**다. Expo 설치 도구로 호환 버전을 선택했고 싹이 SVG와 도장 그라디언트에 사용한다. core 런타임 의존성은 추가하지 않았다.
- iOS 대비 높이기는 설치된 React Native의 `AccessibilityInfo.isDarkerSystemColorsEnabled()`와 `darkerSystemColorsChanged`를 사용한다. 로컬 RN 타입과 iOS 구현에서 지원을 확인했고, 체크의 1.4pt 외곽선과 세 상태는 네이티브 컴포넌트 검사로 확인했다. 웹의 미지원 접근성 구독은 선택적 해제로 처리한다.
- **건너뛴 구현 단계는 없다.** DB/API/Tauri/인증·도메인 흐름·UI 문구/i18n 키는 변경하지 않았다. DB reset/test/types는 DB 변경이 없어 미실행했다. Tauri 실행/패키징·실제 iOS 설치/기기 화면·원격 CI·배포는 미실행이다. 부팅된 Simulator가 없었고, 시도한 Expo 웹 미리보기는 기존 SecureStore의 미지원 `getValueWithKeyAsync` 오류로 화면 확인에 사용하지 못했다. iOS export와 RNTL 통과를 실기기 검증으로 간주하지 않는다.

**M8 화면별 문서·이미지 차이와 결정 사항**

| 화면/항목 | 문서 또는 이미지 차이 | 적용 기준 |
|---|---|---|
| 모바일 오늘 | 이미지의 오늘 알약, 일부 이전 문서의 28pt 제목·22pt 시트 | 초기 M8에서는 오늘 글자 버튼, 30/800 제목·26pt 시트 적용. 오늘 버튼은 아래 사용자 결정 후속에서 회색 알약으로 변경 |
| 모바일 월간 | 이미지의 5주 구성 | 초기 M8에서는 42칸을 표시. 아래 사용자 결정 후속에서 표시는 필요한 4~6주로 변경하고 42칸 캐시·월간 66pt·주간 78pt 유지 |
| 할 일·루틴 행 | 이미지의 건너뜀 행과 꼬리 글자 | 표시 컴포넌트는 건너뜀 싹이를 지원하되 기존 core의 건너뜀 숨김 규칙 유지 |
| 모바일 실행 취소 | 이미지의 파란 실행 취소 글자 | 초기 M8에서는 tokens §8의 bg 글자 예외 적용. 아래 사용자 결정 후속에서 모바일도 toast-action으로 통일 |
| 로그인·업데이트 필요 | 이미지의 브랜드/메일 안내와 기존 앱 문구 차이 | 당시 싹이 브랜드만 적용하고 문구 유지. 모바일과 데스크톱 로그인 문구/배치는 아래 각각의 사용자 결정 후속에서 반영 |
| 루틴 적용 범위 | 이미지의 라디오 선택 뒤 별도 적용 버튼 | 기존 선택/적용 흐름과 문구 유지, 작은 캘린더와 범례를 싹이로 변경 |
| 목표 보관함·편집 | 이미지의 보관 목표가 완전 불투명하고 팔레트 배치가 고정 | components의 보관 항목 불투명도 55%·기존 반응형 줄바꿈 적용 |
| 대비 높이기 | DESIGN의 일반 외곽선 설명과 체크 스펙의 굵기 차이 | M8·components의 1.4px/pt 체크 외곽선 적용 |
| 데스크톱 최소 창 | tokens의 880×600과 기존 요구사항·앱의 400×600 차이 | 최초 M8에서는 Tauri 설정을 유지하고 400×600 전환 검증. 아래 후속에서 사용자 확정대로 tokens도 400×600으로 수정 |
| 데스크톱 CSS 토큰 | 예시의 `@theme`는 TS에서 동적으로 참조하는 변수 일부가 빌드에서 제거됨 | 값은 그대로 두고 `@theme static`으로 도장의 stamp-soft 등 변수를 보존 |

- 새 제품 결정이 필요한 구현은 남지 않았다. 이전 모바일 수치 설명은 문서 정합성 정리가 필요하다. 기능/문구와 시안 차이를 해소하려는 후속 변경은 별도 단계에서 결정해야 한다. 최초 M8에서는 이미지와 디자인 문서 원본, `docs/02-system-design.md`를 수정하지 않았다. 최소 창 문서 차이는 아래 후속에서 해결했다.

**M8 사용자 검토 후속 (2026-10-27)**

- [x] 월간·좁은 창이 공유하는 캘린더의 오늘 버튼을 회색 chip 알약 보조 버튼으로 수정 (CAL-03/07)
- [x] 날짜 헤더 버튼의 DOM/키보드 순서를 이전 날·다음 날·하루 메뉴(`‹ › ⋯`)로 수정 (TODO-10)
- [x] 목표 순서 손잡이를 점 6개 SVG로 교체하고 이름표 가운데에 정렬, 좁은 창의 두 줄 행도 정렬 유지 (GOAL-04)
- [x] `color.ts`·`CalendarStamp.tsx` 주석의 전각 마침표 두 곳 수정
- [x] 사용자 확정에 따라 `tokens.md`의 최소 창 크기를 400×600으로 정정하고 760 미만 주간 스트립 전환 명시 (CAL-07)

- 각 수정은 별도 커밋으로 기록했다. `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` **581개** 통과. 기존 정렬·날짜 이동·하루 메뉴 검사도 통과했다.
- 모의 데이터의 실제 컴포넌트를 브라우저에서 열어 1120×740 라이트와 400×600 다크의 오늘 알약·버튼 순서·목표 관리 손잡이를 확인했다. 두 폭 모두 손잡이와 이름표의 수직 중심 차이는 **0px**였다. 임시 파일·서버는 제거했다. Tauri 네이티브 실행은 미실행이다.
- 새 의존성·DB/API·모바일 변경 없음. DB 검증은 변경이 없어 미실행했다. 이번 다섯 항목에서 결정이 필요한 사항은 없다.

**M8 모바일 시안 비교 후속 (2026-10-27)**

- [x] `mobile-designs/v1/`의 PNG 12개를 각각 이미지로 열고 실제 모바일 컴포넌트의 390×844 모의 데이터 웹 화면과 비교
- [x] 공용 글자 버튼·관리 화면 뒤로 가기/제목 간격·시트 취소/저장 스타일 수정 (MOB-04)
- [x] 주간·월간 평일 날짜를 ink로 복구하고 오늘 외곽선을 문서의 1.5pt로 적용, 설정 진입점을 SVG 조절 아이콘으로 교체 (CAL-03, MOB-04)
- [x] 설정의 이메일/버전/세그먼트 가로 정렬·본문 크기·로그아웃/삭제 설명 아래 배치·세그먼트 레이블 줄바꿈 수정 (SET-02)
- [x] 목표 행 여백과 보관함 회색 카드, 루틴 관리의 연속 회색 카드와 뒤로 가기/행 간격 수정 (GOAL-04, ROUT-10)
- [x] 루틴 편집의 기간 카드·취소/저장 글자 버튼·원형 요일 외곽선과 주말 색·날짜 이동 표시 수정 (ROUT-02)
- [x] 할 일/하루 메뉴·밀기 칸의 SVG 선 아이콘·가운데 정렬과 추가 액세서리의 달력 아이콘 적용 (MOB-01/05, TODO-10)
- [x] 로그인 좌우 여백과 브랜드 빈 씨앗의 box 색 수정 (AUTH-01)
- [x] 수정/공통 컴포넌트를 나눈 17개 커밋과 이 기록 커밋, 총 **18개 커밋**으로 정리. push/PR 미실행
- [ ] Expo Go/실기기: 제스처·햅틱·모션/대비 높이기·키보드 액세서리·Dynamic Type 최종 확인

| 참고 시안 | 확인한 차이와 적용 | 문서·기능 규칙으로 유지한 차이 |
|---|---|---|
| 오늘·오늘 다크 | 설정의 ☰를 조절 SVG로, 평일 날짜는 ink·오늘 선은 1.5pt로 변경 | 당시 모바일 스펙의 오늘 글자 버튼 유지. 아래 사용자 결정 후속에서 회색 알약으로 통일. W/M의 28pt 표시와 44pt 터치 영역 유지 |
| 월간 펼침 | 같은 날짜 대비/외곽선 수정 적용, 선택·앞날·완료 목표 색 도장 확인 | 당시 42칸/6주 표시 유지. 아래 사용자 결정 후속에서 그달에 필요한 4~6주로 변경하고 캐시 42칸·칸 높이 66pt 유지 |
| 할 일 추가 (목표 +) | 날짜 액세서리에 20pt 달력 아이콘·간격 추가, 입력/연속 추가 검사 유지 | 입력 중 1.5pt 먹색 테두리 유지. iOS 실제 키보드 배치는 미확인 |
| 메뉴 시트 | 캘린더·연필·휴지통·체크를 같은 SVG 선으로 교체, 취소 알약/편집 머리말 정리 | 기존 완료 항목·루틴 전용 메뉴·문구/항목 순서 유지 |
| 제스처 | 옮기기/삭제/완료 칸에 같은 아이콘과 가운데 정렬 적용 | 설명 보드를 별도 화면으로 만들지 않음. 거리/65% 임계값·400ms 길게 누르기·햅틱 변경 없음 |
| 삭제 · 실행 취소 | 기존 54pt 알약과 5초 실행 취소 큐 확인 | 당시 tokens §8의 bg 글자 유지. 아래 사용자 결정 후속에서 시안처럼 파란 toast-action 적용 |
| 로그인 | 24pt 좌우 여백·브랜드 빈 씨앗 box 채움 적용 | 당시 문구·도움말 유지. 아래 로그인 후속에서 제목/설명·브랜드 배치·도움말 반영, 버튼 활성 조건 유지 |
| 설정 | 값과 세그먼트를 오른쪽에 배치, 설명은 아래, 글자 뒤로 가기·큰 제목 여백 수정 | 현재 버전·법적 링크·기존 그룹/문구 유지. 큰 글꼴에서 행이 늘어나도록 고정 높이를 강제하지 않음 |
| 목표 관리 | 60pt 기본 행·별도 보관함 회색 카드·글자 뒤로 가기/제목 간격 수정 | 현재 설정에서 진입하는 뒤로 가기 문구·기존 추가/편집 시트·실제 개수 유지 |
| 루틴 관리 | 흰 foreground로 끊기던 회색 카드 복구·흰 목표 이름표·행 간격·글자 뒤로 가기 적용 | 끝난 루틴 0개도 기존 설명을 유지하고 기존 정렬/관리 경로 유지 |
| 루틴 편집 시트 | 취소/저장은 글자 버튼, 기간은 회색 카드, 요일은 원형 선과 주말 색으로 수정 | 이미지에 없는 기존 간격 stepper·조건별 입력·적용 범위 확인 흐름 유지 |

- 검증: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 전부 통과. core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **123**·Jest/RNTL **12스위트·91개**, 합계 **581개**. 기존 비동기 `act`/GoTrueClient 진단 경고는 남아 있다. 각 변경 패키지의 타입·관련 네이티브/로그인 검사와 변경 파일 lint/format도 실행했다.
- `EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 pnpm --filter @nodii/mobile exec expo export --platform ios --output-dir /tmp/nodii-mobile-audit-final-ios` 통과(Hermes 약 **5MB**, 실제 Expo Router 진입점). 새 의존성·색·폰트·문구/i18n 키 추가 없음. `todayRing`은 components의 기존 1.5pt 값을 모바일 metrics에 이름 붙인 것이다.
- 웹 비교는 실제 RN 컴포넌트/폰트·모의 캐시·가짜 클라이언트를 사용하는 임시 진입점에서 실행했다. 오늘 라이트/다크·월간·설정·목표·루틴 목록/주간 편집·로그인·메뉴·인라인 입력을 확인했고, 설정의 라이트 레이블은 마지막 화면에서 한 줄로 확인했다. 실제 서버 요청·사용자 데이터 쓰기는 없으며 임시 진입점/서버를 제거하고 package.json도 정확히 복원했다.
- 네이티브 화면 검증은 미실행이다. xcode-select가 가리키는 Xcode 경로에 Simulator 앱이 없었다. 웹 드래그는 메뉴가 열리는 결과여서 밀기 동작 통과로 보고하지 않는다. 웹 InputAccessoryView·포커스/상태 표시줄은 iOS 렌더링과 다르므로 위 실기기 항목을 남긴다. iOS export/RNTL은 설치·실제 손가락 제스처·화면 성능 검증을 대신하지 않는다.
- core/API/DB·데스크톱은 수정하지 않았다. DB reset/test/types는 변경이 없어 미실행했다. 당시 문서와 시안의 오늘 버튼·월간 주수·토스트 글자색 차이는 문서를 우선했다. 세 차이는 아래 사용자 결정 후속에서 각각 해결했다.

**M8 모바일 오늘 알약 후속 (2026-10-27)**

- [x] 사용자 결정대로 모바일 오늘 버튼을 `chip` 회색 알약 + `ink` 글자로 변경, 주간/월간·라이트/다크에 동일 적용 (MOB-04, CAL-03)
- [x] 높이 36·반지름 999·좌우 여백 12·최소 너비 44와 기존 hitSlop 4/누름 불투명도 유지. 오늘로 이동하는 동작·레이블은 그대로 유지
- [x] 모바일 화면 스펙·chip 사용처와 이전 M8 시안 차이 기록을 갱신. UI와 문서를 별도 **2개 커밋**으로 기록
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` **581개** 통과. 모바일 타입·관련 네이티브 오늘 화면 **49개**와 변경 파일 lint/format도 통과했다. 새 의존성·DB/API·데스크톱 변경 없음. DB 검증은 변경이 없어 미실행했다.
- 오늘 라이트/다크 PNG를 다시 열어 모양을 확인했다. 이번 작은 스타일 변경에서는 웹/iOS 화면 실행·iOS export를 재실행하지 않았다. 실제 Expo Go에서 회색 알약과 누름 피드백을 확인하는 수동 항목은 남긴다. 이번 결정에서 문서와 구현의 차이·추가 결정 사항은 없다.

**M8 모바일 실행 취소 파란 글자 후속 (2026-10-27)**

- [x] 사용자 결정대로 공용 Toast의 실행 취소 동작에 `colors.toastAction` 파란색 적용 (TODO-04, MOB-04)
- [x] 기존 토큰의 라이트 `#9DB8FF`·다크 `#2F5BD8` 사용. 토스트 배경 대비는 각각 **9.50:1·5.29:1**로 본문 기준 4.5:1 충족. 본문/일반 닫기의 bg 색·5초 실행 취소 큐·요청 중 잠금/피드백은 유지
- [x] DESIGN·토큰 §8 예외·공통 토스트·모바일 스펙과 기존 M8 시안 차이 기록을 갱신. UI/문서를 별도 **2개 커밋**으로 기록
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` **581개** 통과. 모바일 타입·관련 네이티브 오늘 화면 **49개**·실행 취소 큐 **2개**와 변경 파일 lint/format도 통과했다. 새 의존성·DB/API·데스크톱 변경 없음. DB 검증은 변경이 없어 미실행했다.
- 삭제·실행 취소 시안 PNG를 다시 열어 파란 동작 글자를 확인했다. 이번 작은 스타일 변경에서는 웹/iOS 화면 실행·iOS export를 재실행하지 않았다. 실제 Expo Go에서 라이트/다크의 파란 실행 취소와 누름 피드백 확인은 수동 항목으로 남긴다. 추가 결정 사항은 없다.

**M8 모바일 월간 가변 주수 후속 (2026-10-27)**

- [x] 사용자 결정대로 해당 월의 1일을 포함한 주부터 말일을 포함한 주까지 필요한 **4~6주**만 표시 (CAL-01, MOB-02)
- [x] 모바일 `mobileMonthWeeks` 표시 모델과 월간 렌더러 연결. 오늘 월간·공유 날짜 선택 시트에 동일 적용, 주 시작 요일·앞뒤 달 날짜 선택·도장·제스처/VoiceOver 이동 유지
- [x] 월별 조회/집계/캐시의 기존 **42칸** 계약과 겹치는 모든 월 캐시 패치 유지. core/API·DB·데스크톱의 6주 캘린더는 변경하지 않음
- [x] 모델 4/5/6주·윤년·연말·일/월 시작 경계 10검사 추가, 네이티브 렌더/선택/월·주 시작 변경 4검사 추가. 오늘 화면의 2026년 10월 단언은 42→35칸으로 갱신
- [x] 모바일 월간/날짜 시트·공통 컴포넌트 문서와 기존 시안 차이 기록 갱신. 모델·UI·문서의 **3개 작은 커밋**으로 기록
- 변경 전 네이티브 회귀 검사에서 28/35칸 기대에 42칸이 표시되는 실패 3개를 확인하고 수정했다. 수정 뒤 모델 **13개**·관련 네이티브 **66개**(MonthGrid 6·Today 49·RoutineEditor 11), 모바일 타입과 변경 파일 lint/format 통과.
- 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**. 기존 비동기 act/GoTrueClient 경고는 유지한다.
- 실제 `MonthGrid`와 번들 폰트를 사용하는 390×844 임시 웹 진입점에서 **2026-02 일요일 시작 28칸(4주)**·**2026-09 35칸(5주)**·**2026-08 다크 42칸(6주)**와 아래 목록 자리의 자연스러운 높이 변화를 확인했다. 실제 서버·사용자 데이터를 사용하지 않았고 임시 파일/서버 제거와 package.json 복원을 마쳤다.
- iOS Hermes export도 실제 Expo Router 진입점으로 통과했다(`/tmp/nodii-mobile-month-weeks-ios`). 새 의존성·DB 변경 없음, DB reset/test/types는 변경이 없어 미실행했다. Simulator 앱 부재로 실제 Expo Go 화면/제스처·Dynamic Type은 수동 확인이 남는다. 표시와 캐시 범위의 차이는 의도한 것이며 추가 결정 사항은 없다.

**M8 모바일 로그인 문구·배치 후속 (2026-10-27)**

- [x] 사용자 요청으로 M8의 문구 유지 범위를 이 화면에 한해 변경. `mobile-designs/v1/로그인.png`를 열어 제목·가입 안내·코드 유효 시간/스팸함 안내를 반영 (AUTH-01, MOB-05)
- [x] 별도 작은 Nodii 줄 제거, 브랜드 씨앗 간격 30pt·브랜드/제목 간격 24pt·도움말 위 32pt와 토큰 기반 세로 배치 적용. 기존 24pt 좌우 여백·52pt 입력/14 모서리·54pt 알약 버튼 유지
- [x] 도움말은 일반 이메일 단계에만 표시. OTP 자동 제출·실패 후 재입력·60초 재전송 제한·심사 계정 비밀번호 흐름 보존, 기존 검사에 단계별 도움말 표시/숨김 검증 추가
- [x] MobileLogin 스펙·기존 M8 시안 차이 기록·진행 기록 갱신. 구현/문서의 **2개 작은 커밋**으로 기록
- 모바일 인증 관련 **19개**·i18n **5개**, 두 패키지 타입 검사·변경 파일 lint/format·폰트 5종 검사 통과(새 누락 글자 0). 실제 Login·번들 폰트·가짜 클라이언트의 임시 웹 진입점에서 390×844 라이트/다크·코드 단계와 320×600 가로 넘침 없음 확인. 실제 서버/사용자 데이터 쓰기 없이 임시 파일·서버 제거 및 package.json 복원 완료.
- 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**. 실제 Expo Router 진입점의 iOS Hermes export도 통과(`/tmp/nodii-mobile-login-ios`). DB 변경이 없어 reset/test/types는 미실행했습니다.
- 시안의 샘플 이메일/활성 버튼은 초기 상태로 강제하지 않으며, 빈 이메일의 비활성 상태와 기존 v2 토큰을 유지합니다. 새 의존성·DB/API·데스크톱 변경 없음. 실제 Expo Go 키보드·Dynamic Type·VoiceOver 확인은 수동 항목입니다. 추가 결정 사항은 없습니다.

**M8 데스크톱 로그인 문구·배치 후속 (2026-10-27)**

- [x] 사용자 요청으로 코드 입력 단계의 제목 “코드를 보냈어요”·이메일 강조·코드/스팸함 안내를 데스크톱 로그인 PNG에 맞춤 (AUTH-01/07)
- [x] 별도 Nodii 글자·보이는 인증 코드 라벨 제거, 접근성 입력 이름/연결 라벨 유지. 브랜드/제목 24px·15px 본문·균등 코드 칸·왼쪽 이메일 변경/오른쪽 재전송·분:초 안내 적용
- [x] 기존 380px 최대 너비·48px 버튼/입력과 v2 토큰 유지. 로그인 전용 스타일로 업데이트 안내와 모바일에 영향 없이 적용. 최소 창 400×600의 긴 이메일·6칸 입력에서 좌우 48px 여백 보존
- [x] 기존 인증 9검사에 새 제목·이메일 강조·재전송 대기 안내→버튼→다시 대기 전환 단언 갱신. 자동 검증·세션 저장·중복 요청 방지·오류/재입력·심사 계정 흐름 유지
- [x] 데스크톱 화면 스펙·기존 시안 차이 기록·진행 기록 갱신. 구현/문서의 **2개 작은 커밋**으로 기록
- 실제 Login·Pretendard·가짜 클라이언트를 쓰는 임시 Vite 진입점으로 880×600 라이트 코드 일부 입력과 400×600 다크 긴 이메일·키보드 이동을 확인했습니다. 좁은 창은 패널 x=48~352(304px), 각 코드 칸 44px·높이48px, 가로 넘침 없음·다른 이메일 버튼의 2px 포커스 링을 확인했습니다. 실제 서버 요청·사용자 데이터 쓰기 없이 임시 파일·서버를 제거했습니다.
- 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**. `pnpm build:web`도 통과했습니다(기존 500kB 청크 크기 경고 유지). DB 변경이 없어 reset/test/types는 미실행했습니다.
- 시안의 패널 폭/비활성 버튼 채움과 완전히 같게 강제하지 않고 기존 최대 380px·문서의 `box` 비활성 토큰을 유지합니다. 당시 시안이 없는 이메일 단계의 기존 제목/설명과 모바일 문구를 유지했으며, 데스크톱 이메일 문구는 아래 별도 사용자 결정으로 갱신합니다. 새 의존성·DB/API/Tauri 변경 없음. 실제 Tauri의 VoiceOver·IME/키보드·창 크기 변경 확인은 수동 항목이며 추가 결정 사항은 없습니다.

**M8 데스크톱 이메일 입력 안내 후속 (2026-10-27)**

- [x] 사용자 결정대로 이메일 단계 제목을 “Nodii 시작하기”, 설명을 모바일과 같은 6자리 코드 로그인·처음 가입 안내로 변경 (AUTH-01)
- [x] 일반 이메일 단계의 버튼 아래 32px에 10분 유효 시간·스팸함 안내 표시. 기존 `muted`·13/500 토큰 사용, 코드 입력·심사 계정 비밀번호 단계에서는 숨김
- [x] 기존 인증 9검사에서 초기 도움말 표시·코드/심사 계정 도움말 숨김 확인. 코드 단계 문구·자동 제출·재전송/오류·심사 계정 인증 흐름 유지
- [x] 데스크톱 화면 스펙·이전 시안 차이 기록·진행 기록 갱신. 구현/문서의 **2개 작은 커밋**으로 기록
- 실제 Login·번들 폰트·가짜 클라이언트의 임시 Vite 진입점에서 880×600 라이트와 400×600 다크를 확인했습니다. 좁은 창에서 도움말 x=48~352·하단 약503px로 화면 안에 표시되며 가로 넘침이 없습니다. 실제 서버 요청·사용자 데이터 쓰기 없이 임시 파일/서버를 제거했습니다.
- 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`와 `pnpm build:web` 통과. 테스트는 core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**이며 기존 비동기 act/GoTrueClient·빌드 청크 크기 진단 경고는 유지합니다.
- 모바일과 같은 문구를 데스크톱의 기존 28px 제목·15px 본문·380px 최대 너비에 적용했습니다. 새 의존성·DB/API/모바일 변경 없음. DB reset/test/types는 DB 변경이 없어 미실행하며, 실제 Tauri VoiceOver·IME 확인은 수동 항목입니다. 추가 결정 사항은 없습니다.

**M8 모바일 코드 입력 안내 후속 (2026-10-27)**

- [x] 사용자 결정대로 모바일 코드 단계 제목 “코드를 보냈어요”·발송 이메일 강조·스팸함 안내를 데스크톱과 같은 문구로 반영 (AUTH-01/07, MOB-05)
- [x] 왼쪽 다른 이메일/오른쪽 재전송을 글자 버튼으로 배치. 분:초 대기 안내→60초 후 재전송 버튼→재요청 후 안내 복귀, 매초 읽지 않음·44pt 터치 영역·좁은 폭 줄바꿈 유지
- [x] 기존 모바일 인증 19검사·i18n 5검사 통과. 코드 제목/발송 이메일·재전송 안내 전환 단언 갱신, 이메일 변경 후 제한·자동 제출/실패 후 재입력·심사 계정 흐름 보존
- [x] 모바일 화면 스펙·진행 기록 갱신. 구현/문서의 **2개 작은 커밋**으로 기록
- 실제 Login·번들 폰트·가짜 클라이언트의 임시 Expo 웹 진입점에서 390×844 라이트/일부 코드와 320×600 다크/긴 이메일을 확인했습니다. 이메일은 Pretendard-Bold 700·ink로 표시되고, 좁은 창도 문서 너비320px로 가로 넘침이 없습니다. 실제 서버·사용자 데이터 쓰기 없이 임시 파일·서버 제거 및 package.json 복원을 마쳤습니다.
- 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**. 폰트5종 검사(새 누락 글자0)·실제 Expo Router 진입점의 iOS Hermes export도 통과했습니다(`/tmp/nodii-mobile-code-ios`). 기존 비동기 act/GoTrueClient 진단 경고는 유지합니다.
- 모바일의 30px 제목·16px 본문·52pt 코드 칸·54pt 로그인 버튼은 기존 토큰/구조를 유지합니다. 당시 인증 코드 라벨은 유지했으며, 아래 별도 사용자 결정으로 화면에서 숨깁니다. 새 의존성·DB/API/데스크톱 변경 없음. DB 검증은 변경이 없어 미실행하며, 실제 Expo Go 키보드·Dynamic Type·VoiceOver 확인은 수동 항목입니다. 추가 결정 사항은 없습니다.

**M8 모바일 인증 코드 라벨 숨김 후속 (2026-10-27)**

- [x] 사용자 결정대로 코드 단계의 시각적인 “인증 코드” Text 제거 (AUTH-01, MOB-05)
- [x] 단일 TextInput의 “6자리 인증 코드” 접근성 레이블·시각 슬롯 접근성 숨김·자동완성/자동 제출·오류 후 재입력 유지
- [x] MobileLogin 스펙과 이전 진행 기록 갱신. 구현/문서의 **2개 작은 커밋**으로 기록
- 모바일 타입·인증 관련 **19개**와 변경 파일 lint/format을 통과한 뒤 구현을 커밋했습니다. 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`도 통과: core **167**·i18n **5**·api **80**·desktop **115**·mobile Vitest **133**·Jest/RNTL **12스위트·95개**, 합계 **595개**. 기존 입력 접근성 이름으로 조회·자동완성·오류 후 재입력 검사를 그대로 통과했습니다.
- 새 의존성·DB/API·데스크톱 변경 없음. DB 검증은 변경이 없어 미실행합니다. 라벨 한 줄 제거 범위이므로 화면 실행/iOS export는 재검증하지 않았으며, 실제 Expo Go에서 라벨 부재와 VoiceOver 입력 이름 확인은 수동 항목입니다. 추가 결정 사항은 없습니다.

### M8b · 일부 끝낸 날 도장 색칠 (2026-10-27)

- [x] CAL-02: 데스크톱/모바일 `completedStampColors`를 완료 항목이 있는 모든 날로 확장, 빈 색 배열 제외. 목표 정렬 순서·미완료 항목/건너뛴 루틴 제외 유지
- [x] CAL-02: 데스크톱 partial 상태·씨앗 클립·단색/하드 스톱 채움·남은 개수 적용. 흰 숫자는 기존 체크 그림자, 완료 색 중 하나라도 checkColor가 먹색이면 먹색 숫자/그림자 없음
- [x] CAL-02: 모바일 SVG에 같은 규칙 적용, 기존 LinearGradient/FeDropShadow 재사용. 주간·월간·날짜 선택 시트의 공용 DayCell→Stamp 경로 유지
- [x] 날짜에 관계없이 일부 완료에 색 적용. 잎·체크는 전체 완료일에만 표시, 대비 높이기 외곽선은 box/stamp-soft 상태에만 표시. 기존 집계·남은 개수·접근성 이름 유지
- [x] 모델 앱별·렌더 앱별·기록의 **5개 작은 커밋**으로 기록. 각 구현 커밋 전 해당 패키지 타입·관련 테스트·변경 파일 lint/format 통과
- 색 계산은 앱별 5검사(각4개 추가), 데스크톱 캘린더는21검사(렌더/월간·주간9개 추가), 모바일 관련 네이티브는75검사(Stamp8개 추가)를 통과했습니다. 변경 전 모델3개·데스크톱 렌더/통합9개·모바일 도장8개의 실패를 재현하고 수정했습니다. 주간/월간 통합 검사에서도 같은 부분 색·남은 개수 접근성 이름을 확인했습니다.
- `desktop-designs/v2/`의 메인 라이트·다크·스타일 기초, `mobile-designs/v2/`의 오늘·오늘 다크·월간 펼침을 이미지로 열었습니다. 지시서와 문서의 일부 완료 규칙을 따랐으며, 새 토큰·HEX·의존성이나 core/API/DB 변경은 없습니다.
- 모의 집계/색 계산과 실제 CalendarGrid를 쓰는 임시 웹 화면에서 1120×740 월간 라이트·400×600 주간 다크를 확인했습니다. 일부 완료 흰 숫자의 drop-shadow, 옐로/라임 먹색 숫자의 그림자 없음, 미래 일부 완료 색, 전체 완료 전환도 확인했습니다.
- iPhone 17 Pro(iOS26.3.1) Expo Go의 임시 모의 데이터 화면에서 실제 WeekStrip/MonthGrid/Stamp의 라이트·다크·전체 완료 전환을 확인했습니다. 날짜 시트는 같은 MonthGrid→DayCell→Stamp 경로를 사용하며 관련 RoutineEditor 검사도 통과했습니다. 모의 데이터만 바꿨으며 사용자 데이터 쓰기는 하지 않았습니다. 검증 종료 후 원래 오늘 화면과 테마를 복원하고 임시 파일4개를 모두 제거했습니다.
- [x] 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` 통과: core **167**·i18n **5**·api **80**·desktop **128**·mobile Vitest **137**·Jest/RNTL **12스위트·103개**, 합계 **620개**(25개 추가). `pnpm build:web`와 iOS Hermes export(`/tmp/nodii-m8b-ios`)도 실제 진입점으로 통과했습니다. 기존 비동기 act/GoTrueClient·웹 청크 크기 진단 경고는 유지합니다.
- 시안과 규칙 차이 없음. 테스트용 항목/날짜는 색·밝은 목표·미래 완료 경계를 확인하는 모의 사례이며 시안의 데이터 전체를 복제하지 않았습니다. DB reset/test/types는 DB 변경이 없어 미실행했습니다. OS 대비 높이기 실제 토글·VoiceOver 음성·실기기 확인은 수동 항목으로 남기며, 대비 높이기 분기는 네이티브 검사로 검증했습니다. 추가 결정 사항은 없습니다.

### 모바일 월간 보기 유지 (2026-10-28)

- [x] MOB-02·CAL-03: 새 브랜치 `feat/mobile-keep-month-view`에서 날짜 선택의 자동 주간 전환 제거. 선택 날짜와 표시 월만 바꾸고 기존 W/M 선택 상태 유지
- [x] 월간의 앞뒤 달 날짜 선택·오늘 이동/이미 오늘인 상태·다른 달을 둘러본 뒤 오늘 이동에도 M 유지. W 명시 선택과 주간의 오늘 이동은 W 유지
- [x] 기존 자동 접기 네이티브 검사 갱신·오늘 버튼 회귀 검사2개 추가. 변경 전3개 실패로 재현 후 수정. UI 상태 외 서버/캐시 범위·달력 배치 변경 없음
- [x] MOB-02 요구사항·MobileMonth 스펙·기존 M3 진행 기록 갱신. 초기 M3 지시서의 “날짜를 고르면 접는다” 규칙은 이번 사용자 결정으로 대체. 구현/문서의 **2개 작은 커밋**으로 기록
- 모바일 타입·오늘 화면 네이티브 **51개**·변경 파일 lint/format 통과 후 구현을 커밋했습니다. 필수 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`도 통과: core **167**·i18n **5**·api **80**·desktop **128**·mobile Vitest **137**·Jest/RNTL **12스위트·105개**, 합계 **622개**. 기존 비동기 act/GoTrueClient 진단 경고는 유지합니다. 이번 UI 상태 전환 수정에서는 화면 실행·iOS export는 재검증하지 않았습니다.
- 기본 주간 보기·계정 전환/화면 초기화 정책은 유지합니다. 새 의존성·DB/API/데스크톱 변경 없음. DB reset/test/types는 변경이 없어 미실행하며, 실제 Expo Go에서 M→날짜/오늘→M 유지와 W 전환 확인은 수동 항목입니다. 추가 결정 사항은 없습니다.

### I1 · 데스크톱 문구 추출 (2026-10-28)

- [x] SET-06 후속: 업데이트 안내를 `app.update.instruction`의 “App Store에서 업데이트해 주세요.”로 복원. 모바일 키 유지·렌더 회귀 검사1개·통일 후보1행 추가. 수정 전 실패/수정 후 통과와 필수4종632검사 통과를 확인했습니다.

- [x] SET-06: `@nodii/i18n` 연결, 공용·셸 → 네이티브 메뉴 → 인증 → 하루 목록·캘린더 → 목표 → 루틴 → 설정 순서로 문구 추출. 새 키 **195개**, 기존 키 **139개** 재사용(고유 키 기준). 기존 키 이름·값과 데스크톱 한국어 기대값은 유지했습니다.
- [x] JSX·접근성·토스트·네이티브 메뉴·오류 문장을 카탈로그로 이동. 프리셋/링크/검증 메시지는 키로 보관하고 요일은 `weekdayShort()`로 사용 시점에 조회합니다. 모듈 최상위 `t()` 호출과 대상 한국어 리터럴은 **0개**입니다.
- [x] esquery `Literal`·`TemplateElement`·`JSXText` 선택자의 한글 감지를 검증하고 `warn` → 최종 `error`로 전환했습니다. 테스트·`src/test`·주석 제외도 실제 ESLint 호출로 확인했습니다.
- [x] 카탈로그의 비어 있지 않은 값·자리표시자 형식·대표 치환 **9검사** 추가. 필수 lint·format:check·typecheck·test **631개** 통과(core167·i18n14·api80·desktop128·mobile Vitest137/RNTL105). `pnpm build:web` 통과. 기존 모바일 act/GoTrueClient 및 웹 청크 크기 진단 경고는 유지합니다.
- 문구 차이의 통일 후보와 조사 수치 차이(61개 대비 실제 한국어 문자열 포함 38파일)는 [I1 결과 보고](14-i18n-i1-report.md)에 기록했습니다. 영어·로케일·복수형은 추가하지 않았고 `'ko-KR'` 세 곳도 유지했습니다. 외부 의존성·모바일/core/api/DB 변경 없음. DB 검증·Tauri 화면/메뉴바 수동 순회·원격 CI는 미실행입니다.

### I2 · 로케일 인프라와 언어 설정 (2026-10-29)

- [x] SET-06: 로케일 코어·한국어 대체·영어 복수형·UTC 날짜/요일 헬퍼, 데스크톱 기기 언어 설정·실행 중 전환·html lang·메뉴 중복 방지·Info.plist 언어 선언 구현. 기존 한국어 기대값 수정 없이 필수4종 **659검사**·웹 빌드 통과. 새 의존성·mobile/core/api/DB 변경 없음. 상세 결과와 `useMemo` 6곳 대 실제 3곳 차이는 [I2 결과 보고](14-i18n-i2-report.md)에 기록했습니다.
- [ ] 한국어/영어 OS 각각 dev·서명 앱스토어 빌드의 WKWebView 언어 감지와 실제 메뉴·재실행 영속화 수동 확인. 앱스토어 빌드는 `APPLE_TEAM_ID` 없음으로 시작 전 중단. I2 단독 출시 안 함.

### I3 · 영어 카탈로그 (2026-10-29)

- [x] SET-06·ROUT-10: 기본 493키·영어 단수 8키, 카탈로그 완전성 타입/검사, 목록·서수·루틴 요약, 개발용 pseudo와 영어 전용 레이아웃 보강. 한국어 카탈로그·기존 한국어 기대값 유지. 필수4종 **674검사** 및 pseudo 플래그를 켠 프로덕션 웹 빌드/비활성 확인 통과. 새 의존성·mobile/core/api/DB 변경 없음. [I3 결과 보고](14-i18n-i3-report.md)에 용어·검수 후보·화면 점검·I5 후속 기록.
- [x] SET-06 후속: 검수 표 11항목을 재검토(7수정·4유지)하고 연결된 영어 28키를 다듬었습니다. 종료 시점·규칙 적용 시작일·부분 성공·이전 루틴·미리보기 상태·계정 생성 안내를 명확하게 정리. 한국어 카탈로그/기존 테스트 파일 변경 없이 필수4종674검사, 영어/pseudo 1120/400px 28캡처 통과. 용어집과 I3 보고서 검수 표 갱신.
- [ ] 영어 문구 사람 검수, 실제 Tauri 메뉴·단축키·OS 날짜 입력·한국어 화면 최종 확인. iOS 반영은 I5.

### i18n 후속 · 신규 가입 기본 목표 (2026-10-29)

- [x] AUTH-04·SET-06: 데스크톱 OTP 요청에 현재 로케일을 전달하고 가입 트리거에서 영어 `Todos` / 한국어 `할 일`을 생성. 기존 두 인자 API 호출·기존 목표·한국어 카탈로그·기존 한국어 기대값 유지. [기본 목표 현지화 보고](14-i18n-default-goal-report.md)에 검증과 배포 순서 기록.
- [x] 사용자 요청으로 원격 `nodii`에 `20261029212430_localize_default_goal` 적용. dry-run 단일 파일·이력/권한·가입 5조건과 이름 보존 트랜잭션 검증 통과, 검증 데이터 ROLLBACK 확인.
- [ ] 영어/한국어 OS에서 신규 계정으로 Tauri 가입 확인. 모바일 전달은 I5에서 연결.

### I4 · macOS 영어 출시 준비 (2026-10-29)

- [x] AUTH-01/04·SET-06·NFR-13/15: 병기 인증 메일·로컬 가입/로그인 수신, 미서명 번들 언어 선언, 격리 네이티브 앱의 영어/한국어 날짜·메뉴·Todos 가입·English 영속화 확인. 영어 문구 3안과 2880×1800 스크린샷 6장/생성기는 git 제외 폴더에 작성. 런북 영어 절차 보강. 필수4종681검사·DB reset/test159검사/types 통과. [I4 결과 보고](14-i18n-i4-report.md)에 원본 배경/원시 viewport 차이·공유 앱 정보·0.2.0 제안·실행/미실행 검증 기록.
- [x] AUTH-01·SET-06 후속: 한국어 메일의 “위 6자리” 문구와 장별 원본 강조색을 반영하고 6장 재생성. 메일 재수신/인증·색상 픽셀 검증·필수4종681검사(기존 언어 전환 검사 시간 초과 후 재실행)·DB159검사/types 통과. 새 의존성 없음, store-assets 제외.
- [ ] 사람이 클라우드 메일·공유 이름/부제·영어 문구/6장 검수와 App Store Connect 입력·서명 빌드/업로드·실제 메일/네이티브 전체 E2E·스토어 언어 목록 확인. 기본 언어는 유지하고 I5에서 전환.

### I5 · iOS 영어 지원과 출시 준비 (2026-10-30)

- [x] SET-06·AUTH-04·CAL-01·ROUT-10: SDK 호환 expo-localization, 기기별 언어 저장·즉시 전환·토스트/시트 갱신, 공용 날짜/규칙 요약, 가입 언어 전달, iOS en/ko 번들·권한 설명. 실제 Stack 선행 테스트로 라우트 구독 선택. 기존 한국어 값은 허용된 요일 접근성 키 하나 외 유지, 기존 한국어 기대값 유지.
- [x] 작은/큰 iPhone 영어·pseudo 기본/접근성 글자 검수와 영어 자료·스크린샷12장/생성기(git 제외), 런북 갱신. 필수4종 **698검사**(core167/i18n34/api82/desktop157/mobile Vitest148·Jest110), iOS production export·introspect·임시 prebuild 통과. 상세 차이·검수 한계는 [I5 보고서](14-i18n-i5-report.md).
- [x] ROUT-10·SET-06 후속: 모바일/데스크톱 반복 세그먼트를 Daily / Weekly / Monthly로 맞추고 모바일 간격1을 Every day/week/month로 정리. 한국어 기존501값·기대값 유지, 영어 루틴 편집03 두 장 재생성(다른10장 해시 동일). 필수4종700검사 통과, 새 의존성 없음. 상세 검증/실제 데스크톱 간격 구조/사람 항목은 I5 보고서 §9.
- [ ] 사람이 TestFlight의 OS 앱별 언어·실제 신규 가입/병기 메일·VoiceOver 음성·실기기 조작을 확인하고 스토어 문구/12장 검수. 새 네이티브 빌드·제출·표시 버전 확정·출시 후 Primary Language 전환은 런북 §3/§4.3/§4.4/§7.1에 따라 수행. 이번 작업에서 push·버전 변경·EAS·스토어 설정 변경 없음.

## 4. 작업 방식

| 항목 | 규칙 |
|---|---|
| 브랜치 | `main`은 항상 동작하는 상태. 기능마다 `feat/<단계>-<이름>` 브랜치 → PR → CI 통과 후 병합 |
| 커밋 | **메시지는 항상 영어**(Conventional Commits), 요구사항 ID를 붙인다. 예: `feat(day-list): move todo to another date (TODO-05)` |
| 스키마 | 마이그레이션 파일로만 변경. local에서 검증 → 클라우드 `nodii`에 적용. 대시보드에서 직접 수정하지 않음 |
| 테스트 | core는 테스트 먼저, DB 규칙은 pgTAP, 화면은 주요 인터랙션만 컴포넌트 테스트 |
| 비밀 값 | `.env.local`, `.env.production.local`, 프로비저닝 프로파일, 인증서, 심사 계정 비밀번호는 커밋하지 않음 |
| 문서 | 설계가 바뀌면 `02-system-design.md` 버전을 올리고 ADR 표에 기록 |

### ADR 검증 시점
| ADR | 내용 | 확정 시점 |
|---|---|---|
| ADR-003 | 루틴 가상 전개 | 1단계 (core 테스트) + 5단계 |
| ADR-004 | fractional indexing | 1단계 (정렬 키 헬퍼) + 7단계 (드래그) |
| ADR-005 | 할 일 날짜 `date` 타입 | 1단계 (DST·시간대 테스트) |
| ADR-006 | pnpm 모노레포 | 0단계 |
| ADR-013 | 심사용 데모 계정 비밀번호 로그인 | 2단계 + 8단계 |
| ADR-014 | 최소 지원 버전 | 2단계 |

---

## 5. 설계서 보완 사항 (구현 전에 반영)

| # | 내용 | 조치 | 반영 단계 |
|---|---|---|---|
| G1 | **계정 삭제(AUTH-06) 구현 방법이 없음.** 클라이언트는 `auth.users`를 지울 수 없음 | `security definer` RPC `delete_my_account()`가 `auth.users`에서 본인 행을 삭제 (나머지는 `on delete cascade`). `authenticated`에만 실행 권한 | 1단계 ✅ |
| G2 | `profiles.timezone` 기본값이 `UTC`이고 갱신 흐름이 없음 | 로그인 직후 `Intl.DateTimeFormat().resolvedOptions().timeZone`과 다르면 UPDATE | 2단계 |
| G3 | CSP `connect-src`에 Realtime WebSocket 주소가 빠짐 | `https://*.supabase.co wss://*.supabase.co` (로컬 개발용 `127.0.0.1:54321` 포함) — 0단계 스캐폴드에 반영함 | 0단계 ✅ |
| G4 | Realtime DELETE 이벤트는 필터가 적용되지 않음. 루틴 완료 취소는 행 삭제 | 받은 기본 키가 내 캐시에 있을 때만 반영 | 6단계 |
| G5 | Universal 빌드에는 Rust 타깃 2개가 필요 | `rustup target add aarch64-apple-darwin x86_64-apple-darwin` | 0단계 |
| G6 | 개발용 빌드에 프로비저닝 프로파일·샌드박스가 걸리면 `tauri dev`/일반 빌드가 불편함 | App Store 전용 설정을 `tauri.appstore.conf.json`으로 분리하고 빌드 때 `--config`로 합침 — 0단계 스캐폴드에 반영함 | 0단계 ✅ |

---

## 6. 진행 기록


| 날짜 | 단계 | 내용 |
|---|---|---|
| 2026-09-17 | 0 | 계획서 작성. 모노레포 스캐폴드 생성 (core·api·desktop, supabase 초기화, CI, App Store 설정 분리) |
| 2026-09-17 | 0 | Supabase 클라우드 프로젝트 `nodii` 1개로 결정·생성 (무료 플랜 슬롯 제약, 설계서 v1.1). `.env.production.local` 작성. 환경 점검 스크립트 `pnpm check-env` 추가 |
| 2026-09-17 | 0 | **배포 스파이크 통과.** Universal 빌드 → `.pkg` 서명 → Transporter 업로드 → TestFlight 내부 테스트 설치. 샌드박스에서 Supabase 네트워크·plugin-store 저장/재실행 유지 모두 성공. 과정에서 고친 것: 스크립트를 `bash`로 실행(실행 권한), 점검 명령 이름 `check-env`(pnpm 내장 `doctor`와 충돌), `.pkg` 전 앱 파일 권한 정리(ITMS-90255). 남은 0단계: 도메인·Resend·SMTP, CI 확인 |
| 2026-09-17 | 0 | 도메인 `nodii.app` 구매, Resend 발신 도메인 `mail.nodii.app` Verified. 요구사항 v1.1(Q9 실제 값)·설계서 v1.2 반영. 남은 0단계: SMTP 연결(C3~C5), CI 확인 |
| 2026-09-17 | 0 | **0단계 완료.** Resend SMTP를 Supabase `nodii`에 연결(발신 `no-reply@mail.nodii.app`), 메일 템플릿 `{{ .Token }}`·OTP 6자리/600초 설정, GitHub Actions CI 통과 확인. 인증 메일 실제 수신은 2단계에서 확인 |
| 2026-09-17 | 1a | DB 마이그레이션 3개, OTP 개발 seed, pgTAP 7파일·122검사, DB 타입 생성, CI db 잡 활성화(Supabase CLI 2.117.0). `pnpm db:reset`·`pnpm db:test`·`pnpm db:types` 및 lint·format:check·typecheck·test(18검사) 통과. 보안 진단 경고 없음, 독립 연결 2개의 동시 목표 보관 방어 확인. 설계 SQL 보완 내용은 위 1단계 DB 항목에 기록. 사람 확인: Studio 테이블/RLS, 로컬 OTP 수신, 푸시 후 GitHub db 잡. |
| 2026-09-17 | 1a | NFR-06 권한 보완: 사용자 요청에 따라 기존 init 마이그레이션에서 사용자 테이블 5개의 anon SELECT 권한을 제거하고 `app_config` 읽기는 유지. `has_table_privilege` 5개 검사와 실제 SELECT 권한 오류 검사 추가. `pnpm db:reset`·`pnpm db:test`(127검사)·`pnpm db:types` 및 lint·format:check·typecheck·test(18검사) 통과. 타입 변경 없음, 보안 진단 경고 없음. |
| 2026-09-17 | 1a | 점검 반영: 설계서 v1.3(테이블 권한·물리 DELETE 제한·활성 목표 잠금·`delete_my_account`·RPC 타입 주의, ADR-017). 5단계 지시서에 `split_routine` null 인자 주의 추가 |
| 2026-09-17 | 1b | `@nodii/core` 날짜·반복 판정/미리보기·하루 목록/월 집계·수정 범위/검증·정렬 키·지난 할 일 가져오기 계획 구현. 테스트 먼저 작성, core 7파일 117검사 통과(문장/함수/라인 100%, 분기 98.37%, 기존 임계값 90% 유지). `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(core 117 + api 4)·`pnpm --filter @nodii/core test:coverage` 및 `TZ=America/Vancouver pnpm --filter @nodii/core test` 통과. 순수 런타임 의존성 `fractional-indexing` 4.0.0 추가. Git에서 제외한 로컬 에이전트 스킬이 lint 대상에 들어가던 기존 설정을 동일 경로 제외로 보완. DB/API/desktop 변경 없음으로 DB 검증은 미실행. ADR-003·004·005 검증 요약은 위 core 항목 참조. 사람 확인: PR/CI 및 ADR 상태 확정 검토, UI 통합은 후속 단계. |
| 2026-09-17 | 1b | TODO-10·ROUT-01 후속 수정: `todayItems`로 할 일·전개 루틴의 목표별 최대 정렬 키를 반영하고, 반복 종류에 맞지 않는 배열을 거부하도록 검증 강화. 테스트 먼저 추가하여 실패 확인 후 구현, core 127검사 통과(문장/함수/라인 100%, 분기 98.95%). `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(core 127 + api 4)·`pnpm --filter @nodii/core test:coverage` 통과. 새 의존성 없음. DB 변경이 없어 DB 검증은 미실행. 문서의 null/빈 배열 설명 차이는 위 후속 보완에 기록. 사람 확인: PR/CI와 설계서 설명 정정 검토. |
| 2026-09-17 | 디자인 | 디자인 기준 확정. `DESIGN.md`와 `docs/design/`(토큰·컴포넌트·화면 스펙) 추가, 화면 시안은 Claude 디자인 캔버스(메인 라이트·다크, 로그인, 목표 관리, 루틴 편집·관리·적용 범위, 설정, 업데이트 안내, 스타일 기초). UI 단계(2~5, 7) 지시서와 AGENTS.md에 읽을 문서로 연결. 남은 일: 드래그 중 모습, 첫 로그인 빈 상태, 정보 링크 실제 주소. |

| 2026-09-17 | 2 | AUTH-01/02/03/07/08·SET-05 인증 및 앱 셸 구현, G2 시간대 동기화·최소 버전 게이트·시스템 테마·공통 오류 토스트 추가. 필수 검사 4종(186검사)·core 커버리지·웹 빌드 통과. 로컬 실제 OTP 가입/새로고침 세션 유지/로그아웃·기본 목표·시간대 확인. 기존 opener에 App Store URL 범위만 추가. 기본 목표 색 문서 차이, Tauri 재실행·스토어 이동 사람 확인, 6단계 persister 후속 사항은 위 검증·보완 참조. |
| 2026-09-17 | 2 | AUTH-03 오프라인 로그아웃 보완: 네트워크 오류 시 Query 캐시·인증 저장소 정리 후 `localOnly: true` 반환, “이 기기에서 로그아웃했어요” 토스트 표시. 그 외 오류와 저장소 정리 실패는 실패 유지. 정상/네트워크/기타 오류 결과와 MSW 네트워크 차단 시 로그인 화면 전환·인증 키 삭제를 검증. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 141 + api 28 + desktop 22 = 191검사). 새 의존성·DB 변경·설계 차이 없음으로 DB 검증은 미실행. 사람 확인: Tauri에서 네트워크를 끊고 로그아웃한 뒤 앱 재실행 시 로그인 화면 유지. |

| 2026-09-17 | 3 | GOAL-01/02/03(대비)/05/07·TODO-01~04/09 목표·하루 목록 구현. 공통 낙관적 갱신·인접 월 롤백·서버 메타데이터, 오류 재시도·5초 실행 취소·프로필 주 시작 요일 적용. 필수 검사 4종 226검사·core 커버리지·웹 빌드 통과, 로컬 실제 S1/S2 및 라이트/다크·최소 창 확인. 의존성/DB 변경 없음. I3 해석·실행 취소 선행·전체 개수 표시 후속·Tauri 사람 확인은 위 기록 참고. |

| 2026-09-17 | 3 | TODO-09 헤더 집계 보완: `DayView`에서 `buildDay`를 한 번 계산해 `DayHeader` 전체·완료 개수와 `DayList` 렌더링·빈 상태가 같은 결과를 사용하도록 수정. 삭제된 목표의 완료/미완료 항목·다른 날짜 항목 제외, 보관 목표의 표시 항목 포함, 숨겨진 항목만 남은 빈 상태를 회귀 테스트 2개로 검증(수정 전 실패 확인). `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 39 + desktop 33 = 228검사). 새 의존성·DB·디자인 변경 없음으로 DB 검증은 미실행. 결정 사항·필수 수동 확인 없음. |

| 2026-09-17 | 4 | CAL-01~05·TODO-05/10 월간 캘린더·Radix 메뉴/날짜 팝오버·지난 할 일 가져오기 구현. 겹치는 월/overdue 낙관적 이동·실패 롤백·5초 실행 취소, todayItems 루틴 뒤 정렬·인접 월 prefetch 검증. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 모두 통과(core 156 + api 45 + desktop 43 = 244검사), `pnpm build:web` 통과(JS 693.33KB, 기존 500KB 청크 경고 유지). 설치된 pnpm 10.28.0을 임시 PATH로 사용. 모의 데이터 브라우저 S3/S4/S6 경로·라이트/다크·최소 창 확인, 임시 검증 파일 제거. Radix 메뉴/팝오버 3개 의존성 추가. DB 변경이 없어 DB 검증 미실행. 실제 Tauri 월 이동 300ms·실제 서버 저장과 8일 전 제외는 사람 확인. 날짜 선택 방식·다크 도장 대비 해석은 위 4단계 기록 참조. |

| 2026-09-17 | 4 | TODO-05·NFR-08 후속 수정: `DayView`가 전달한 `profile.timezone`을 `DayList` → `TodoRow` → `TodoMenu.moveTo`의 `buildDay`에 전달해 UTC 고정값 제거. UTC와 보관 날짜가 다른 Vancouver·Seoul 회귀 테스트 2개를 먼저 작성해 실패 확인 후 수정. 실제 core 계산을 유지하며 목적 날짜의 시간대 인자·보관 목표 마지막 키 뒤의 UPDATE 키·이동 후 표시 순서를 검증하고 다른 날짜/목표의 키를 제외함. 4단계는 루틴이 비어 있어 시간대 전달과 할 일 정렬을 각각 검증. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 45 + desktop 45 = 246검사). 새 의존성·DB·디자인 변경 없음으로 DB 검증 미실행. 결정 사항·필수 수동 확인 없음. |

| 2026-09-18 | 5 | ROUT-01~10 루틴 API·가상 전개 연결·편집/범위/관리 화면 구현. 겹치는 월 로그 낙관적 갱신·분할 롤백·부분 실패 재시도·5초 실행 취소, 이미 종료된 기간 보호, 키보드 라디오 검증. 필수 4종 275검사·core 커버리지·웹 빌드 통과. 모의 데이터 라이트/다크·최소 창 확인, 새 의존성·DB 변경 없음. 문서 차이·실제 Tauri/서버 확인은 위 5단계 기록 참고. |

| 2026-09-18 | 5 | ROUT-05~09 후속: 로그 쓰기를 `['write','routineLog', routineId, date]`, 생성·수정·종료·삭제를 `['write','routine', routineId]`로 분리. `useSplitRoutine`만 기존 공유 키를 사용하고 `exact: true`로 분할 중 편집 제한 유지. 하루 행은 자신의 규칙·해당 날짜 로그만, 편집·관리 화면은 해당 루틴의 모든 날짜 로그를 관찰하며 날짜별 행 마운트로 재시도 키를 보존. 분할 후 종료일 재시도는 새 루틴의 행 키 사용. 지연된 첫 체크 중 다른 루틴 체크·첫 실패 시 두 번째 완료 보존, 같은 루틴의 다른 날짜 체크, 수정/종료/삭제의 개별 잠금, 분할 중 다른 편집기 비활성 회귀 검증. 필수 4종 통과(core 156 + api 60 + desktop 64 = 280검사). 새 의존성·DB·비주얼 변경 없음으로 DB 검증 미실행. 별도 제품 결정·필수 수동 확인 없음. |

| 2026-09-19 | 6 | SYNC-03/04·AUTH-03·NFR-01/12 실시간 캐시 패치, 사용자별 영속 캐시/로그아웃 정리, 오프라인 쓰기 차단, 자정/복귀 날짜 갱신 구현. 필수 검사 4종 307검사·웹 빌드 통과. 실제 로컬 JS 세션 2개에서 추가/체크/이동/루틴 완료·취소/분할 확인, 최소 창 라이트·다크·차단 토스트 확인. Realtime v2.130.0의 필터 DELETE 미전달을 로그 DELETE 전용 구독으로 보완(단일 채널, 총 5개 바인딩), FULL/DB 변경 없음. Tauri+브라우저 및 네이티브 오프라인 재실행·시작 성능은 수동 확인 필요. |

| 2026-09-19 | 6 | SYNC-03/04 후속: 쓰기 가드에서 Realtime 채널 상태를 분리하고 브라우저 연결·HTTP 실패만 사용. 배지는 오프라인 안내와 “동기화가 잠시 끊겼어요”를 구분하며 오프라인 우선. 채널 오류/시간 초과/종료에도 쓰기 허용, 채널 복구가 HTTP 실패를 지우지 않음, 채널만 끊긴 화면에서 체크의 HTTP 저장 응답까지 반영되는 회귀 테스트 추가. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(core 156 + api 72 + desktop 82 = 310검사). 새 의존성·DB 변경·추가 결정 사항 없음으로 DB 검증 미실행. 이번 수정의 별도 필수 수동 확인 없음(기존 6단계 네이티브 확인은 유지). |

| 2026-09-19 | 7A | SET-01/02/07·AUTH-06 설정 시트, 기기 테마, 주 시작 낙관적 변경/월 캐시 무효화, 삭제 개수·이메일·이해 확인 및 계정 삭제 후 로컬 정리. GOAL-06 delete_goal RPC와 공용 개수 조회 기반 추가. 린트·포맷·타입·314검사 및 DB reset/test(138검사)/types 통과. 설정은 지시서의 SettingsSheet를 채택(화면 스펙의 별도 창과 차이), 삭제 확인은 두 문서 조건을 함께 적용. |

| 2026-09-19 | 7B | SET-03 공용 명령으로 브라우저 단축키·JS macOS 메뉴 연결. 날짜별 마지막 추가 목표/첫 활성 목표 입력 포커스, 편집·창 닫기·종료·최소화 predefined 메뉴 유지. 필수 검사 4종 및 316검사 통과. core:default의 기존 메뉴 권한 사용(새 capability·Rust 변경 없음). 실제 로컬 OTP로 공용 목표 집계 200·계정 삭제 204 확인. |

| 2026-09-22 | 7C | GOAL-03/04/06·TODO-04/06 HEX·공용 개수·목표 삭제 확인/롤백·목표/할 일 정렬 및 연속 실행 취소 검증. 필수 4종 324검사·웹 빌드 통과, 네이티브 편집 메뉴/복사·붙여넣기 유지 확인. dnd-kit 두 직접 의존성 추가, Tauri 권한/Rust 변경 없음. 7단계 체크 완료 및 수동 확인·문서 차이는 위 기록 참조. |

| 2026-09-24 | 7d | F1~F6·TODO-10~12·CAL-02/07·NFR-05: 목록/관리 본문 스크롤, 하루 메뉴 일괄 작업·실행 취소, 400×600 주간 보기, 빈 날짜 도장, 하루 루틴 추가 제거. 기본 검증·338테스트·웹 빌드 통과. 400×600/1120×740·759/760px·다크·고정 헤더/버튼 모의 브라우저 확인. 새 의존성/DB 변경 없음. 문서 차이·분할 요청 제약·사람 확인은 7d 절 참조. |

| 2026-09-25 | 8 | NFR-04/13/14/15 출시 준비(코드): `release.yml`(v* 태그·수동 실행, check 후 macOS 임시 키체인 서명·프로파일·API 키 복원, publishable 키만 허용·service_role 차단, 태그·버전 일치 검사, UTC 빌드 번호, .pkg 7일 보관, 항상 정리), `bump-version.sh`, `site/` 4페이지(다크·모바일, 법적 판단은 `[[TODO]]`)와 `pages.yml`, 최상위 Error Boundary, 출시 런북. 필수 검사 4종 통과(core 156 + api 78 + desktop 108 = 342검사), 웹 빌드 통과, actionlint 1.7.7(shellcheck 0.10.0 포함)·`bash -n scripts/*.sh` 통과. 새 의존성·DB 변경 없음으로 DB 검증 미실행. 사람 확인: 런북 1~7장. |
| 2026-10-04 | 8 | **심사 제출 완료.** Secrets·Variables 등록과 `Release` 첫 실행(v0.1.0 태그 업로드), 클라우드 `nodii` 마이그레이션·SMTP·템플릿 설정, 웹 페이지 게시와 `VITE_*_URL` 연결, 심사 계정·예시 데이터, App Store Connect 입력(스크린샷·개인정보 라벨·심사 노트) 완료. 다른 맥에서 TestFlight 설치 확인과 1주일 실사용(완료 기준 3·4) 통과. 9/26 Guideline 2.1 정보 요청 → `docs/10-app-review-response.md`의 답장과 화면 녹화 제출, **승인 대기 중** |
| 2026-10-09 | v2 M0 | SET-06·MOB-04·NFR-09/16: Expo SDK 57 모바일 앱, Expo Router 단일 스택, core/api 스모크, SecureStore 2KB 왕복·재실행 기록, 한국어 i18n/조사 헬퍼, EAS 3프로필·동일 번들 ID·iOS 16.4 설정. React 19.2.3으로 모노레포를 정렬하고 API peer를 `^19.2.3`으로 넓힘. 필수 4종 350검사·데스크톱 웹 빌드·iOS Hermes 번들(1,238모듈, 3.3MB) 통과. Expo Doctor 20/21(지시서대로 유지한 수동 Metro 설정 경고 1건). 로컬 Simulator 자동 실행은 CLI 활성화 시간 초과와 localhost IPv6 바인딩으로 확정하지 못했으나, EAS 프로젝트·환경 값을 연결해 production 빌드와 TestFlight 설치를 완료했고 실기기에서 Supabase 헬스·2KB SecureStore 왕복·앱 재실행 이전 기록 유지가 모두 성공해 M0 완료. DB 변경 없음으로 DB 검증 미실행. |
| 2026-10-09 | 디자인 후속 | F7~F9·GOAL-01/05·ROUT-01/05/10·SET-01/02/07: 메인 브랜드·여백 제거, 관리/설정 아이콘과 캘린더 헤더 위계 보완, 목표 목록·추가·편집·보관함 4화면 분리, 설정 2열 카드 재설계와 보관함 연결, 루틴 미리보기 제거 및 관리 시트 재설계. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(351검사)·`pnpm build:web` 통과. 1120×740 브라우저에서 메인·설정 시트와 콘솔 오류 없음 확인. 새 의존성·DB 변경 없음으로 DB 검증 미실행. 실제 데이터가 채워진 Tauri 화면과 400×600 창은 사람 확인 필요. |
| 2026-10-09 | 디자인 후속 | TODO-06: 메인 할 일의 삼선 드래그 손잡이와 루틴용 빈 여백을 제거하고, 할 일 행 전체를 포인터·키보드 정렬 영역으로 변경. 목표 관리의 기존 손잡이는 유지. 데스크톱 테스트 110개·타입 검사·변경 파일 포맷 검사 통과. 새 의존성·DB 변경 없음. 실제 Tauri에서 행 드래그 감각과 체크·메뉴 클릭 구분은 사람 확인 필요. |
| 2026-10-09 | 디자인 후속 | TODO-01/06: 입력·편집 필드를 제외한 앱 UI의 텍스트 선택을 막아 `⌘A`·포인터 드래그가 행 정렬과 충돌하지 않게 하고, 빈 할 일 입력에서 Enter를 누르면 저장 없이 닫히도록 변경. `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(353검사)·`pnpm build:web` 통과. 브라우저에서 본문 `user-select: none`·입력 `text`, 본문 `⌘A` 선택 없음과 입력 내부 `⌘A` 교체를 확인. 새 의존성·DB 변경 없음. |
| 2026-10-09 | 디자인 후속 | TODO-06: 메인 할 일 행의 dnd-kit 변환에 세로축 modifier를 적용해 수평 이동과 수평 충돌 계산을 제거. 목표 관리 손잡이 정렬은 기존 동작 유지. 수평값 제거·세로값/크기 보존 단위 테스트를 추가하고 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(354검사)·`pnpm build:web` 통과. 새 의존성·DB 변경 없음. |
| 2026-10-09 | 디자인 후속 | TODO-01/09: 할 일이 없는 날의 중복 안내 문구를 메인 목록에서 제거하고 헤더의 `할 일 없음` 요약과 목표 이름표 추가 동작만 유지. 빈 목록과 숨겨진 항목 회귀 테스트를 갱신하고 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test`(354검사)·`pnpm build:web` 통과. 새 의존성·DB 변경 없음. |

| 2026-10-09 | v2 M1 | AUTH-01/02/03/07/08·SET-05/06·MOB-04/05: iOS 인증·버전/세션 게이트·Provider·시스템 테마·카탈로그·오늘 자리 구현, AppState 갱신과 오프라인 로그아웃 정리. 필수 4종 391검사·DB 145검사/reset/types·보안 advisor·iOS Hermes export 통과. 로컬 시뮬레이터 새 OTP 가입·완전 종료/재실행 세션 유지·로그아웃 확인. API는 최소 버전 키 인자만 변경. expo-font 및 화면 테스트용 Testing Library/jsdom 추가. 네이티브 키보드·토큰 만료 복귀·실기기 TestFlight 확인은 후속 항목. |

| 2026-10-10 | v2 M2a | TODO-01/02/09·GOAL-05·CAL-02/05/07·MOB-02/03/04/05·SET-06: 오늘 날짜 스토어·자정/복귀 갱신, 두 월 캐시 주간 스트립, 목표별 SectionList, 독립 낙관적 체크, 하단 연속 추가 시트·키보드 회피·Modal 토스트 구현. 필수 4종 409검사(Vitest 402 + RNTL 7)·iOS Hermes export 통과. Simulator 3개 추가/체크·날짜 이동·소프트웨어 키보드·라이트/다크, 같은 로컬 계정 맥 브라우저 일치 확인. core/api·DB 스키마 변경 없음. 한국어 하드웨어 Enter 조합 보장은 결정/실기기 확인 필요(M2a 기록 참조). |
| 2026-10-10 | v2 M2a CI 수정 | MOB-02: [BC주의 2026년 가을 시계 되돌리기 폐지](https://archive.news.gov.bc.ca/releases/news_releases_2024-2028/2026CITZ0009-001073.htm)로 11월 1일의 25시간 기대값이 최신 시간대 데이터에서 틀림. Node 24.19.0/tzdb 2026b로 CI와 같은 24시간 수신 실패를 재현하고, DST 테스트만 2025-03-09·2025-11-02로 변경해 23/25시간 검증 유지. 동일 런타임의 자정 테스트 3개, Node 22.23.2의 필수 4종 409검사 및 `pnpm test:coverage` 402검사 통과. 첫 전체 검사에서 데스크톱 시간 초과 등 4개 실패 후 다른 검사 종료 뒤 재실행 통과. pnpm 10.28.0/기존 lockfile로 의존성 설치 복구; 새 의존성·런타임·core/api·DB 변경 없음으로 DB 검증 미실행. |
| 2026-10-10 | 하루 목록 CI 수정 | TODO-01/09: 후속 CI(5b77f68)는 lint·format·typecheck·모바일 49검사를 통과했지만 데스크톱 `DayView.test.tsx`의 초기 추가 버튼 조회 3검사가 실패. 전체 화면의 캘린더까지 반복 조회하던 11곳을 `목표별 할 일 목록` 영역의 `within().findByRole` 헬퍼로 한정하고 역할·접근성 이름·기본 1초 대기 시간·기존 검증 조건을 유지. 임시 진단에서 목표 조회에 850ms 지연을 주면 기존 전체 화면 조회는 동일 오류로 실패, 영역 조회는 2검사 통과(진단 파일 제거). 하루 목록 커버리지 29검사, 필수 4종 409검사 및 전체 커버리지 402검사 통과. 새 의존성·앱 동작·core/api·DB 변경 없음으로 DB 검증 미실행. 원격 반영 뒤 GitHub CI 재확인 필요. |

| 2026-10-10 | v2 M2b | TODO-02/03/04/05·MOB-01/04: 공통 SwipeableRow·400ms 햅틱/메뉴·이름 시트·내일 이동·행별 낙관적 잠금·5초 독립 복원 큐·VoiceOver actions 구현. 필수 4종 433검사(Vitest 413 + RNTL 20)·iOS Hermes export 통과. Simulator 길게 누르기/메뉴 이름 수정·이동/취소·삭제·라이트/다크 확인. 실제 밀기/삭제 복원은 CUA 드래그 반응 미확정으로 미완료, 실기기/VoiceOver/긴 스크롤/한국어 하드웨어 IME는 수동 확인 필요. expo-haptics만 추가; core/api·DB 변경 없음으로 DB 검증 미실행. 보수적 임계값/토큰 해석은 M2b 절 참조. |
| 2026-10-11 | v2 M2b CI 후속 | MOB-01: 모바일 test:coverage에 Jest/RNTL 연결, @babel/runtime ^7.29.7 직접 선언/lockfile 갱신, swipe 값 기반 방향 분리와 leading 단일 계약·3회귀 검사 추가. 기존 AppGate 스플래시 effect 대기 보완. frozen 설치·캐시 없는 native 2스위트/20검사·필수4종 및 CI 동일 루트 coverage 436검사(Vitest 416 + RNTL 20) 통과. 다른 워크스페이스의 동일 실행 실패 없음. GitHub Actions 원격 실행·DB 검증 미실행(DB 변경 없음); 기존 실기기 항목 유지. |
| 2026-10-11 | M2b 후속 CI 테스트 수정 | ROUT-06/07: 첨부 Actions 로그에서 lint·format·typecheck·모바일 83검사 통과, 데스크톱 RoutineEditor 통합 2검사 실패 확인. 두 검사의 반복 역할 조회를 목표별 하루 목록 region으로 한정해 캘린더 전체 탐색 제거. 850ms 초기 조회 지연 진단에서 기존 실패/수정 후 통과 확인(임시 파일 제거). 대기/테스트 제한과 검증 조건 유지. 필수4종 및 루트 coverage 436검사 통과. 제품 코드·의존성·DB·CI 설정 변경 없음, DB 검증 미실행. 수정 커밋의 원격 CI 재확인 필요. |

| 2026-10-11 | v2 M3 | CAL-01/03/04·TODO-05/10/11/12·MOB-01/02/04: 공용 월간/날짜 시트·하루 메뉴·잠금·묶음 복원 구현. 초기 458검사/RNTL 35개 일반 통과 기록은 파일 위치 기준 Babel 헬퍼 해석을 보장하지 못해 철회하고 위 후속 실제 출력으로 정정. 초기 iOS Hermes export 통과. 네이티브 UI 수동 확인은 기존 미완료 상태 유지. |
| 2026-10-11 | v2 M3 후속 | MOB-01·TODO-10/11/12·NFR-12: root Babel runtime 개발 의존성·NODE_PATH 없는 여섯 워크스페이스 해석 검사, 묶음 작업의 진행 중/데이터 변경/준비/저장 실패 안내 구분. 필수4종 통과: 실제 출력 core 156·i18n 5·api 80·desktop 112·mobile Vitest 80, RNTL 3스위트·43개. DB 검증은 변경 없음으로 미실행, 기존 실기기 확인은 유지. |

| 2026-10-12 | M3 CI 하루 목록 시간 초과 후속 | TODO-01: 연속 추가 검사의 반복 역할 조회를 하루 목록 region으로 한정하고 Esc 포커스는 처음 누른 버튼으로 검증. 접근성 이름/검증 조건/기본 대기와 5초 제한 유지. 임시 진단에서 스타일 조회 302→103회, 본문 909→355ms(파일 제거). 필수4종·CI 동일 루트 coverage 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 80, RNTL 3스위트·43개. 제품/CI/의존성/DB 변경 없음, 원격 Actions 재확인 필요. |

| 2026-10-12 | v2 M4 | ROUT-01~10·TODO-04·MOB-01/04: 루틴 혼합 목록·주월 집계, 행별 로그/건너뛰기 실행 취소, 관리·편집·범위·종료 시트 구현. 임시 진입점은 오늘 목록 하단. 필수4종 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 91, RNTL 5스위트·63개. iOS Hermes export 4.7MB 통과. core/api/DB·의존성 변경 없음. Simulator.app 부재로 네이티브 흐름·실기기/기기 간 검증은 대기. |

| 2026-10-12 | v2 M4 후속 | ROUT-05/07/10·MOB-01: 할 일과 같은 withParticle 조사 적용, 완료/건너뛰기/취소 단위 검사, 관리 줄의 편집·종료 선언 공유 및 none 모드의 leading 0개 계약 추가. 필수4종 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 106, RNTL 5스위트·64개. 의존성·core/api/DB 변경 없음, 실기기 확인은 유지. |

| 2026-10-12 | M4 CI 데스크톱 드래그 검사 후속 | TODO-06: DayView 드래그 검사의 초기 버튼/그룹 조회를 하루 목록 region으로 한정. 850ms 응답 지연 진단에서 수정 전 동일 조회 오류, 수정 후 통과(진단 파일 제거). 기본 대기·검증 조건 유지. 필수4종·루트 coverage 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 106, RNTL 5스위트·64개. 제품·CI·DB·의존성 변경 없음, 원격 Actions 확인 필요. |
| 2026-10-12 | M4 CI 인라인 수정 검사 후속 | TODO-03: 첨부 Actions 로그에서 lint·format·typecheck 통과와 DayView 인라인 제목 수정 검사의 5초 시간 초과 확인. 반복 역할·레이블 탐색을 하루 목록 region으로 한정하고 Esc·빈 제목 취소, Enter 저장 및 기본 대기·5초 제한 유지. 캐시된 pnpm 10.28.0으로 필수4종·CI 동일 루트 coverage 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 106, RNTL 5스위트·64개. 제품·CI·DB·의존성 변경 없음으로 DB 검증 미실행, 원격 Actions 확인 필요. |

| 2026-10-12 | v2 M5 | SYNC-03/04·AUTH-03/06·SET-01/02/07·GOAL-01~07·MOB-01/04: 기존 실시간 구독/AppState 복귀·NetInfo 쓰기 차단·사용자별 AsyncStorage 캐시/만료 토큰 오프라인 읽기·설정/기기 테마/계정 삭제·목표 관리/보관/HEX/단일 행 정렬 구현. 필수4종·루트 coverage 통과: core 156·i18n 5·api 80·desktop 112·mobile Vitest 121, RNTL 8스위트·77개. iOS Hermes export 4.8MB. 직접 의존성 3개 추가, core/api/DB 변경 없음. Simulator 경로 부재로 기기 간 동기화·비행기 모드 재실행·실제 삭제/제스처 검증은 대기. 문서 차이/URL 설정은 M5 기록 참조. |

| 2026-10-12 | M5 죽은 코드 정리 | SYNC-04: (b)를 선택해 실제 화면에서 쓰이지 않는 writeDisabled와 전용 3검사를 삭제하고 각 화면의 기존 !online 및 쓰기 잠금 판정을 유지. NetInfo 연결/복구/해제 검사는 유지. 필수4종 통과: 실제 출력 core 156·i18n 5·api 80·desktop 112·mobile Vitest 118, RNTL 8스위트·77개. 새 의존성·DB·화면 동작 변경 없음. 추가 결정·수동 확인 사항 없음. |

| 2026-10-12 | M5 CI 체크/가져오기 검사 후속 | TODO-02/10/12·SYNC-02: 첨부 Actions 로그에서 lint·format·typecheck 통과와 DayView.test.tsx의 초기 체크 버튼 조회 실패/하루 가져오기 5초 시간 초과 확인. 두 검사의 조회를 목록·main·실제 menu 영역에 한정하고 가져오기 활성 상태에서 원본 캐시를 캡처하도록 보완. 초기 월 요청 850ms 지연 진단에서 기존 체크 조회 실패를 재현했고 수정 후 두 검사 통과(2 passed, 27 skipped; 임시 파일 제거). 기본 대기·5초 제한과 롤백/재시도/보관·완료·8일 전 제외 검증 유지. 필수4종·루트 coverage 통과: 실제 출력 core 156·i18n 5·api 80·desktop 112·mobile Vitest 118, RNTL 8스위트·77개. 제품·CI·의존성·core/api·DB 변경 없음으로 DB 검증 미실행. 푸시 후 원격 CI 재확인 필요. |

| 2026-10-12 | v2 M6 | MOB-01/04·NFR-09/12/16·SET-05/07·AUTH-06/08: 불투명 iOS 아이콘/스플래시·기기별 첫 안내/빈 상태·ErrorBoundary/초기 대기 제한·캐시 오류 정규화·실제 법적 링크/iOS FAQ·양 버전 정책 도우미·iOS 런북/심사 초안 구현. 필수4종 563검사(core156·i18n5·api80·desktop112·mobile Vitest123·RNTL87), 버전 스크립트4검사·bash -n·Hermes export(4,800,268bytes) 통과. 폰트4개 6,318,784bytes, export11,144,030bytes; 실제 설치/프레임 미측정. EAS production 0.1.0(5) 빌드 성공·IPA20,388,201bytes/앱 페이로드42,698,061bytes·최소iOS16.4/기존번들ID 확인. TestFlight 제출/설치·실기기 E2E·법적/버전 결정은 대기. 새 의존성·DB 변경 없음으로 DB 검증 미실행. |

| 2026-10-12 | M6 폰트·환경 예시 후속 | NFR-04·SET-07: 사용자 지시로 Pretendard 정적 400/500/600/700 네 벌을 Adobe-KR-9 상용 한글2,780자+원본 비한글3,164자 기준으로 subset. 합계6,318,784→3,011,192bytes(52.35% 감소), 앱/공유168파일의 AST/원문·Intl615문자 검사 신규 누락0·기존 ⌄/☰ fallback 유지, 5,944코드포인트/네 벌의 윤곽·폭 해시·정적weight 검증. 재현 scripts/subset.js·FontTools4.61.1 임시 venv 도구·tokens.md §7/런북 갱신. export11,144,030→7,836,393bytes, Hermes4,800,223bytes. mobile .env.example의 배포5항목을 desktop처럼 빈 값+주석으로 통일(배포별 값은 local/EAS에서 설정), 앱 기본 링크 동작 유지. 필수4종 실제 출력 core156·i18n5·api80·desktop112·mobile Vitest123·RNTL10스위트87=563검사 통과, 신규음절 누락 거부/예시5항목 빈 값 검사 통과. 앱/프로젝트 의존성·DB 변경 없음으로 DB검증 미실행. 기존 EAS0.1.0(5) IPA는 서브셋 전 결과이며 새 네이티브 빌드/정적폰트·fallback 실기기 확인은 미실행. |

| 2026-10-19 | v2 M7 | TODO-01/02/09~12·MOB-02~05: W/M 상단 줄·보이는 하루 메뉴·캘린더 동반 스크롤/축 분리·목표 + 인라인 연속 추가·파란 포커스 제거·상태 표시줄 배경 수정. 필수4종 564검사(core156·i18n5·api80·desktop112·mobile Vitest122·RNTL89)와 iOS Hermes export(1,799모듈·약4.8MB) 통과. 의존성·core/api·DB 변경 없음으로 DB 검증 미실행. 이전 요구사항/시안 차이·실기기 스크롤/키보드/제스처·다크 확인은 M7 절에 기록. |

| 2026-10-19 | iOS Simulator ATS 연결 수정 | MOB-01 개발 검증 지원: `ios` 스크립트에 `--localhost`를 추가해 자동 선택된 LAN IP의 HTTP 개발 서버가 ATS에 차단되는 오류를 피하고, README에 Metro 재시작·실기기 실행 구분 안내 추가. 필수4종 통과(core156·i18n5·api80·desktop112·mobile Vitest122·RNTL89=564검사), `ios --help`에서 옵션 전달 확인. RNTL의 act 경고는 남음. sandbox의 CoreSimulatorService 접근 제한으로 실제 Simulator 재연결 미확인. 새 의존성·DB·배포 보안 설정 변경 없음으로 DB 검증 미실행. |

| 2026-10-19 | iOS Simulator 실행 단순화 | MOB-01 개발 검증 지원: `pnpm --filter @nodii/mobile ios`에 IPv4 우선(`NODE_OPTIONS=--dns-result-order=ipv4first`)·Expo Go(`--go`)·캐시 초기화(`--clear`)를 포함하고 기존 `--ios --localhost` 유지. README의 수동 IPv4 명령을 통합 실행 안내로 정리. 필수 `pnpm lint`·`pnpm format:check`·`pnpm typecheck`·`pnpm test` 통과(564검사), `ios --help`로 옵션 전달 확인. 기존 RNTL act 경고 유지. 이번 변경 후 Simulator 실제 실행은 미실행이며 사용자 재시작 확인 필요. 새 의존성·제품/설계 변경·DB 변경 없음으로 DB 검증 미실행. |

| 2026-10-19 | M7 빈 날 문구 후속 | TODO-01/09: 사용자 요청으로 모바일 빈 날 안내와 해당 여백·미사용 i18n 키를 제거하고 목표 + 추가·활성 목표가 없는 상태의 설정 안내는 유지. 기존 회귀 검사와 모바일 화면 스펙 갱신. pnpm lint·format:check·typecheck·test 564검사 통과. 새 의존성·DB 변경 없음으로 DB 검증 미실행. 단계 지시서의 빈 날 안내 유지보다 이번 사용자 요청을 우선. 실기기 화면 확인은 미실행. |

| 2026-10-27 | v2 M8 | GOAL-02/03·TODO-01/02/04·CAL-02/07·ROUT-01/02/05/08·AUTH-01·SET-02/05·MOB-01/02/04·NFR-04: 양 앱 v2 토큰·알약/원형 UI·공용 싹이 체크/목표 색 도장·ExtraBold 적용, 화면별 49개 커밋. 필수4종 581검사(core167·i18n5·api80·desktop115·mobile Vitest123·RNTL12스위트91)·core 커버리지(문장99.57%/분기99.08%)·5종 폰트 검사·웹 빌드·iOS Hermes export 통과. 데스크톱 모의 데이터 라이트/다크·400×600 확인, 모바일 실제 화면/기기 접근성·모션은 미실행. react-native-svg15.15.4만 추가. DB/API/Tauri·기능/문구 변경 없음으로 DB 검증 미실행. 화면별 시안 차이·문서 정합성·실기기 항목은 M8 절 참조. |

| 2026-10-27 | M8 사용자 검토 후속 | CAL-03/07·TODO-10·GOAL-04: 월간/주간 오늘 chip 알약·날짜 헤더 ‹ › ⋯ 순서·점6개 손잡이/이름표 정렬·주석 마침표 수정, 최소 창 문서를 사용자 확정 400×600으로 정정. 항목별 5개 커밋, 필수4종 581검사 통과. 모의 데이터 1120×740 라이트·400×600 다크에서 알약·순서·손잡이 중심0px 확인. 새 의존성·DB/API/모바일 변경 없음, DB 검증/네이티브 실행 미실행. |

| 2026-10-27 | M8 모바일 시안 비교 후속 | MOB-01/04/05·CAL-03·SET-02·GOAL-04·ROUT-02/10·AUTH-01·TODO-10: v1 시안12장과 모바일 실제 컴포넌트 웹 비교, 날짜 대비/설정 SVG·관리/시트 글자 버튼·설정 행 정렬/레이블·목표 보관함·루틴 카드/편집·메뉴/밀기 아이콘·추가 날짜 아이콘·로그인 여백 수정. 총18개 커밋. 필수4종 581검사·iOS Hermes export 통과. 새 의존성·core/API/DB/desktop 변경 없음, DB 검증 미실행. 웹 비교의 iOS 키보드/실제 밀기 한계·문서 우선 차이는 M8 후속 절 참조. |

| 2026-10-27 | M8 모바일 오늘 알약 후속 | MOB-04·CAL-03: 사용자 결정대로 주간/월간 오늘 버튼을 chip 회색 알약으로 변경, 모바일 화면 스펙·토큰 사용처·기존 시안 차이 기록 정정. UI/문서 2개 커밋. 필수4종 581검사·모바일 관련49검사 통과. 새 의존성·DB/API/desktop 변경 없음, DB 검증 및 화면 실행/iOS export 재검증 미실행. Expo Go 수동 확인 필요. |

| 2026-10-27 | M8 모바일 실행 취소 파란 글자 후속 | TODO-04·MOB-04: 공용 Toast 실행 취소를 기존 toastAction 파란색으로 변경, DESIGN/토큰 예외/공통·모바일 스펙과 기존 시안 차이 기록 정정. 라이트/다크 대비9.50:1/5.29:1. UI/문서2개 커밋. 필수4종581검사·모바일 관련49/큐2검사 통과. 새 의존성·DB/API/desktop 변경 없음, DB 및 화면 실행/iOS export 재검증 미실행. Expo Go 수동 확인 필요. |

| 2026-10-27 | M8 모바일 월간 가변 주수 후속 | CAL-01·MOB-02: 모바일 월간/날짜 시트를 필요한4~6주로 표시하고 42칸 조회/캐시와 데스크톱은 유지. 모델/UI/문서3개 커밋, 경계 모델10·네이티브4 검사 추가, 기존42칸 실패3개 재현 후 수정. 필수4종595검사·iOS Hermes export 통과. 웹 실컴포넌트4/5/6주 배치 확인. 새 의존성·core/API/DB/desktop 변경 없음, DB 검증 미실행. Expo Go/실기기 확인 필요. |

| 2026-10-27 | M8 모바일 로그인 시안 후속 | AUTH-01·MOB-05: 사용자 결정으로 모바일 제목/가입 안내/10분·스팸함 도움말과 브랜드 간격·세로 배치를 시안에 맞춤. 구현/문서2개 커밋. 인증19·i18n5·필수4종595검사·폰트5종·iOS Hermes export 통과. 390×844 라이트/다크·코드 단계·320×600 넘침 확인. 새 의존성·DB/API/desktop 변경 없음, DB 검증 미실행. Expo Go 키보드·Dynamic Type·VoiceOver 수동 확인 필요. |

| 2026-10-27 | M8 데스크톱 로그인 시안 후속 | AUTH-01/07: 코드 발송 제목·이메일 강조/스팸함 안내·브랜드/코드 칸 배치·왼쪽 이메일 변경/오른쪽 분:초 재전송 안내 적용. 구현/문서2개 커밋. 인증9·필수4종595검사·웹 빌드 통과. 880×600 라이트/일부 코드·400×600 다크/긴 이메일/키보드 포커스 확인. 새 의존성·DB/API/Tauri 변경 없음, DB 검증 미실행. 기존 최대380px·box 비활성 토큰 유지, 실제 Tauri VoiceOver·IME 수동 확인 필요. |

| 2026-10-27 | M8 데스크톱 이메일 입력 안내 후속 | AUTH-01: 모바일과 같은 Nodii 시작하기·가입 안내·10분/스팸함 도움말 적용, 코드/심사 계정 단계에서는 도움말 숨김. 구현/문서2개 커밋. 인증9·필수4종595검사·웹 빌드 통과. 880×600 라이트·400×600 다크 줄바꿈/넘침 확인. 새 의존성·DB/API/모바일 변경 없음, DB 검증 미실행. 실제 Tauri VoiceOver·IME 수동 확인 필요. |

| 2026-10-27 | M8 모바일 코드 입력 안내 후속 | AUTH-01/07·MOB-05: 코드를 보냈어요·이메일 강조/스팸함 안내·왼쪽 이메일 변경/오른쪽 분:초 안내 및 재전송 글자 버튼 반영. 구현/문서2개 커밋. 인증19·i18n5·필수4종595검사·폰트5종·iOS Hermes export 통과. 390×844 라이트/일부 코드·320×600 다크/긴 이메일 넘침 확인. 새 의존성·DB/API/desktop 변경 없음, DB 검증 미실행. Expo Go 키보드·Dynamic Type·VoiceOver 수동 확인 필요. |

| 2026-10-27 | M8 모바일 코드 라벨 숨김 후속 | AUTH-01·MOB-05: 시각적인 인증 코드 라벨 한 줄 제거, TextInput의 6자리 인증 코드 접근성 레이블·시각 슬롯 접근성 숨김 유지. 구현/문서2개 커밋. 인증19·필수4종595검사 통과. 새 의존성·DB/API/desktop 변경 없음, DB 검증 및 화면 실행/iOS export 재검증 미실행. Expo Go 라벨 부재·VoiceOver 입력 이름 수동 확인 필요. |

| 2026-10-27 | M8b | CAL-02: 일부 완료일의 완료 목표 색 계산·씨앗 채움·흰/먹색 남은 개수와 그림자 규칙을 양 앱에 적용. 모델 앱별/렌더 앱별/기록5개 커밋. 필수4종620검사(25개 추가)·웹 빌드·iOS Hermes export 통과. 데스크톱 월간/좁은 주간·실제 iOS 주간/월간 라이트/다크·전체 완료 전환 확인, 임시 파일4개 정리·앱/테마 복원. core/API/DB·새 의존성/토큰/HEX 변경 없음. DB 검증 미실행, OS 대비 높이기/VoiceOver/실기기 확인은 수동 항목. |

| 2026-10-28 | 모바일 월간 보기 유지 | MOB-02·CAL-03: 새 브랜치 feat/mobile-keep-month-view에서 날짜/오늘 선택 시 W/M 상태 유지, 선택 날짜·표시 월만 갱신. 초기 M3 자동 접기 규칙을 사용자 결정으로 대체하고 요구사항/화면 스펙/진행 기록 갱신. 구현/문서2개 커밋. 변경 전3개 실패 재현, 오늘 화면 네이티브51·필수4종622검사 통과(2개 추가). 새 의존성·DB/API/desktop 변경 없음, DB 및 화면 실행/iOS export 검증 미실행. Expo Go에서 M 유지·W 전환 수동 확인 필요. |

| 2026-10-28 | CI 인증 테스트 시간 초과 후속 | AUTH-03: main 92c0117의 첨부 Actions 로그에서 lint·포맷·타입 검사는 통과했고 AppGate 로그인→로그아웃 검사가 coverage 실행 중 기본 5초 제한으로 실패했다. feat/ci-auth-gate에서 설정 버튼 탐색을 banner, 이메일·로그아웃 탐색을 설정 dialog로 한정해 캘린더 버튼 반복 탐색 비용을 줄였다. OTP 입력·클릭·캐시/세션 삭제·자동 갱신 중지/재시작·재로그인 검증과 기본 제한은 유지했다. 수정 전 로컬 단독 coverage는 통과해 CI 시간 초과 자체는 재현하지 못했다. 수정 후 AppGate coverage 13개·필수4종·CI 동일 루트 test:coverage 622개(core167·i18n5·api80·desktop128·mobile Vitest137/RNTL105) 통과. pnpm10.28.0 임시 PATH 사용, 기존 RNTL act 경고 유지. 새 의존성·제품/설계/DB 변경 없음으로 DB 검증 미실행. GitHub Actions 원격 재실행·실제 앱 확인은 미실행. |

| 2026-10-28 | i18n I1 | SET-06: 계획 문서 단독 커밋 후 데스크톱 38파일 문구를 카탈로그로 추출(새195·기존139 고유 키), 요일/프리셋/링크/검증 키와 오류 수준 한글 린트 적용. 기존 한국어 기대값 유지·카탈로그9검사 추가, 필수4종631검사·웹 빌드 통과. 통일 후보와 조사 수치 차이는 I1 보고에 기록. workspace i18n 연결만 추가, DB·네이티브 화면/메뉴바·원격 CI 검증 미실행. |

| 2026-10-28 | I1 업데이트 안내 후속 | SET-06: 데스크톱 안내의 누락된 마침표를 전용 app.update.instruction 키로 복원하고 mobile.update.title 값 유지. UpdateRequired 렌더 회귀 검사1개를 수정 전 실패/수정 후 통과로 검증, 후보1행과 키 집계(새196·재사용138) 갱신. 필수 lint·format:check·typecheck·test632개 통과. 새 의존성·DB 변경·추가 결정 없음, DB/실제 Tauri 화면/웹 빌드/원격 CI 검증은 이번 수정에서 미실행. |

| 2026-10-29 | i18n I2 | SET-06: 계획 문서 단독 첫 커밋 후 로케일 저장소·대체/복수형·날짜/요일·기기 언어 설정·App 구독·메뉴 중복 방지·번들 언어 선언 구현. 기존 한국어 기대값 유지, 필수4종659검사(core167·i18n25·api80·desktop145·mobile Vitest137/RNTL105)·웹 빌드 통과. useMemo6 대 실제3 차이·OS언어4조합 미검증은 I2 보고 참조. 스토어 빌드 APPLE_TEAM_ID 미설정으로 중단. 새 의존성·mobile/core/api/DB 변경 없음, DB/실제 Tauri·원격 CI 미실행. |

| 2026-10-29 | i18n I3 | SET-06·ROUT-10: I2 병합 main에서 feat/i18n-i3-english 생성, 헬퍼→영역별 번역→타입/검사→pseudo→영어 전용 레이아웃→기록 순서. 493기본/8단수 키와 자리표시자·한글 잔존 검사, 필수4종674검사·웹 빌드 및 프로덕션 pseudo 비활성 확인 통과. Chrome 모의 데이터로 1120/400px 영어·pseudo·한국어 순회, 보관함/개수 로딩 후 삭제 설명도 보강. 한국어 카탈로그·기존 한국어 기대값·모바일/core/api/DB 변경 및 새 의존성 없음. 실제 Tauri·네이티브 메뉴·OS 날짜 입력·원어민 검수·DB/원격 CI는 보고서 수동/미실행 항목 참조. |

| 2026-10-29 | I3 영어 문구 재검토 | SET-06·ROUT-09/10: 검수 표 중심으로 11항목 재검토(7수정·4유지), 연결된 영어28키의 종료/적용 시점·부분 성공·지난 기록·루틴 상태·로그인 안내 등을 명확하게 수정. 한국어 카탈로그와 기존 테스트 파일 변경 없음. 필수4종674검사·영어/pseudo 1120/400px 28캡처 통과(최종 오류/가로 넘침0). 용어집·I3 보고서에 근거와 결과 반영. 새 의존성·UI/모바일/API/DB 코드 변경 없음, DB/서명·웹 프로덕션 재빌드/iOS/원격 CI 검증은 후속에서 미실행. |
| 2026-10-29 | 신규 가입 기본 목표 현지화 | AUTH-04·SET-06: 데스크톱 OTP에 현재 언어 전달, 가입 트리거에서 영어 Todos/한국어 할 일 생성. 기존 목표·두 인자 API·한국어 카탈로그/기존 기대값 유지. 필수4종681검사·격리 로컬 DB reset/test159검사/types·보안 진단·실제 Auth HTTP 가입 통과. 새 의존성 없음. 원격 마이그레이션 우선 적용·Tauri 신규 계정 수동 확인·I5 모바일 연결은 [보고서](14-i18n-default-goal-report.md) 참조. |
| 2026-10-29 | 기본 목표 현지화 원격 적용 | AUTH-04·SET-06: 사용자 요청으로 원격 nodii에 20261029212430 한 개 적용. 이력·트리거·권한 및 가입 5조건/이름 보존 검증 통과, 임시 데이터 ROLLBACK 확인. 가입 트리거 실행 권한 경고 해소, 기존 별도 보안 진단 2개 유지. 앱/SQL 변경과 새 의존성 없음, 이전 전체 테스트는 반복하지 않고 원격 검증과 문서 검사 실행. |
| 2026-10-29 | i18n I4 | AUTH-01/04·SET-06·NFR-13/15: main 6f21b5e에서 I3/기본 목표 병합 확인 후 시작. 병기 메일·로컬 두 템플릿 실제 수신/인증, 미서명 앱 언어 plist·격리 Tauri 영어/한국어 날짜/메뉴·Todos 가입·English 영속화 확인. 영어 스토어 3안/글자 수·2880×1800 6장과 생성기를 git 제외 폴더에 작성, 런북/보고서 갱신. 필수4종681검사·DB reset/test159검사/types 통과. 새 의존성·앱/카탈로그/스키마/버전 변경 없음. 클라우드/스토어/GitHub 설정·태그/업로드/push 미실행. 원본 구성/원시 viewport 차이와 사람 확인은 I4 보고 참조. |
| 2026-10-29 | I4 메일/강조색 후속 | AUTH-01·SET-06: 메일 첫 문장을 “위 6자리”로 수정하고 로컬 가입/로그인 재수신·인증 확인. 원본 6장의 제목 강조색 측정/메타데이터·장별 생성기 반영, 2880×1800 영어 6장 재생성과 이미지/픽셀 검증. 필수4종681검사(초기 SettingsLanguage 5초 시간 초과 후 같은 명령 재실행 통과)·DB reset/test159검사/types 통과. 새 의존성·제품 UI/스키마·원격 설정 변경 없음, store-assets 커밋/push 없음. |

| 2026-10-30 | I5 iOS 영어 지원 | SET-06·AUTH-04·CAL-01·ROUT-10: 기기 언어·영속화·라우트/토스트 갱신, 날짜/규칙 공유·OTP 언어·네이티브 번들/권한 문구·Hermes Intl 호환, 영어/pseudo 시뮬레이터 검수·영어 스토어12장(git 제외). 필수4종698검사·iOS export/introspect/임시 prebuild 통과. expo-localization만 직접 추가. 기존 한국어 값/기대값 보존, DB/API 변경 없음. TestFlight/VoiceOver 음성·실제 가입/메일·스토어 출시 절차는 I5 보고서와 런북에 사람 항목으로 기록. |

| 2026-10-30 | I5 반복 영어 후속 | ROUT-10·SET-06: 모바일 Daily/단수 간격 문구·데스크톱 세그먼트 전용 키와 capitalize 제거, 규칙 요약 Every day 및 한국어 기존501값/기대값 보존. 영어 UI 회귀2검사와 필수4종700검사 통과. iOS 영어03 두 장 실제 네이티브 재캡처·이미지 검수/12장 검증·나머지10장 SHA-256 동일. 새 의존성·DB 변경 없음, DB/서명빌드/실기기/원격 CI 미실행. I5 보고서 §9 참조. |

| 2026-10-30 | 데스크톱 트랙패드 경계 동작 | F1·NFR-05: 전역 overscroll-behavior:none으로 경계 튕김·상위 스크롤 전파 차단, 기존 목록/시트/로그인 스크롤 유지. 지정 pnpm10.28.0으로 필수4종700검사·웹 빌드 통과(기존 500KB 청크 경고 유지). 새 의존성·DB/Tauri 변경 없음으로 DB 검증 미실행. 실제 Tauri 트랙패드·키보드·드래그 자동 스크롤은 미검증. Safari16 이전 WebView는 해당 CSS 미지원이며, 16.4 이전의 비스크롤 영역 경계 동작에도 알려진 제약이 있어 구형 macOS WebView는 별도 확인 필요(WebKit Safari16.0·16.4 릴리스 노트). |


### 2026-12-30 Sentry 앱 모니터링

- [x] macOS React 및 iOS Expo 앱의 오류·추적·구조화 로그·마스킹된 Replay 초기화 연결.
- [x] 실제 양 앱 테스트 오류 수신 및 원본 TSX 프레임 확인, 데스크톱 운영 소스맵 업로드·새 오류 복원 확인.
- [x] 배포용 공개 DSN·환경·릴리스 및 소스맵 설정 준비, 사용자 결정으로 배포 보류.
- [x] 오류·크래시만 보내도록 축소: Replay·추적·로그·세션·breadcrumb 끄기, UUID 가리기, 설정 스위치, 개인정보처리방침 초안.
- [ ] iOS 운영 Hermes/dSYM 검증, TestFlight에서 네이티브 크래시 내용과 스위치 끄기 확인.
- [x] 개인정보처리방침 시행일 입력(2027-01-01), GitHub/EAS build token 등록.
- [ ] App Store 개인정보 라벨 수정.

커밋 전 검토에서 모바일 transaction 전체 필터와 인증 키 표기 변형 처리를 보완하고 회귀 검증을 추가했습니다. 상세 변경·검증·운영 반영 절차와 한계는 [Sentry 설정](17-sentry-setup.md)에 기록합니다. 기존 외부 오류 미기록 방침은 이번 Sentry 도입 요청에 따라 마스킹·필터를 거친 보고로 변경했습니다. DB 변경은 없습니다.
