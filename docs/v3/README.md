# v3 소셜 — 작업 지시서

> 기준: `docs/16-v3-social-plan.md`(결정 D1~D34, 요구사항 SOC-, 단계 §8). 화면: `docs/design/`의 v3 절. 규칙: `AGENTS.md` "소셜 (v3)".
> 사람이 단계 하나씩 지시서를 넘겨줍니다. **지시서에 없는 다음 단계 일은 미리 하지 않습니다.**

## 단계

| 단계 | 지시서 | 내용 | 상태 |
| --- | --- | --- | --- |
| S0 | [`S0-spikes.md`](S0-spikes.md) | 실기기 스파이크 4개(유니버설 링크, macOS 로컬 알림, iOS 푸시, 사진 업로드) | 완료 |
| S1 | [`S1-db.md`](S1-db.md) | DB: 테이블·enum·RLS·RPC·Storage 정책·pgTAP, API 조회의 `user_id` 필터 | 완료 |
| S2 | [`S2-profile.md`](S2-profile.md) | 소셜 플래그·탭바 뼈대·프로필 탭·ID·프로필 편집·사진 자르기·설정 이동·초대 링크·기본 공개 범위 | 완료 |
| S3 | [`S3-follow.md`](S3-follow.md) | 팔로우·친구 찾기·팔로잉/팔로워 목록·팔로워 내보내기·차단·차단 목록·프로필 신고와 신고 메일 | 로컬 완료 · 실기기·메일 확인 대기 |
| S4 | [`S4-friends-day.md`](S4-friends-day.md) | 목표 공개 범위·`GoalMark`·iOS 목표 편집 하위 화면·색상 선택기·월 제목 오늘 버튼·아바타 줄·친구 하루·오늘에 보일 사람·사람 하루 페이지 본문·할 일 신고 | 구현 · 두 개발 앱 교차 확인 대기 |
| S5 | [`S5-reactions-notifications.md`](S5-reactions-notifications.md) | 반응 하트·알림 생성 트리거·알림 탭·설정 > 알림(사람별 친구 완료 알림) | 구현 · 네이티브 앱 교차 확인 대기 |
| S6 | [`S6-push.md`](S6-push.md) | iOS 원격 푸시(토큰·`send-push` 함수·3시간 제한·조용한 시간)·macOS 로컬 알림·알림 권한 흐름 | 구현 · 서명 빌드와 TestFlight 확인 대기 |
| S7 | [`S7-launch.md`](S7-launch.md) | A(Codex): 약관·개인정보처리방침 초안·앱 안 약관 동의·0.3.0·심사 데모 스크립트·런북 / B(사람): 스테이징 확인의 날·운영 적용·심사·출시 | A 구현 · B 대기 |
| S8 | [`S8-v3.1-fixes.md`](S8-v3.1-fixes.md) | v3.1 TestFlight 피드백 16개: 캘린더 이번 달만·입력칸 강조 제거·할 일 입력 목표 색 밑줄·설정 ID 안내 제거·macOS 토스트/창 위 선/프로필 버튼/달 이동 버튼/사진 자르기·iOS 오늘 머리와 큰 아바타/친구 하루 빈 공간/기본 공개 범위 줄 | 구현 · 네이티브 앱 교차 확인 대기 |

S0과 S1은 서로 기다리지 않습니다. S0은 사람이 실기기로 확인해야 하는 일이 많고, S1은 로컬 Supabase만 있으면 됩니다.

S2 이후 지시서는 앞 단계 보고(특히 S0의 "안 되는 것과 대안")를 반영해서 씁니다.

## 진행 기록

단계를 끝내면 한 줄씩 추가합니다: 날짜 · 단계 · 브랜치/PR · 한 줄 요약 · 남은 결정.

| 날짜 | 단계 | 브랜치 / PR | 요약 | 남은 결정 |
| --- | --- | --- | --- | --- |
| 2026-11-11 | 준비 | `docs/v3-impl-prep` | AGENTS.md·`docs/design/` v3 반영, S0·S1 지시서 | S1 "결정이 필요한 사항" 참고 |
| 2026-11-11 | S1 | `feat/s1-db` | 소셜 DB·RLS·RPC와 개인 조회 범위 적용, 로컬 pgTAP 342개 통과 | S2 사진 삭제, 배포 전 최소 앱 버전 확인 |
| 2026-11-11 | S1 리뷰 | `feat/s1-db` | 팔로우 Realtime 제외 및 앱이 앞으로 올 때 다시 조회하도록 명세, ADR-017 갱신 | — |
| 2026-11-12 | S0 | `docs/s0-results` · [사이트 PR #54](https://github.com/anderpudding/nodii/pull/54) | 실기기에서 네 항목의 S0 기준 충족 | S2 사진 EXIF 전체 제거, S6 macOS 최초 알림 권한 확인 |
| 2026-11-13 | S2 | `feat/s2-profile` | macOS·iOS 프로필·사진·초대 링크·설정 및 소셜 탭 뼈대, S1 스키마 유지 | 서명 빌드의 유니버설 링크는 S3와 함께 확인 |
| 2026-11-13 | S3 | `feat/s3-follow` | 팔로우·친구 찾기·차단·프로필 신고, macOS 개발 앱과 iOS 시뮬레이터에서 계정 간 확인 | 실제 Resend 메일·서명 빌드 HTTPS 링크 |
| 2026-11-13 | S3 리뷰 | `feat/s3-follow` | macOS·iOS 팔로워 내보내기와 차단 테스트를 분리하고 누락된 조회 모의 응답 추가 | — |
| 2026-11-13 | S4 | `feat/s4-friends-day` | 공개 범위·친구의 하루·오늘에 보일 사람·할 일 신고, §1.5 pgTAP 347개 | 두 개발 앱 교차 확인과 VoiceOver 실조작 |
| 2026-11-13 | S4 CI | `feat/s4-ci` | 할 일 삭제·복원, 목표 삭제, 차단·신고 테스트의 검색 범위를 좁혀 CI 대기 중 불필요한 달력 검사를 줄임 | GitHub Actions에서 재검증 |
| 2026-11-14 | S5 | `feat/s5-notifications` | 하트·세 종류의 실시간 알림·전체/사람별 설정, pgTAP 379개 및 로컬 세 계정 검증 | 두 네이티브 개발 앱의 §6 교차 확인 |
| 2026-11-14 | S5 리뷰 | `feat/s5-notifications` | 시간대 규칙 변경 전 날짜로 자정·주 시작 테스트를 고정하고 프로필을 읽을 수 없는 발신자의 알림을 제외 | — |
| 2026-11-14 | S6 | `feat/s6-push` | 토큰 이전 RPC, Expo 발송, iOS 권한과 응답, macOS 로컬 알림. pgTAP 397개와 로컬 dry-run 통과 | TestFlight 수신과 서명한 macOS의 실제 배너·클릭 확인 |
| 2026-11-14 | S7 A | `release/v3` · `release/v3-legal` | 앱 안 약관 안내, 0.3.0, 심사 문서 및 재실행 가능한 데모 SQL. 사이트 초안은 `release/v3-legal`에 분리. 기본 검사·로컬 pgTAP 397개 통과, 데스크톱 미리보기와 iOS 시뮬레이터에서 A의 아바타 줄·친구 하루·알림 확인 | 시행일·법률 검토, 푸시 토큰 라벨, B의 별도 로그인 필요 여부 |
| 2026-11-16 | S7 B1 | 스파이크 + TestFlight(iOS·macOS) | 스테이징 확인의 날 체크리스트 전부 통과(초대 링크·신고 메일·S4·S5·S6 실기기, 소셜 끄기) | B2 운영 적용, 출시 날짜에 맞춰 약관 시행일 확정 |
| 2026-11-24 | S8 | `feat/s8-v3.1-fixes` | 양쪽 앱의 TestFlight 화면 피드백 16개 반영, 표시 버전 0.3.1 | 개발 앱·TestFlight에서 창 제어 영역, 4·5·6주 달력, 친구 하루와 큰 글자 설정 확인 |
| 2026-11-25 | S8 CI | `feat/s8-ci-db-port` | pgTAP 작업에서 빈 DB 포트를 골라 시작·테스트에 공유하고 바인딩 충돌을 재시도 | GitHub Actions에서 확인 |
| 2026-12-06 | v3.2 iOS 피드백 | `fix/ios-v3-feedback` | iOS 메뉴(목표·루틴 관리 진입, 고른 지난 날짜에서 가져오기)·시트 배경 흐리기·키보드 위 입력 줄·토스트 밀어 닫기·친구의 빈 목표 숨기기. 요구사항 v2.1(F10~F15), 설계서 v1.6 | 실기기 확인. macOS 가져오기 전환과 `OVERDUE_LOOKBACK_DAYS`·`['overdue']`·`planOverdueMove` 제거 |
| 2026-12-16 | v3.2 macOS 피드백 | `fix/macos-v3-feedback` | macOS 하루 메뉴의 비활성 이유 문구 삭제, 고른 지난 날짜에서 가져오기(7일 일괄 폐지), 친구의 빈 목표 숨기기, 프로필 탭 하위 화면의 돌아가기 버튼을 창 맨 윗줄로. 요구사항 F16 | 실기기(개발 앱) 확인 |
| 2026-12-16 | 정리 | `fix/macos-v3-feedback` | 7일 가져오기 코드 삭제: `planOverdueMove`·`overdueRange`·`OVERDUE_LOOKBACK_DAYS`(core), `listOverdue`·`useOverdueTodos`·`useImportOverdue`·`['overdue']` 캐시(api·두 앱) | — |
| 2026-12-31 | macOS 리뷰 수정 | `fix/desktop-p2-polish` · PR #94 | 메뉴 항목에 마우스가 올라가 있어도 키보드 포커스 링 유지(DESIGN.md §7) | 실제 macOS 앱에서 혼합 입력 확인 |
| 2026-12-31 | iOS 디자인 점검 P1 | `fix/mobile-p1-polish` | 입력칸 입력 중 표시를 두 앱 모두 2px 밑줄로 통일(일반 칸 `ink`, 할 일 칸 목표 색), 알림 필터·알림 줄의 누르는 영역 44pt, 설정 "개인정보" 제목, 큰 글자의 W/M, 빠진 누름 피드백. 떠 있는 탭바와 흰 스위치 손잡이를 디자인 문서에 반영 | `docs/16-v3-social-plan.md` D20의 "유리 없는 고정 탭바" 문구 갱신 |
| 2026-12-31 | iOS 디자인 점검 P2 | `fix/mobile-p2-polish` | 친구 찾는 중 표시, 빈 ID 칸 안내를 중립 색으로, 서버가 거절한 이메일 형식 안내(두 앱), 팔로우 목록 전환의 VoiceOver 이름, 실행 중 글자 크기를 바꿔도 잘리지 않게 다시 그리기, 다크 모드의 시트·토스트·페이지 그림자 | — |
| 2026-12-31 | iOS P2 리뷰 수정 | `fix/mobile-p2-polish` · PR #96 | 공통 `Text`에서 글자만 다시 측정해 글자 크기 변경 시 선택 날짜·캘린더·입력 상태와 프로필 저장 성공·실패 처리를 유지(CAL-01, SOC-01, NFR-12). 날짜 보존·저장 실패 안내·저장 후 이동 회귀 테스트 추가 | 실제 iPhone에서 Dynamic Type 변경 확인 |
