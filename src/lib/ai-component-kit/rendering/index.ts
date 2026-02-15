// AI Component Kit — Rendering Module Public API
// Referenced by: frontend-architecture-design.md § 1.2 Safe Rendering Strategy

// Type contracts
export {
  type RenderMode,
  type ProgressiveRenderResult,
  type SafeHtmlString,
  type SanitizationConfig,
  type SanitizationError,
  type SanitizationErrorCode,
  type SanitizationWarning,
  type SanitizationWarningCode,
  DEFAULT_ALLOWED_TAGS,
  DEFAULT_ALLOWED_ATTRIBUTES,
  DEFAULT_SANITIZATION_CONFIG,
} from './rendering.types';

// Services
export { SafeMarkdownRenderer, type SafeRenderResult } from './safe-markdown-renderer';
export { ProgressiveMarkdownService } from './progressive-markdown.service';

