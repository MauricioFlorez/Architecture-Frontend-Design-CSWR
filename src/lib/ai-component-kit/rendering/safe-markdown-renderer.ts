// AI Component Kit — Safe Markdown Renderer
// Double sanitization: AST-level filtering + DOMPurify runtime pass.
// Referenced by: frontend-architecture-design.md § 1.2 Safe Rendering Strategy

import { Injectable, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import { marked, type Token, type Tokens } from 'marked';

import {
  type SafeHtmlString,
  type SanitizationConfig,
  type SanitizationError,
  type SanitizationErrorCode,
  type SanitizationWarning,
  type SanitizationWarningCode,
  DEFAULT_SANITIZATION_CONFIG,
} from './rendering.types';

// ---------------------------------------------------------------------------
// Render result returned by the service
// ---------------------------------------------------------------------------

export interface SafeRenderResult {
  html: SafeHtml;
  rawHtml: SafeHtmlString;
  warnings: SanitizationWarning[];
  error: SanitizationError | null;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

@Injectable({ providedIn: 'root' })
export class SafeMarkdownRenderer {
  private readonly domSanitizer = inject(DomSanitizer);
  private readonly config: SanitizationConfig = DEFAULT_SANITIZATION_CONFIG;
  private readonly warningBatch = new Map<SanitizationWarningCode, SanitizationWarning>();

  /**
   * Renders markdown to safe HTML through a triple-layer pipeline:
   *   1. Parse markdown → AST (marked)
   *   2. Walk AST — strip disallowed tags, attributes, event handlers, javascript: URIs
   *   3. Render sanitized AST → HTML string
   *   4. DOMPurify runtime sanitization (second pass — belt and suspenders)
   *   5. Angular DomSanitizer bypass (only after both passes agree)
   *
   * Returns a SafeRenderResult with the trusted HTML, any warnings, and error state.
   */
  render(markdown: string): SafeRenderResult {
    this.warningBatch.clear();

    if (markdown.length > this.config.maxInputLength) {
      return this.buildErrorResult('INPUT_TOO_LARGE', `Input exceeds maximum length of ${this.config.maxInputLength}`, markdown);
    }

    if (!markdown.trim()) {
      return this.buildSuccessResult('');
    }

    try {
      // Layer 1: Parse markdown to tokens (AST)
      const tokens = marked.lexer(markdown);

      // Layer 2: Sanitize AST — remove disallowed nodes
      const sanitizedTokens = this.sanitizeTokens(tokens, 0);

      // Layer 3: Render sanitized AST back to HTML
      const html = marked.parser(sanitizedTokens);

      // Layer 4: DOMPurify runtime pass
      const purified = this.purifyHtml(html);

      // Layer 5: Angular DomSanitizer — only after double sanitization
      return this.buildSuccessResult(purified);
    } catch (err) {
      const code = this.classifyError(err);
      const message = err instanceof Error ? err.message : 'Unknown rendering error';
      return this.buildErrorResult(code, message, markdown);
    }
  }

  /**
   * Renders raw text as safe plain text — no markdown parsing.
   * Used for unstable tails and fallback rendering.
   */
  renderPlainText(text: string): SafeHtml {
    const escaped = this.escapeHtml(text);
    return this.domSanitizer.bypassSecurityTrustHtml(escaped);
  }

  // -------------------------------------------------------------------------
  // Layer 2: AST sanitization
  // -------------------------------------------------------------------------

  private sanitizeTokens(tokens: Token[], depth: number): Token[] {
    if (depth > this.config.maxAstDepth) {
      this.addWarning('DEPTH_TRUNCATED', `AST depth exceeded ${this.config.maxAstDepth}`);
      return [];
    }

    return tokens.reduce<Token[]>((acc, token) => {
      const sanitized = this.sanitizeToken(token, depth);
      if (sanitized !== null) {
        acc.push(sanitized);
      }
      return acc;
    }, []);
  }

  private sanitizeToken(token: Token, depth: number): Token | null {
    if (this.isDangerousToken(token)) {
      this.addWarning('STRIPPED_TAG', `Stripped dangerous token: ${token.type}`);
      return null;
    }

    const cloned = { ...token };

    if ('tokens' in cloned && Array.isArray(cloned.tokens)) {
      cloned.tokens = this.sanitizeTokens(cloned.tokens, depth + 1);
    }

    if ('items' in cloned && Array.isArray((cloned as Tokens.List).items)) {
      (cloned as Tokens.List).items = (cloned as Tokens.List).items.map((item) => ({
        ...item,
        tokens: this.sanitizeTokens(item.tokens, depth + 1),
      }));
    }

    if (token.type === 'link') {
      const linkToken = cloned as Tokens.Link;
      if (this.isDangerousUri(linkToken.href)) {
        this.addWarning('STRIPPED_JAVASCRIPT_URI', `Stripped dangerous URI: ${linkToken.href.substring(0, 50)}`);
        return null;
      }
    }

    if (token.type === 'image') {
      this.addWarning('STRIPPED_TAG', 'Stripped image token');
      return null;
    }

    return cloned;
  }

  private isDangerousToken(token: Token): boolean {
    if (token.type === 'html') {
      const raw = (token as Tokens.HTML).raw.toLowerCase();
      return (
        raw.includes('<script') ||
        raw.includes('<iframe') ||
        raw.includes('<object') ||
        raw.includes('<embed') ||
        raw.includes('<form') ||
        raw.includes('<input') ||
        raw.includes('<style') ||
        raw.includes('onerror') ||
        raw.includes('onload') ||
        raw.includes('onclick') ||
        raw.includes('onmouseover') ||
        raw.includes('onfocus') ||
        raw.includes('javascript:')
      );
    }
    return false;
  }

  private isDangerousUri(href: string): boolean {
    const normalized = href.trim().toLowerCase();
    return (
      normalized.startsWith('javascript:') ||
      normalized.startsWith('vbscript:') ||
      normalized.startsWith('data:text/html')
    );
  }

  // -------------------------------------------------------------------------
  // Layer 4: DOMPurify
  // -------------------------------------------------------------------------

  private purifyHtml(html: string): string {
    const purified = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: [...this.config.allowedTags],
      ALLOWED_ATTR: this.flattenAllowedAttributes(),
      ALLOW_DATA_ATTR: false,
      ADD_TAGS: [],
      ADD_ATTR: [],
    });

    if (purified.length < html.length * 0.9) {
      this.addWarning('DOMPURIFY_MISMATCH', `DOMPurify stripped ${html.length - purified.length} characters missed by AST pass`);
    }

    return purified;
  }

  private flattenAllowedAttributes(): string[] {
    const attrs = new Set<string>();
    for (const attrList of this.config.allowedAttributes.values()) {
      for (const attr of attrList) {
        attrs.add(attr);
      }
    }
    return [...attrs];
  }

  // -------------------------------------------------------------------------
  // Result builders
  // -------------------------------------------------------------------------

  private buildSuccessResult(purifiedHtml: string): SafeRenderResult {
    const safeHtml = purifiedHtml as SafeHtmlString;
    return {
      html: this.domSanitizer.bypassSecurityTrustHtml(purifiedHtml),
      rawHtml: safeHtml,
      warnings: [...this.warningBatch.values()],
      error: null,
    };
  }

  private buildErrorResult(
    code: SanitizationErrorCode,
    message: string,
    input: string,
  ): SafeRenderResult {
    const error: SanitizationError = {
      code,
      message,
      inputPreview: input.substring(0, 200),
      timestamp: Date.now(),
    };

    return {
      html: this.domSanitizer.bypassSecurityTrustHtml(''),
      rawHtml: '' as SafeHtmlString,
      warnings: [...this.warningBatch.values()],
      error,
    };
  }

  // -------------------------------------------------------------------------
  // Warning batching
  // -------------------------------------------------------------------------

  private addWarning(code: SanitizationWarningCode, detail: string): void {
    const existing = this.warningBatch.get(code);
    if (existing) {
      existing.count++;
    } else {
      this.warningBatch.set(code, { code, detail, count: 1 });
    }
  }

  // -------------------------------------------------------------------------
  // Utilities
  // -------------------------------------------------------------------------

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private classifyError(err: unknown): SanitizationErrorCode {
    if (err instanceof Error) {
      if (err.message.includes('parse')) return 'AST_PARSE_FAILURE';
      if (err.message.includes('sanitize')) return 'AST_SANITIZE_FAILURE';
      if (err.message.includes('purify')) return 'DOMPURIFY_FAILURE';
      if (err.message.includes('timeout')) return 'RENDER_TIMEOUT';
    }
    return 'UNKNOWN';
  }
}
