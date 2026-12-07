import {
  ApiClientErrorPayload,
  ApiErrorCode,
  AsyncOperationKey,
  AsyncRequestState,
  CompareInvestigationsRequest,
  GenerateReportRequest,
  StartInvestigationRequest,
  UpdateFindingRemediationRequest,
} from '../types/api';

const FQDN_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{2,80}$/;

const DEFAULT_TIMEOUT_MS = 20000;

export class ApiClientError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;
  public readonly retryable: boolean;
  public readonly fieldErrors?: Record<string, string>;
  public readonly requestId?: string;
  public readonly timestamp: string;

  constructor(payload: ApiClientErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.code = payload.code;
    this.status = payload.status;
    this.retryable = payload.retryable;
    this.fieldErrors = payload.fieldErrors;
    this.requestId = payload.requestId;
    this.timestamp = payload.timestamp;
  }

  toPayload(): ApiClientErrorPayload {
    return {
      code: this.code,
      status: this.status,
      message: this.message,
      fieldErrors: this.fieldErrors,
      retryable: this.retryable,
      requestId: this.requestId,
      timestamp: this.timestamp,
    };
  }
}

export function sanitizeDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

/**
 * Validates and normalizes a configured backend API base URL.
 * Rejects protocol-relative URLs, embedded credentials, unsafe schemes,
 * and placeholder `.example` remote hostnames so GhostTrace never dials a fake MCP URL.
 */
export function resolveConfiguredApiBaseUrl(rawOverride?: string): string {
  const raw = (rawOverride ?? import.meta.env.VITE_API_BASE_URL ?? '').trim();
  if (!raw) return '';

  // Allow relative same-origin proxy paths like "/api" or "/api/v1"
  if (raw.startsWith('/')) {
    if (raw.startsWith('//')) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        status: 400,
        message: 'Backend API base path must not use protocol-relative "//" prefixes.',
        retryable: false,
        timestamp: new Date().toISOString(),
      });
    }
    return raw.replace(/\/+$/, '');
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'VITE_API_BASE_URL must be a relative path (e.g. "/api") or valid HTTP(S) URL.',
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Backend API base URL scheme must be https: or http:.',
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  if (parsed.username || parsed.password) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Credentials must never be embedded in frontend API URLs.',
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  if (parsed.hostname.endsWith('.example')) {
    throw new ApiClientError({
      code: 'BACKEND_NOT_CONFIGURED',
      status: 503,
      message:
        'Refusing connection to placeholder .example hostname. Configure VITE_API_BASE_URL to your real backend proxy (e.g. "/api").',
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

export function isBackendProxyConfigured(rawOverride?: string): boolean {
  try {
    return resolveConfiguredApiBaseUrl(rawOverride).length > 0;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Request Validators                                                         */
/* -------------------------------------------------------------------------- */

export function validateIdentifier(id: string, fieldLabel = 'investigationId'): string {
  const trimmed = id.trim();
  if (!trimmed || !SAFE_ID_REGEX.test(trimmed)) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: `Invalid ${fieldLabel} format.`,
      fieldErrors: { [fieldLabel]: `Must be 2-80 alphanumeric, dash, or underscore characters.` },
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }
  return trimmed;
}

export function validateStartInvestigationRequest(
  req: StartInvestigationRequest
): StartInvestigationRequest {
  const fieldErrors: Record<string, string> = {};
  const normalizedDomain = sanitizeDomainInput(req.targetDomain);

  if (!normalizedDomain || !FQDN_REGEX.test(normalizedDomain)) {
    fieldErrors.targetDomain =
      'Enter a valid fully qualified domain name (e.g., organization.example).';
  }

  if (!req.consentConfirmed) {
    fieldErrors.consentConfirmed =
      'Explicit owner authorization attestation is required before starting.';
  }

  const sanitizedEmails: string[] = [];
  for (const email of req.authorizedEmails ?? []) {
    const clean = email.trim().toLowerCase();
    if (!clean) continue;
    if (!EMAIL_REGEX.test(clean)) {
      fieldErrors.authorizedEmails = `Invalid authorized email address: ${clean}`;
      break;
    }
    if (!sanitizedEmails.includes(clean)) {
      sanitizedEmails.push(clean);
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0];
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: firstMsg,
      fieldErrors,
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  return {
    ...req,
    targetDomain: normalizedDomain,
    authorizedEmails: sanitizedEmails,
    organizationName: req.organizationName.trim(),
    authorizationRef: req.authorizationRef.trim(),
    scopeNotes: req.scopeNotes.trim(),
  };
}

export function validateCompareRequest(
  req: CompareInvestigationsRequest
): CompareInvestigationsRequest {
  const baselineInvestigationId = validateIdentifier(
    req.baselineInvestigationId,
    'baselineInvestigationId'
  );
  const targetInvestigationId = validateIdentifier(
    req.targetInvestigationId,
    'targetInvestigationId'
  );

  if (baselineInvestigationId === targetInvestigationId) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Select two distinct investigation IDs to compare.',
      fieldErrors: {
        targetInvestigationId: 'Target investigation must differ from baseline.',
      },
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }

  return { baselineInvestigationId, targetInvestigationId };
}

export function validateGenerateReportRequest(req: GenerateReportRequest): GenerateReportRequest {
  const investigationId = validateIdentifier(req.investigationId, 'investigationId');
  if (req.format !== 'pdf' && req.format !== 'markdown' && req.format !== 'json') {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      status: 400,
      message: 'Unsupported report export format requested.',
      fieldErrors: { format: 'Must be pdf, markdown, or json.' },
      retryable: false,
      timestamp: new Date().toISOString(),
    });
  }
  return { ...req, investigationId };
}

export function validateFindingRemediationRequest(
  req: UpdateFindingRemediationRequest
): UpdateFindingRemediationRequest {
  return {
    ...req,
    investigationId: validateIdentifier(req.investigationId, 'investigationId'),
    findingId: validateIdentifier(req.findingId, 'findingId'),
    note: req.note?.trim(),
  };
}

/* -------------------------------------------------------------------------- */
/* Error Normalization & Loading Lifecycle State Tracker                      */
/* -------------------------------------------------------------------------- */

function mapHttpStatusToCode(status: number): ApiErrorCode {
  if (status === 400 || status === 422) return 'VALIDATION_ERROR';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 408 || status === 504) return 'TIMEOUT';
  if (status === 502) return 'UPSTREAM_MCP_ERROR';
  if (status === 503) return 'BACKEND_NOT_CONFIGURED';
  return 'INTERNAL_ERROR';
}

export function normalizeApiError(err: unknown): ApiClientError {
  if (err instanceof ApiClientError) return err;

  if (err instanceof DOMException && err.name === 'AbortError') {
    return new ApiClientError({
      code: 'TIMEOUT',
      status: 408,
      message: 'Backend API request timed out while waiting for passive OSINT response.',
      retryable: true,
      timestamp: new Date().toISOString(),
    });
  }

  if (err instanceof TypeError) {
    return new ApiClientError({
      code: 'NETWORK_ERROR',
      status: 0,
      message: 'Unable to reach GhostTrace backend API. Verify the server proxy is running.',
      retryable: true,
      timestamp: new Date().toISOString(),
    });
  }

  return new ApiClientError({
    code: 'INTERNAL_ERROR',
    status: 500,
    message: err instanceof Error ? err.message : 'Unexpected API client failure.',
    retryable: false,
    timestamp: new Date().toISOString(),
  });
}

type StateListener = () => void;

const INITIAL_OPERATION_STATE: AsyncRequestState = {
  status: 'idle',
  data: null,
  error: null,
  startedAt: null,
  completedAt: null,
};

class ApiOperationTracker {
  private states = new Map<AsyncOperationKey, AsyncRequestState>();
  private listeners = new Set<StateListener>();

  getState<T = unknown>(key: AsyncOperationKey): AsyncRequestState<T> {
    return (this.states.get(key) as AsyncRequestState<T> | undefined) ??
      (INITIAL_OPERATION_STATE as AsyncRequestState<T>);
  }

  isAnyLoading(): boolean {
    for (const st of this.states.values()) {
      if (st.status === 'loading') return true;
    }
    return false;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const l of this.listeners) l();
  }

  async track<T>(key: AsyncOperationKey, executor: () => Promise<T>): Promise<T> {
    const startedAt = new Date().toISOString();
    const prevData = this.getState<T>(key).data;
    this.states.set(key, {
      status: 'loading',
      data: prevData,
      error: null,
      startedAt,
      completedAt: null,
    });
    this.emit();

    try {
      const result = await executor();
      this.states.set(key, {
        status: 'success',
        data: result,
        error: null,
        startedAt,
        completedAt: new Date().toISOString(),
      });
      this.emit();
      return result;
    } catch (err) {
      const normalized = normalizeApiError(err);
      this.states.set(key, {
        status: 'error',
        data: prevData,
        error: normalized.toPayload(),
        startedAt,
        completedAt: new Date().toISOString(),
      });
      this.emit();
      throw normalized;
    }
  }
}

export const apiOperationTracker = new ApiOperationTracker();

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
  baseUrlOverride?: string;
  operationKey?: AsyncOperationKey;
}

function buildQueryString(query?: RequestOptions['query']): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === '') continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const apiClient = {
  getBaseUrl(override?: string): string {
    return resolveConfiguredApiBaseUrl(override);
  },

  isConfigured(override?: string): boolean {
    return isBackendProxyConfigured(override);
  },

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const exec = async (): Promise<T> => {
      const baseUrl = resolveConfiguredApiBaseUrl(options.baseUrlOverride);
      if (!baseUrl) {
        throw new ApiClientError({
          code: 'BACKEND_NOT_CONFIGURED',
          status: 503,
          message:
            'No backend API base URL is configured (VITE_API_BASE_URL is empty). Using local DEMO mode.',
          retryable: false,
          timestamp: new Date().toISOString(),
        });
      }

      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const url = `${baseUrl}${normalizedPath}${buildQueryString(options.query)}`;

      const controller = new AbortController();
      const timeoutHandle = window.setTimeout(
        () => controller.abort(),
        options.timeoutMs ?? DEFAULT_TIMEOUT_MS
      );

      try {
        const res = await fetch(url, {
          method: options.method ?? 'GET',
          headers: {
            Accept: 'application/json',
            ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          credentials: 'same-origin',
          signal: controller.signal,
        });

        const text = await res.text();
        let parsedBody: Record<string, unknown> | null = null;
        if (text) {
          try {
            parsedBody = JSON.parse(text) as Record<string, unknown>;
          } catch {
            parsedBody = null;
          }
        }

        if (!res.ok) {
          const serverMsg =
            typeof parsedBody?.message === 'string'
              ? parsedBody.message
              : typeof parsedBody?.error === 'string'
              ? parsedBody.error
              : `Backend API responded with HTTP ${res.status}.`;
          const code =
            typeof parsedBody?.code === 'string'
              ? (parsedBody.code as ApiErrorCode)
              : mapHttpStatusToCode(res.status);
          throw new ApiClientError({
            code,
            status: res.status,
            message: serverMsg,
            fieldErrors: parsedBody?.fieldErrors as Record<string, string> | undefined,
            requestId: typeof parsedBody?.requestId === 'string' ? parsedBody.requestId : undefined,
            retryable: res.status >= 500 || res.status === 429,
            timestamp: new Date().toISOString(),
          });
        }

        return (parsedBody as unknown as T) ?? ({} as T);
      } catch (err) {
        throw normalizeApiError(err);
      } finally {
        window.clearTimeout(timeoutHandle);
      }
    };

    if (options.operationKey) {
      return apiOperationTracker.track(options.operationKey, exec);
    }
    return exec();
  },
};
