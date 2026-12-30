const sensitiveKey =
  /^(authorization|cookie|setcookie|password|passwd|accesstoken|refreshtoken|token|secret|email|apikey)$/i;

function isSensitiveKey(key: string): boolean {
  // SDK의 dotted header 속성과 앱의 camelCase/snake_case에 같은 규칙을 적용한다.
  const field = key.split('.').at(-1) ?? key;
  return sensitiveKey.test(field.replace(/[-_]/g, ''));
}

/** 오류·로그·추적에 인증 정보가 섞여도 두 앱에서 같은 규칙으로 가린다. */
export function redactTelemetry<T>(value: T): T {
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[^\s"',;]+/gi, 'Bearer [Filtered]')
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[Filtered]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[Filtered]')
      .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/g, '$1') as T;
  }
  if (Array.isArray(value)) return value.map(redactTelemetry) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !['user', 'request', 'extra'].includes(key.toLowerCase()))
        .map(([key, entry]) => [key, isSensitiveKey(key) ? '[Filtered]' : redactTelemetry(entry)]),
    ) as T;
  }
  return value;
}
