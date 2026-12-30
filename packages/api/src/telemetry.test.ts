import { describe, expect, it } from 'vitest';
import { redactTelemetry } from './telemetry';

describe('redactTelemetry', () => {
  it('masks credentials and identity in nested events without changing the source', () => {
    const event = {
      user: { email: 'private@example.com' },
      request: { headers: { Authorization: 'Bearer private' } },
      extra: { todo: 'private todo' },
      exception: { values: [{ type: 'Error', value: 'Failed for private@example.com' }] },
      breadcrumbs: [{ category: 'ui.click', message: 'button[aria-label="private todo"]' }],
      contexts: { response: { access_token: 'private', status_code: 401 } },
    };
    const result = redactTelemetry(event);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.exception.values[0]).toEqual({ type: 'Error', value: 'Failed for [Filtered]' });
    expect(result).not.toHaveProperty('breadcrumbs');
    expect(result.contexts.response.status_code).toBe(401);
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

  it('masks account and item UUIDs but keeps source map debug IDs', () => {
    const id = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';
    const event = {
      event_id: '3f2504e04f8941d39a0c0305e82c3301',
      message: `todo_${id} failed at https://example.com/avatars/${id}/photo.jpg?token=x`,
      debug_meta: { images: [{ type: 'sourcemap', debug_id: id }] },
    };
    const result = redactTelemetry(event);
    expect(result.message).toBe(
      'todo_[Filtered] failed at https://example.com/avatars/[Filtered]/photo.jpg',
    );
    expect(result.event_id).toBe(event.event_id);
    expect(result.debug_meta).toEqual(event.debug_meta);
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
