const sensitiveKey =
  /^(authorization|cookie|setcookie|password|passwd|accesstoken|refreshtoken|token|secret|email|apikey)$/i;

// breadcrumbs에는 버튼 이름(할 일 제목 포함)과 요청 주소가 담길 수 있어 통째로 버린다.
const droppedKeys = new Set(['user', 'request', 'extra', 'breadcrumbs']);

// 소스맵을 찾는 debug ID도 UUID 모양이라 가리면 원본 코드 위치를 복원할 수 없다.
// sdkProcessingMetadata는 SDK가 전송 전에 지우는 내부 객체다.
const untouchedKeys = new Set(['debug_meta', 'debug_id', 'sdkProcessingMetadata']);

function isSensitiveKey(key: string): boolean {
  // SDK의 dotted header 속성과 앱의 camelCase/snake_case에 같은 규칙을 적용한다.
  const field = key.split('.').at(-1) ?? key;
  return sensitiveKey.test(field.replace(/[-_]/g, ''));
}

/** 오류에 인증 정보나 계정·항목 ID가 섞여도 두 앱에서 같은 규칙으로 가린다. */
export function redactTelemetry<T>(value: T): T {
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[^\s"',;]+/gi, 'Bearer [Filtered]')
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[Filtered]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[Filtered]')
      .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g, '$1')
      .replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, '[Filtered]') as T;
  }
  if (Array.isArray(value)) return value.map(redactTelemetry) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !droppedKeys.has(key.toLowerCase()))
        .map(([key, entry]) => {
          if (untouchedKeys.has(key)) return [key, entry];
          return [key, isSensitiveKey(key) ? '[Filtered]' : redactTelemetry(entry)];
        }),
    ) as T;
  }
  return value;
}
