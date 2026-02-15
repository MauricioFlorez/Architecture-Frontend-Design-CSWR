// AI Component Kit — Progressive Markdown Service
// Splits streaming content into stable HTML (parsed once per paragraph) and
// an unstable plain-text tail (cheap to update every frame).
// Referenced by: frontend-architecture-design.md § 1.2 Turn Lifecycle

import { Injectable, inject } from '@angular/core';

import { SafeMarkdownRenderer } from './safe-markdown-renderer';
import {
  type ProgressiveRenderResult,
  type SafeHtmlString,
  type SanitizationError,
  type SanitizationWarning,
} from './rendering.types';

@Injectable({ providedIn: 'root' })
export class ProgressiveMarkdownService {
  private readonly renderer = inject(SafeMarkdownRenderer);

  /**
   * Renders a buffer that may be incomplete (mid-stream) or complete.
   *
   * Strategy:
   *   - Find the last "safe boundary" where markdown is syntactically complete.
   *   - Before boundary → full parse + double sanitization (stable HTML).
   *   - After boundary → plain text (unstable tail).
   *   - On completion → full parse of the entire buffer.
   */
  renderProgressive(buffer: string, isComplete: boolean): ProgressiveRenderResult {
    if (!buffer.trim()) {
      return this.emptyResult();
    }

    if (isComplete) {
      return this.renderComplete(buffer);
    }

    return this.renderStreaming(buffer);
  }

  private renderComplete(buffer: string): ProgressiveRenderResult {
    const result = this.renderer.render(buffer);

    if (result.error) {
      return this.errorResult(result.error, result.warnings);
    }

    return {
      mode: 'complete',
      stableHtml: result.rawHtml,
      unstableTail: '',
      warnings: result.warnings,
      error: null,
    };
  }

  private renderStreaming(buffer: string): ProgressiveRenderResult {
    const boundary = this.findSafeBoundary(buffer);
    const warnings: SanitizationWarning[] = [];

    let stableHtml: SafeHtmlString = '' as SafeHtmlString;
    if (boundary > 0) {
      const stableResult = this.renderer.render(buffer.substring(0, boundary));
      stableHtml = stableResult.rawHtml;
      warnings.push(...stableResult.warnings);

      if (stableResult.error) {
        return this.errorResult(stableResult.error, warnings);
      }
    }

    const tail = buffer.substring(boundary);

    return {
      mode: 'streaming',
      stableHtml,
      unstableTail: tail,
      warnings,
      error: null,
    };
  }

  /**
   * Finds the last position where markdown is syntactically complete.
   *   1. Double newline (paragraph break) — safest
   *   2. Single newline — weaker but usable
   *   3. 0 — entire buffer is unstable tail
   */
  private findSafeBoundary(buffer: string): number {
    const lastDoubleNewline = buffer.lastIndexOf('\n\n');
    if (lastDoubleNewline > 0) return lastDoubleNewline;

    const lastNewline = buffer.lastIndexOf('\n');
    if (lastNewline > 0) return lastNewline;

    return 0;
  }

  private emptyResult(): ProgressiveRenderResult {
    return {
      mode: 'streaming',
      stableHtml: '' as SafeHtmlString,
      unstableTail: '',
      warnings: [],
      error: null,
    };
  }

  private errorResult(error: SanitizationError, warnings: SanitizationWarning[]): ProgressiveRenderResult {
    return {
      mode: 'error',
      stableHtml: '' as SafeHtmlString,
      unstableTail: '',
      warnings,
      error,
    };
  }
}
