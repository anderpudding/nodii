# Sentry 설정과 운영 반영

## 연결 범위

조직은 `nodii`이고, macOS React/WebView 오류는 `nodii-desktop`, iOS Expo/React Native 오류·네이티브 크래시는 `nodii-mobile`로 보냅니다. 데스크톱 Rust 셸의 panic/native crash 수집은 이번 React SDK 설정에 포함되지 않습니다.

- `apps/desktop/src/lib/sentry.ts`: React 19 오류 훅과 처리되지 않은 오류를 보냅니다.
- `apps/mobile/lib/sentry.ts`: 화면 오류와 iOS 네이티브 크래시를 보냅니다. Expo Go에서는 켜지지 않습니다.
- 두 앱의 `lib/error-reporting.ts`: 설정의 "오류 보고 보내기" 스위치. 기본은 켜짐이고 기기별로 저장합니다. 끄면 바로 멈추고 다음 실행 때도 초기화하지 않습니다. 저장된 선택을 읽지 못하면 그 실행에서는 보내지 않습니다.
- `packages/api/src/telemetry.ts`: 두 앱의 JS 오류에서 user/request/extra/breadcrumbs를 버리고 이메일·Bearer/JWT·URL 쿼리와 fragment·UUID·이름이 알려진 인증 필드를 가립니다. 소스맵에 필요한 `debug_meta`는 건드리지 않습니다. 모든 개인정보를 찾아내지는 못하므로 오류 메시지에 사용자 본문을 넣지 않습니다.

**오류와 크래시만 보냅니다(2026-12-30 결정).** Replay, 성능 추적, 로그, 세션 집계, 앱 멈춤 진단, breadcrumb는 끕니다. breadcrumb에는 버튼 이름으로 할 일 제목이, 요청 주소로 계정 ID가 들어갈 수 있습니다. 다시 켜려면 개인정보처리방침과 App Store 라벨도 함께 바꿔야 합니다.

iOS 네이티브 크래시는 JS `beforeSend`를 거치지 않습니다. 그래서 네이티브 쪽은 수집 항목 자체를 끄고, SDK가 붙이는 설치 ID는 모두 같은 값(`anonymous`)으로 덮습니다. 이 때문에 Sentry의 "영향받은 사용자 수"는 쓸 수 없습니다.

Sentry 조직 설정에서 Data Scrubber와 Prevent Storing of IP Addresses를 켰습니다(2026-12-30).

## 로컬 개발

개발 빌드는 DSN이 있어도 아무것도 보내지 않습니다. 수신 확인은 TestFlight 빌드로 합니다. 각 앱의 `.env.example`에 Sentry 키 이름이 있습니다. Git에서 제외되는 `.env.development.local`을 두 앱에 생성해 개발 DSN을 설정했습니다. 기존 `.env.local`·`.env.production.local`은 변경하지 않았습니다. DSN이 없으면 SDK는 초기화되지 않습니다.

```sh
pnpm dev
pnpm --filter @nodii/mobile exec expo run:ios
```

앱은 Supabase 설정도 기존대로 필요합니다. Sentry 인증 토큰을 `VITE_*` 또는 `EXPO_PUBLIC_*` 변수에 넣지 않습니다. CLI 로그인 토큰은 로컬 검증에서만 메모리로 전달했고, CI용 토큰으로 저장하지 않았습니다.

## macOS 운영 빌드

`.github/workflows/release.yml`에 공개 DSN·`production` 환경·커밋 SHA 기반 release를 연결했습니다. DSN은 GitHub 변수 `VITE_SENTRY_DSN`으로 바꿀 수 있습니다. Vite 플러그인은 인증된 빌드에서 숨겨진 소스맵을 생성하고 업로드 후 배포 출력에서 지웁니다. Tauri CSP에는 해당 조직의 ingest 호스트만 추가했습니다.

출시 전에 GitHub Actions secret `SENTRY_AUTH_TOKEN`을 등록합니다. `nodii-desktop` 소스맵 업로드에 필요한 권한의 Sentry organization build token을 사용합니다. 릴리스 워크플로는 토큰이 없으면 업로드 전에 실패하도록 했습니다. 토큰은 빌드 프로세스 환경에만 전달됩니다.

로컬 운영 빌드는 다음처럼 환경을 전달합니다. 인증 토큰은 안전한 셸 환경에 먼저 설정하고 저장소에 기록하지 않습니다.

```sh
VITE_SENTRY_DSN='<desktop DSN>' \
VITE_SENTRY_ENVIRONMENT=production \
VITE_SENTRY_RELEASE="nodii-desktop@$(git rev-parse HEAD)" \
pnpm build:web
```

## iOS 운영 빌드

`eas.json`의 모든 프로필에 공개 DSN과 환경을 연결했습니다. development는 development, preview/staging은 preview, production은 production 환경입니다. 네이티브 SDK 기본 release/dist를 유지해 빌드별 버전과 소스맵 식별이 일치하게 합니다. 특별히 release를 재정의할 때는 SDK와 업로드 설정을 함께 맞춥니다.

Expo Sentry 플러그인과 Metro debug ID serializer를 설정했습니다. 새 네이티브 빌드에서 JavaScript/Hermes 소스맵과 iOS debug symbols 업로드 스크립트가 생성됩니다. EAS의 development·preview·production 환경마다 `SENTRY_AUTH_TOKEN`을 secret으로 등록합니다. 토큰을 app.json이나 eas.json에 넣지 않습니다.

Apple privacy manifest에 crash/other diagnostic data와 SDK가 요구하는 API 사용 사유를 추가했습니다. App Store 개인정보 라벨은 두 앱 모두 진단 → 크래시 데이터·기타 진단 데이터, 앱 기능 목적, 추적 안 함으로 신고합니다. `site/privacy.html`은 `main`에 병합되면 바로 게시됩니다. 시행일은 2027년 1월 1일입니다.

## 검증 및 다음 단계

> 아래는 2026-12-30 첫 설정 때의 기록입니다. 이후 Replay·추적·로그를 껐으므로 관련 확인 항목은 더 이상 필요하지 않습니다.

SDK 통합 후 lint·format:check·typecheck·전체 테스트 831개가 통과했습니다. 데이터베이스 변경은 없으므로 DB reset/test/types는 실행하지 않았습니다.

- 데스크톱 개발 앱 오류: [NODII-DESKTOP-1](https://nodii.sentry.io/issues/7925616302/), `Sentry test error desktop 20261230-0911`. 초기화 로그·추적·Replay ID 수신도 확인했습니다.
- 운영 소스맵: 로컬 Vite 운영 빌드에서 실제 업로드 성공을 확인했습니다. 새 오류 [NODII-DESKTOP-2](https://nodii.sentry.io/issues/7925625691/)에서 축소된 번들의 원본 `src/main.tsx` 오류 줄과 주변 코드가 복원됐습니다. 업로드한 map 파일은 배포 출력에서 삭제됐습니다.

운영 반영은 build token 등록, 실제 기기에서 네이티브 크래시 내용과 스위치 확인, 새 배포 후 테스트 오류 수신 및 원본 프레임 확인 순서입니다. 앱 배포·스토어 제출·Git push는 별도 승인 후 진행합니다.

공식 문서: [React](https://docs.sentry.io/platforms/javascript/guides/react/), [Expo](https://docs.sentry.io/platforms/react-native/guides/expo/), [Vite 소스맵](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/uploading/vite/).

- iOS 개발 앱: iOS 27.0 iPhone 18 Pro 시뮬레이터에서 실제 네이티브 빌드 성공(0 errors, 2 build-script warnings). [NODII-MOBILE-2](https://nodii.sentry.io/issues/7925630464/), `Sentry test error mobile 20261230-0911`의 원본 `_layout.tsx` 줄·주변 코드와 네이티브 release `com.sungjunlee.Nodii@0.3.3+1`을 확인했습니다. 초기화 로그와 Replay ID도 연결됐습니다.
- iOS Replay ID 연결까지 확인했으나 시뮬레이터의 비디오 인코더 경고가 있어 영상 재생·개인정보 마스킹 품질은 실기기 확인이 필요합니다. 개발 빌드에서 app hang 진단도 수집됐습니다. 운영 장애로 판정하지 않았습니다.
- iOS navigation trace `/`의 서버 수신을 확인했습니다(`a8e25660533d4f21ac794cc104cc8389`). 초기 테스트 동안 열린 navigation span은 개발 세션 재실행 뒤 조회됐습니다. 폰트·환경 복원 후 동일한 navigation integration을 명시적으로 등록해 SDK 자동 탐색의 5초 제한 이후에도 연결되도록 보완했습니다. 임시 오류 제거 후 최종 앱의 새 초기화 로그 및 `index` navigation trace(219ms, `50be5e8245a44cfda44510ba20e93750`)도 수신했습니다.
- iOS 운영 Hermes source maps/dSYM 업로드 스크립트는 생성됐지만 EAS 운영 빌드 및 운영 이벤트의 symbolication은 실행하지 않았습니다. build token 등록과 실기기 검증 후 진행합니다.
- 두 앱의 임시 검증 컴포넌트는 제거했습니다. 테스트 이슈는 확인 가능한 상태로 남겨두었습니다.
- 사용자는 이번 작업을 코드와 설정 안내까지 완료하고 운영 배포를 보류하기로 선택했습니다. GitHub/EAS의 토큰 등록, Git push, 스토어 업로드는 하지 않았습니다.

최종 검증에서도 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`(831개)가 모두 통과했습니다. 최종 데스크톱 운영 번들·소스맵 업로드와 모바일 Hermes 번들·소스맵 export도 검증했습니다. 새 런타임 의존성은 `@sentry/react`와 `@sentry/react-native`, 새 개발 의존성은 `@sentry/vite-plugin`입니다. 모두 각 플랫폼 수집과 소스맵 업로드에 필요합니다. `@sentry/cli`의 설치 스크립트를 pnpm 허용 목록에 추가했습니다.
