import { describe, expect, it } from 'vitest';
import { redactTelemetry } from './telemetry';

describe('redactTelemetry', () => {
  it('masks credentials and identity in nested events without changing the source', () => {
    const event = {
      user: { email: 'private@example.com' },
      request: { headers: { Authorization: 'Bearer private' } },
      extra: { todo: 'private todo' },
      exception: { values: [{ type: 'Error', value: 'Failed for private@example.com' }] },
      breadcrumbs: [{ data: { access_token: 'private', status_code: 401 } }],
    };
    const result = redactTelemetry(event);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.exception.values[0]).toEqual({ type: 'Error', value: 'Failed for [Filtered]' });
    expect(result.breadcrumbs[0]?.data.status_code).toBe(401);
    expect(event.user.email).toBe('private@example.com');
  });

  it('redacts inline bearer/JWT credentials and URL query/fragment values', () => {
    const result = redactTelemetry({
      message: 'Bearer abc-secret eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature',
      url: 'https://example.com/rest/v1/todos?title=private#secret',
      count: 0,
      data: null,
    });
    expect(result.message).toBe('Bearer [Filtered] [Filtered]');
    expect(result.url).toBe('https://example.com/rest/v1/todos');
    expect(result.count).toBe(0);
    expect(result.data).toBeNull();
  });

  it('redacts camelCase credentials and SDK header attributes in transaction payloads', () => {
    const transaction = {
      type: 'transaction',
      user: { id: 'private-user' },
      request: { url: 'https://example.com?token=private-query' },
      tags: { Email: 'private-address' },
      contexts: { trace: { trace_id: 'trace-123', span_id: 'span-456' } },
      spans: [
        {
          data: {
            accessToken: 'private-access',
            refresh_token: 'private-refresh',
            apiKey: 'private-api-key',
            'http.request.header.Authorization': 'private-header',
            'http.request.header.set-cookie': 'private-cookie',
            status_code: 200,
          },
        },
      ],
    };
    const result = redactTelemetry(transaction);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.contexts.trace).toEqual(transaction.contexts.trace);
    expect(result.spans[0]?.data.status_code).toBe(200);
    expect(result.type).toBe('transaction');
  });
});
