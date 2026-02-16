# Frontend Architecture Design Document

## 1.1 High-Level Frontend Architecture

### Context

A large modular Angular monolith serving a multi-tenant SaaS platform for global firms in regulated industries. The system supports embedded microfrontends for newer capabilities, a shared internal design system, and a mix of legacy Angular patterns alongside modern reactive and state-driven approaches. REST-based APIs form the backbone, with emerging streaming endpoints for AI use cases.

> **_NOTE:_** I strongly encourage you to check the [high level architecture diagram](/diagrams/01-high-level-architecture.md) and support [diagrams](/diagrams) for a more detailed explanation of the architecture.


### Platform Shell & Primitives

The platform shell resolves foundational context at bootstrap — before any module or MFE mounts — as immutable state available to the entire component tree. Without this, cross-cutting concerns fragment across modules, leading to data leakage and compliance violations.

- **TenantContextProvider** — tenant identity, region, compliance tier, feature flags, branding, AI enablement, and active engagement scope. Immutable. Changes only via hard navigation on engagement switch.
- **UserContextProvider** — user identity, role, permissions, session metadata. Immutable during the session.
- **FeatureFlagService** — tenant-granular feature flags with kill-switch capability.
- **CompliancePolicyEngine** — evaluates data masking, export gates, and disclosure requirements based on tenant and user context.

### Module Boundaries & State Management

Each module — legacy or modern — exposes the same external contracts regardless of internal implementation. Internal patterns are private; external interfaces are standardized. This is what makes incremental modernization possible: a module's internals can be rewritten without affecting any dependent module.

- **PageContextResolver** — every module hosting an AI capability provides a normalized state snapshot on demand (active filters, selections, search queries, visible results). This is the adapter between a module's internals and the platform's context system.
- **Lazy loading boundaries** — modules load on demand with clean entry points, each designed as if it were a MFE. Extraction to a true MFE requires changing the loading mechanism, not rewriting the integration.
- **State rules** — global state is limited to platform primitives (immutable, resolved at bootstrap). No shared mutable stores across module boundaries. Each module owns its internal state. Domain data is server-driven through the Data Access Layer.

### Data Access Layer

Modules consume a `DataQuery<Params, Result>` returning a `DataResult<T>` with signals for data, status, error, and partial state. The module never knows whether the underlying transport is REST, SSE, or WebSocket. Transport-specific adapters (RestAdapter, SSEAdapter) handle retry, reconnection, buffering, and cancellation behind the interface. A Query Registry binds each query to its transport — migrating an endpoint from REST to streaming is a one-line registry change with zero changes in feature modules. Streaming queries use an accumulator pattern: a pure function that defines how chunks compose into the result type.

### Design System Layering & MFE Decision Framework

**Design System Core** (tokens, primitives, layout, form controls) is stable and shared by all modules. The **AI Component Kit** (conversational UI, citation rendering, tool call visualization, trust indicators) is built on core tokens, owned by the AI Platform team, and versioned separately.

Not every capability should be an MFE. The decision is based on two criteria: independent deployment need and frequency of change. The **AI Chat** ships as an embedded MFE. New business modules start as lazy-loaded modules with MFE-ready boundaries. The **Embedding Boundary** wraps any embedded capability with feature flag gating, error boundary, and zone isolation — the same component works for both in-monolith modules and MFEs.

---

## 1.2 AI Interaction Model & UI Contracts

### Communication Topology

The frontend communicates with a single AI orchestration endpoint via SSE. It sends an `AITurnRequest` (user message, conversation history, embedding context snapshot) and observes the agent's execution through a typed stream of events — it never calls retrieval or tool services directly. The **Streaming Platform Layer** (`@org/ai-streaming-client`) manages SSE connections, retry/backoff, cancellation, typed event parsing, buffering, and telemetry. The stream carries `ThinkingEvent`, `ToolCallEvent`, `ToolResultEvent`, `ContentChunkEvent`, `CitationEvent`, `StructuredDataEvent`, `TraceMetadataEvent`, `SystemEnforcedEvent`, and `DoneEvent` — each with identity, sequence number, and timestamp.

### Context Injection

The host module's `PageContextResolver` (§1.1) provides a state snapshot on demand. The `AIContextComposer` combines it with platform primitives (tenant, user), validates and sanitizes it per compliance policies, and freezes it as an immutable `AIEmbeddingContext`. Context is resolved at the moment of send — not reactively. Each turn carries its own snapshot. If the resolver fails, the AI operates in degraded mode rather than crashing.

### Turn Lifecycle & Progressive Rendering

A stream orchestrator runs outside Angular's zone.js, buffering events and flushing once per animation frame (~16 updates/second). Each flush applies pending events through a pure **Turn Reducer** producing a single `AITurnState` update and one change detection cycle — the host monolith is unaffected. Content splits into stable HTML (parsed once per completed paragraph) and an unstable plain-text tail (cheap to update). Streaming tables render incrementally as rows arrive. Citation markers render as placeholders until resolved by `CitationEvent`. Tool calls render as visible cards (tool name, parameters, status, result summary) — practitioners see what the agent queried and found.

### Safe Rendering Strategy

LLM-generated content never touches the DOM as raw HTML. Markdown is parsed to an AST, filtered (no scripts, no event handlers, no iframes), rendered to HTML, then passed through DOMPurify — double sanitization. Structured tool output renders through typed Angular components (currency, date, number, text) — unrecognized types default to plain text. CSP (`script-src 'self'`, no inline scripts, no `eval()`) is the final boundary.

> For more details, please check the [safe-markdown-renderer implementation](/src/lib/ai-component-kit/rendering).

### Trust & Provenance Layer

**The user should never have to ask whether something is a fact or an opinion of the AI.** Every content chunk carries provenance metadata: `GroundedProvenance` (direct quote, data retrieval, or standard reference with citation IDs) or `InferredProvenance` (synthesis, reasoning, analogy, or recommendation with supporting citation IDs). Grounded content renders with solid indicators and "grounding sources." Inferred content renders with dashed indicators and explicit warnings. System-enforced content (`SystemEnforcedEvent` — compliance notices, guardrail triggers, redaction notices, approval gates) renders outside the AI bubble entirely, carrying severity, `policyId`, and optional user action. Every turn captures trace metadata (model version, retrieval sources, tools invoked, token usage, latency, guardrails evaluated) for regulatory auditability and workpaper exports.

> Type definitions: [`ai-provenance-contracts.ts`](./types/ai-provenance-contracts.ts)

---

## 1.3 Multi-Tenancy, RBAC & Security at the UI Layer

### Tenant & Engagement Scoping

Within a tenant, engagements are the data boundary. The `TenantContextProvider` (§1.1) includes active engagement scope. Engagement switch triggers a hard navigation — full context re-resolve, all modules re-mount, AI chat history cleared. This is a deliberate tradeoff: 1-2 seconds of reload versus zero risk of cross-engagement data leakage.

### Cross-Engagement Leakage Prevention

Defense in depth: every HTTP request carries tenant/engagement headers via a platform interceptor. A response validation interceptor blocks scope mismatches before data reaches the UI. AI citations are validated against the active engagement — cross-engagement citations are redacted; audit standards (engagement-agnostic) are exempt.

### Data Masking

The backend is the primary enforcement layer. The frontend applies masking as defense in depth via `DataMaskingService` — field-level masking in structured data by role and compliance tier, plus PII/amount pattern detection in AI-generated text. If sensitive data arrives by backend error, the frontend ensures it is not displayed.

### LLM-Specific Threat Mitigation

XSS in AI output is addressed by the Safe Rendering Strategy (§1.2). Prompt injection via client-provided documents is mitigated by document anomaly detection (hidden HTML, instruction patterns, invisible unicode) and response-tool inconsistency detection (AI text contradicting its own tool results).

---

## 1.4 Legacy Refactor & Migration Strategy

### The Approach

The monolith is progressively strangled — capability by capability, boundary by boundary. The AI Platform integration is the first execution of this strategy. Legacy modules that host AI provide a `PageContextResolver` (§1.1) — a thin adapter. Their internals remain untouched. New capabilities are built with standalone components, Signals, OnPush, and contract-based boundaries from day one, consuming platform primitives and born extractable to MFE.

### Phased Rollout

**Phase 1 — AI integration.** The Frontend AI team ships AI Chat MFE (As reference), Streaming Platform Layer, AI Component Kit, and Context Injection as the first consumers of new platform primitives. Feature flags control per-tenant rollout with instant kill-switch.

**Phase 2 — Pattern stabilization.** The Frontend AI team stabilizes integration patterns (Embedding Boundary, PageContextResolver, Data Access Layer, event-based communication) in coordination with the Platform team. The AI Component Kit (chat panel, citation renderer, tool call view, streaming content renderer, provenance indicators) is available for other teams.

**Phase 3 — Adoption and migration.** Adoption and legacy migration run simultaneously. Migration is prioritized by business impact. External contracts remain the same. Modules that cause no pain are left as-is indefinitely.

### Governance & Pattern Adoption

The Frontend AI team leads AI integration patterns and platform layers. The Platform team coordinates infrastructure alignment. Feature teams are consumers. Architectural patterns are encoded as **AI editor skills** — contextual, in-editor guidance that activates during development — closing the gap between documented patterns and actual adoption. Every boundary is a regression firewall: errors are caught before propagation, zone isolation protects the host, feature flags enable instant rollback, and the AI degrades gracefully rather than crashing.

### Adoption, Feedback & Monitoring

Platform layers and contracts are hypotheses until validated by adoption. Friction reported by teams is treated as an architectural signal — the response is to fix the architecture, not insist on compliance. Adoption is measured (DAL consumption, resolver coverage, OnPush adoption). Adoption progress organically, where it is stalled is investigated, considering stalls as architectural issues first, team issues second. Fixes ship within the same iteration.

---

## 1.5 Observability, Evaluation & UX Telemetry

Observability is designed around **security** (no sensitive data in telemetry), **performance** (real-time collection, zero UX impact), and **scalability** (typed events emitted to a third-party analysis platform — the frontend collects and emits, it does not analyze).

### AI Telemetry Module

Evaluate whether an existing telemetry module exists; extend it with AI event types or create a dedicated module. The AI telemetry module is a **first-class dependency in every AI capability** — not opt-in. All events flow through the global masking module (§1.3) before emission. Telemetry carries structural metadata only — never raw prompts, responses, or PII.

### Performance Budgets

| Metric | Target |
|---|---|
| Time to first thinking step | < 200ms |
| Time to first content chunk | < 2s |
| Frame rate during streaming | > 30fps |
| JS heap delta during streaming | < 20MB |
| Change detection cycles per frame | 1 |
| Main thread blocking per frame | < 8ms |
| Host page LCP/FID with AI embedded | No degradation |

### App Errors

JS runtime errors, API failures, streaming drops, and AI-specific failures are captured with full context (tenant, engagement, module, turn ID, conversation ID) as structured typed events correlated across the stack.

### Real User Feedback

- *Explicit signals* — thumbs up/down, report actions, copy-to-workpaper, conversation cancellation.
- *Inferred signals* — prompt volume vs answer acceptance rate, answer editing frequency after export, citation click-through rate, conversation abandonment, repeat-question patterns.

Inferred signals are the reliability feedback loop — surfacing where AI responses fall short and driving targeted backend improvements.

---

## 1.6 Failure Modes & UX Tradeoffs

### Principle

**Security blocks. Quality warns. Infrastructure degrades.**

| Category | Posture | Scope |
|---|---|---|
| **Streaming & connection** | Degrade → Warn | Retries silently; preserves partial results on failure. |
| **AI response quality** | Warn | Provenance layer (§1.2) structurally prevents confident display of ungrounded claims. |
| **Context & data integrity** | Degrade | AI falls back to degraded mode (§1.2). Scope mismatches blocked by interceptors (§1.3). |
| **Tool & citation** | Warn / Degrade | Failed tools show error status. Broken links degrade to metadata display. |
| **Security & compliance** | Block (silent) | Sanitization (§1.2), masking (§1.3), CSP. Fail closed. |
| **Platform & integration** | Degrade | Error boundary contains failures. Host application never affected. |

UX mitigation patterns (error banners, fallback states, partial result preservation, retry affordances) are defined in the AI Component Kit.

### Key Tradeoffs

- **Hard navigation on engagement switch** — reload cost versus zero cross-engagement leakage risk.
- **Resolve context on send** — slight staleness between messages versus consistent, auditable snapshots per turn.
- **RAF batching** — 16 updates/second versus 60. Imperceptible to users; protects host performance.
- **Degraded mode over failure** — reduced usefulness versus a crashed panel in a regulated environment.
