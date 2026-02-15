import {
  Component,
  signal,
  computed,
  inject,
  DestroyRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { SafeMarkdownRenderer } from '../lib/ai-component-kit/rendering/safe-markdown-renderer';
import { ProgressiveMarkdownService } from '../lib/ai-component-kit/rendering/progressive-markdown.service';
import {
  SAMPLE_RESPONSES,
  type SampleResponse,
} from '../lib/ai-component-kit/rendering/mocks/sample-responses';
import type {
  SanitizationWarning,
  SanitizationError,
  ProgressiveRenderResult,
} from '../lib/ai-component-kit/rendering/rendering.types';

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly renderer = inject(SafeMarkdownRenderer);
  private readonly progressive = inject(ProgressiveMarkdownService);
  private readonly domSanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  // --- State ---
  readonly samples = SAMPLE_RESPONSES;
  readonly selectedSampleId = signal<string>('');
  readonly customInput = signal<string>('');
  readonly streamMode = signal<boolean>(false);

  // Stream emulation state
  readonly streamBuffer = signal<string>('');
  readonly streamComplete = signal<boolean>(true);
  readonly isStreaming = signal<boolean>(false);
  private streamIntervalId: ReturnType<typeof setInterval> | null = null;
  private streamSource = '';
  private streamIndex = 0;

  // --- Computed ---
  readonly activeInput = computed(() => {
    const sampleId = this.selectedSampleId();
    if (sampleId) {
      const sample = this.samples.find((s) => s.id === sampleId);
      return sample?.markdown ?? '';
    }
    return this.customInput();
  });

  readonly selectedSample = computed<SampleResponse | null>(() => {
    const id = this.selectedSampleId();
    return this.samples.find((s) => s.id === id) ?? null;
  });

  readonly result = computed(() => {
    if (this.streamMode() && this.isStreaming()) {
      return this.progressive.renderProgressive(this.streamBuffer(), this.streamComplete());
    }

    if (this.streamMode() && !this.streamComplete()) {
      return this.progressive.renderProgressive(this.streamBuffer(), false);
    }

    const input = this.activeInput();
    if (!input.trim()) return null;
    return this.progressive.renderProgressive(input, true);
  });

  readonly trustedHtml = computed<SafeHtml>(() => {
    const r = this.result();
    if (!r || r.error) return this.domSanitizer.bypassSecurityTrustHtml('');
    return this.domSanitizer.bypassSecurityTrustHtml(r.stableHtml);
  });

  readonly warnings = computed<SanitizationWarning[]>(() => this.result()?.warnings ?? []);
  readonly error = computed<SanitizationError | null>(() => this.result()?.error ?? null);
  readonly mode = computed(() => this.result()?.mode ?? null);

  constructor() {
    this.destroyRef.onDestroy(() => this.stopStream());
  }

  // --- Actions ---
  onSampleChange(id: string): void {
    this.selectedSampleId.set(id);
    this.customInput.set('');
    this.stopStream();
  }

  onCustomInputChange(value: string): void {
    this.customInput.set(value);
    this.selectedSampleId.set('');
    this.stopStream();
  }

  onStreamToggle(enabled: boolean): void {
    this.streamMode.set(enabled);
    this.stopStream();
  }

  run(): void {
    if (this.streamMode()) {
      this.startStream();
    }
  }

  // --- Stream emulation ---
  private startStream(): void {
    this.stopStream();
    this.streamSource = this.activeInput();
    if (!this.streamSource.trim()) return;

    this.streamIndex = 0;
    this.streamBuffer.set('');
    this.streamComplete.set(false);
    this.isStreaming.set(true);

    const chunkSize = Math.max(3, Math.ceil(this.streamSource.length / 80));

    this.streamIntervalId = setInterval(() => {
      this.streamIndex += chunkSize;

      if (this.streamIndex >= this.streamSource.length) {
        this.streamBuffer.set(this.streamSource);
        this.streamComplete.set(true);
        this.isStreaming.set(false);
        this.stopInterval();
      } else {
        this.streamBuffer.set(this.streamSource.substring(0, this.streamIndex));
      }
    }, 50);
  }

  private stopStream(): void {
    this.stopInterval();
    this.streamBuffer.set('');
    this.streamComplete.set(true);
    this.isStreaming.set(false);
  }

  private stopInterval(): void {
    if (this.streamIntervalId !== null) {
      clearInterval(this.streamIntervalId);
      this.streamIntervalId = null;
    }
  }
}
