import type { ApiErrorBody } from '@ridefood/types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly errors?: Record<string, string[]>;
  readonly body: ApiErrorBody;

  constructor(body: ApiErrorBody, status = 500) {
    super(body.message || 'Request failed');
    this.name = 'ApiClientError';
    this.status = status;
    this.code = body.code;
    this.errors = body.errors;
    this.body = body;
    // Giữ prototype đúng khi transpile (instanceof trên web/Hermes)
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
