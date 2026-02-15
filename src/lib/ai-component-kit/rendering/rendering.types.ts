// AI Component Kit — Rendering Type Contracts
// Referenced by: frontend-architecture-design.md § 1.2 Safe Rendering Strategy

// ---------------------------------------------------------------------------
// Render modes & progressive result
// ---------------------------------------------------------------------------

export type RenderMode = 'streaming' | 'complete' | 'error';

export interface ProgressiveRenderResult {
  mode: RenderMode;
  /** Fully parsed, sanitized HTML for completed markdown blocks. */
  stableHtml: SafeHtmlString;
  /** Raw text tail not yet parseable as markdown — rendered as plain text. */
  unstableTail: string;
  /** Non-fatal warnings encountered during rendering (e.g. stripped nodes). */
  warnings: SanitizationWarning[];
  /** Fatal error — when set, stableHtml/unstableTail should be ignored. */
  error: SanitizationError | null;
}

/** Branded type — HTML string that has passed double sanitization. */
export type SafeHtmlString = string & { readonly __brand: 'SafeHtml' };

// ---------------------------------------------------------------------------
// Sanitization configuration
// ---------------------------------------------------------------------------

export interface SanitizationConfig {
  allowedTags: ReadonlySet<string>;
  allowedAttributes: ReadonlyMap<string, readonly string[]>;
  /** Maximum AST depth to prevent deeply nested content from degrading performance. */
  maxAstDepth: number;
  /** Maximum input length before sanitization refuses to process. */
  maxInputLength: number;
}

export const DEFAULT_ALLOWED_TAGS: ReadonlySet<string> = new Set([
  'p', 'br', 'strong', 'em', 'code', 'pre',
  'h1', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'blockquote', 'hr', 'del', 'sup', 'sub',
]);

export const DEFAULT_ALLOWED_ATTRIBUTES: ReadonlyMap<string, readonly string[]> = new Map([
  ['td', ['data-align']],
  ['th', ['data-align']],
]);

export const DEFAULT_SANITIZATION_CONFIG: SanitizationConfig = {
  allowedTags: DEFAULT_ALLOWED_TAGS,
  allowedAttributes: DEFAULT_ALLOWED_ATTRIBUTES,
  maxAstDepth: 20,
  maxInputLength: 500_000,
};

// ---------------------------------------------------------------------------
// Error types
// ---------------------------------------------------------------------------

export type SanitizationErrorCode =
  | 'AST_PARSE_FAILURE'
  | 'AST_SANITIZE_FAILURE'
  | 'DOMPURIFY_FAILURE'
  | 'INPUT_TOO_LARGE'
  | 'AST_TOO_DEEP'
  | 'RENDER_TIMEOUT'
  | 'UNKNOWN';

export interface SanitizationError {
  code: SanitizationErrorCode;
  message: string;
  /** Original input that caused the error (truncated for safety). */
  inputPreview: string;
  /** Timestamp for telemetry correlation. */
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Warning types
// ---------------------------------------------------------------------------

export type SanitizationWarningCode =
  | 'STRIPPED_TAG'
  | 'STRIPPED_ATTRIBUTE'
  | 'STRIPPED_EVENT_HANDLER'
  | 'STRIPPED_JAVASCRIPT_URI'
  | 'DEPTH_TRUNCATED'
  | 'DOMPURIFY_MISMATCH';

export interface SanitizationWarning {
  code: SanitizationWarningCode;
  detail: string;
  /** Number of occurrences (batched for performance). */
  count: number;
}

