# Sentry 설정과 운영 반영

## 연결 범위

조직은 `nodii`이고, macOS React/WebView 오류는 `nodii-desktop`, iOS Expo/React Native 오류·네이티브 크래시는 `nodii-mobile`로 보냅니다. 데스크톱 Rust 셸의 panic/native crash 수집은 이번 React SDK 설정에 포함되지 않습니다.

- `apps/desktop/src/lib/sentry.ts`: 진입점의 첫 import. React 19 오류 훅, 브라우저 추적, 마스킹된 Replay, 구조화 로그.
- `apps/mobile/lib/sentry.ts`: Expo Router 진입점의 첫 import. Router 추적, root wrapper, 기존 ErrorBoundary 보고, 네이티브 Replay 및 크래시 수집. Expo Go에서는 네이티브 수집·Replay를 사용하지 않습니다. 새 네이티브 빌드가 필요합니다.
- `packages/api/src/telemetry.ts`: 두 앱의 이벤트·로그·추적에서 user/request/extra를 제외하고, 이메일·Bearer/JWT·URL 쿼리와 fragment 및 이름이 알려진 인증 필드를 가립니다. 임의의 모든 개인정보를 검출하는 기능은 아니므로 사용자 본문을 로그에 넣지 않습니다. 모바일 transaction 전체에도 `beforeSendTransaction`을 적용하며, camelCase/snake_case와 dotted header 속성의 인증 키를 같은 규칙으로 가립니다. 콘솔 로그 자동 전송을 끄고 고정 문구의 SDK 초기화 로그만 보냅니다.
- Replay는 텍스트·입력·이미지를 마스킹합니다. 벡터도 모바일에서 가립니다. 새 UI·커스텀 네이티브 뷰는 출시 전 마스킹을 직접 확인합니다.

샘플링: 개발 추적 1.0, 운영 추적 0.1. Nodii 조직의 SDK 권장값을 조회해 일반 Replay 0.1, 오류 발생 Replay 1.0으로 설정했습니다. 추적 헤더를 Supabase에 추가하지 않습니다. SDK 11의 `dataCollection`으로 데스크톱 요청 본문·헤더·쿠키·쿼리·자동 사용자 정보 수집을 끕니다. 모바일은 `sendDefaultPii: false`를 사용합니다.

## 로컬 개발

각 앱의 `.env.example`에 Sentry 키 이름이 있습니다. Git에서 제외되는 `.env.development.local`을 두 앱에 생성해 개발 DSN을 설정했습니다. 기존 `.env.local`·`.env.production.local`은 변경하지 않았습니다. DSN이 없으면 SDK는 초기화되지 않습니다.

```sh
pnpm dev
pnpm --filter @nodii/mobile exec expo run:ios
```

앱은 Supabase 설정도 기존대로 필요합니다. Sentry 인증 토큰을 `VITE_*` 또는 `EXPO_PUBLIC_*` 변수에 넣지 않습니다. CLI 로그인 토큰은 로컬 검증에서만 메모리로 전달했고, CI용 토큰으로 저장하지 않았습니다.

## macOS 운영 빌드

`.github/workflows/release.yml`에 공개 DSN·`production` 환경·커밋 SHA 기반 release를 연결했습니다. DSN은 GitHub 변수 `VITE_SENTRY_DSN`으로 바꿀 수 있습니다. Vite 플러그인은 인증된 빌드에서 숨겨진 소스맵을 생성하고 업로드 후 배포 출력에서 지웁니다. Tauri CSP는 해당 조직의 ingest 호스트와 Replay worker의 blob만 허용하도록 확장했습니다.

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

Apple privacy manifest에 crash/performance/diagnostic data와 SDK가 요구하는 API 사용 사유를 추가했습니다. 출시 전 개인정보처리방침과 App Store 개인정보 공개 항목에 Sentry 및 Replay 수집 내용이 맞는지 확인합니다.

## 검증 및 다음 단계

SDK 통합 후 lint·format:check·typecheck·전체 테스트 831개가 통과했습니다. 데이터베이스 변경은 없으므로 DB reset/test/types는 실행하지 않았습니다.

- 데스크톱 개발 앱 오류: [NODII-DESKTOP-1](https://nodii.sentry.io/issues/7925616302/), `Sentry test error desktop 20261230-0911`. 초기화 로그·추적·Replay ID 수신도 확인했습니다.
- 운영 소스맵: 로컬 Vite 운영 빌드에서 실제 업로드 성공을 확인했습니다. 새 오류 [NODII-DESKTOP-2](https://nodii.sentry.io/issues/7925625691/)에서 축소된 번들의 원본 `src/main.tsx` 오류 줄과 주변 코드가 복원됐습니다. 업로드한 map 파일은 배포 출력에서 삭제됐습니다.

운영 반영은 build token 등록, 실제 기기에서 Replay 마스킹 확인, 새 배포 후 테스트 오류 수신 및 원본 프레임 확인 순서입니다. 앱 배포·스토어 제출·Git push는 별도 승인 후 진행합니다.

공식 문서: [React](https://docs.sentry.io/platforms/javascript/guides/react/), [Expo](https://docs.sentry.io/platforms/react-native/guides/expo/), [Vite 소스맵](https://docs.sentry.io/platforms/javascript/guides/react/sourcemaps/uploading/vite/).

- iOS 개발 앱: iOS 27.0 iPhone 18 Pro 시뮬레이터에서 실제 네이티브 빌드 성공(0 errors, 2 build-script warnings). [NODII-MOBILE-2](https://nodii.sentry.io/issues/7925630464/), `Sentry test error mobile 20261230-0911`의 원본 `_layout.tsx` 줄·주변 코드와 네이티브 release `com.sungjunlee.Nodii@0.3.3+1`을 확인했습니다. 초기화 로그와 Replay ID도 연결됐습니다.
- iOS Replay ID 연결까지 확인했으나 시뮬레이터의 비디오 인코더 경고가 있어 영상 재생·개인정보 마스킹 품질은 실기기 확인이 필요합니다. 개발 빌드에서 app hang 진단도 수집됐습니다. 운영 장애로 판정하지 않았습니다.
- iOS navigation trace `/`의 서버 수신을 확인했습니다(`a8e25660533d4f21ac794cc104cc8389`). 초기 테스트 동안 열린 navigation span은 개발 세션 재실행 뒤 조회됐습니다. 폰트·환경 복원 후 동일한 navigation integration을 명시적으로 등록해 SDK 자동 탐색의 5초 제한 이후에도 연결되도록 보완했습니다. 임시 오류 제거 후 최종 앱의 새 초기화 로그 및 `index` navigation trace(219ms, `50be5e8245a44cfda44510ba20e93750`)도 수신했습니다.
- iOS 운영 Hermes source maps/dSYM 업로드 스크립트는 생성됐지만 EAS 운영 빌드 및 운영 이벤트의 symbolication은 실행하지 않았습니다. build token 등록과 실기기 검증 후 진행합니다.
- 두 앱의 임시 검증 컴포넌트는 제거했습니다. 테스트 이슈는 확인 가능한 상태로 남겨두었습니다.
- 사용자는 이번 작업을 코드와 설정 안내까지 완료하고 운영 배포를 보류하기로 선택했습니다. GitHub/EAS의 토큰 등록, Git push, 스토어 업로드는 하지 않았습니다.

최종 검증에서도 `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`(831개)가 모두 통과했습니다. 최종 데스크톱 운영 번들·소스맵 업로드와 모바일 Hermes 번들·소스맵 export도 검증했습니다. 새 런타임 의존성은 `@sentry/react`와 `@sentry/react-native`, 새 개발 의존성은 `@sentry/vite-plugin`입니다. 모두 각 플랫폼 수집과 소스맵 업로드에 필요합니다. `@sentry/cli`의 설치 스크립트를 pnpm 허용 목록에 추가했습니다.
