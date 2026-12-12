import { signRequest } from '../lib/sign.js';
import { ProductError, type ActorCtx, type ProductKey } from './types.js';

export type FetchLike = typeof fetch;

export interface ProductHttpClientOptions {
  product: ProductKey;
  baseUrl: string;
  secret: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export class ProductHttpClient {
  private readonly product: ProductKey;
  private readonly baseUrl: string;
  private readonly secret: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(opts: ProductHttpClientOptions) {
    this.product = opts.product;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.secret = opts.secret;
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  public async request<T>(opts: {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    pathWithQuery: string;
    body?: unknown;
    ctx: ActorCtx;
  }): Promise<T> {
    const rawBody = opts.body !== undefined ? JSON.stringify(opts.body) : '';
    const timestamp = Math.floor(Date.now() / 1000);
    const signed = signRequest(
      {
        timestamp,
        requestId: opts.ctx.requestId,
        actor: opts.ctx.actor,
        method: opts.method,
        pathWithQuery: opts.pathWithQuery,
        rawBody,
      },
      this.secret
    );

    const headers: Record<string, string> = {
      ...signed.headers,
    };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${opts.pathWithQuery}`, {
        method: opts.method,
        headers,
        body: opts.body !== undefined ? rawBody : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const isTimeout = name === 'TimeoutError' || name === 'AbortError';
      throw new ProductError({
        product: this.product,
        code: isTimeout ? 'PRODUCT_TIMEOUT' : 'PRODUCT_UNREACHABLE',
        message: isTimeout
          ? `${this.product} request timed out after ${this.timeoutMs}ms`
          : `Unable to reach ${this.product} service`,
        retryable: true,
        cause: err,
      });
    }

    if (!response.ok) {
      let code = `PRODUCT_HTTP_${response.status}`;
      let message = `${this.product} returned HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as {
          error?: { code?: string; message?: string };
          code?: string;
          message?: string;
        };
        if (errJson.error?.code) code = errJson.error.code;
        else if (errJson.code) code = errJson.code;
        if (errJson.error?.message) message = errJson.error.message;
        else if (errJson.message) message = errJson.message;
      } catch {
        // Response body was not JSON
      }

      throw new ProductError({
        product: this.product,
        statusCode: response.status,
        code,
        message,
        retryable: response.status >= 500 || response.status === 429,
      });
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }
}
