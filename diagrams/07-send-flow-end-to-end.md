# End-to-End Send Flow

```mermaid
sequenceDiagram
    participant User
    participant AI_MFE as AI Chat MFE
    participant Orchestrator as Stream Orchestrator<br/>(outside zone.js)
    participant Composer as AIContextComposer
    participant Resolver as Host PageContextResolver
    participant Client as @org/ai-streaming-client
    participant Backend as AI Backend

    User->>AI_MFE: Types message, clicks send

    Note over AI_MFE: 1. Context Resolution
    AI_MFE->>Composer: compose(pageResolver, conversationId)
    Composer->>Resolver: resolve()
    Resolver-->>Composer: { entityType, filters, selections, search, resultCount }
    Note over Composer: + TenantContext + UserContext<br/>→ sanitize → validate → freeze
    Composer-->>AI_MFE: Readonly<AIEmbeddingContext>

    Note over AI_MFE: 2. Build Payload
    Note over AI_MFE: { message, conversationHistory<br/>(with per-turn context snapshots),<br/>embeddingContext }

    Note over AI_MFE: 3. Stream
    AI_MFE->>Orchestrator: startTurn(payload)
    Orchestrator->>Client: stream(endpoint, payload)
    Client->>Backend: SSE connection + POST payload

    loop Streaming (outside zone.js)
        Backend-->>Client: ThinkingEvent
        Client-->>Orchestrator: buffer event
        Backend-->>Client: ToolCallEvent
        Client-->>Orchestrator: buffer event
        Backend-->>Client: ToolResultEvent
        Client-->>Orchestrator: buffer event
        Backend-->>Client: ContentChunkEvent (x N)
        Client-->>Orchestrator: buffer events
        Backend-->>Client: CitationEvent
        Client-->>Orchestrator: buffer event
        
        Note over Orchestrator: RAF fires
        Note over Orchestrator: Reduce all buffered events<br/>→ turnReducer(state, event) × N<br/>→ single AITurnState
        Orchestrator->>AI_MFE: zone.run(() => signal.set(state))
        Note over AI_MFE: 1 change detection cycle<br/>→ progressive render update
    end

    Backend-->>Client: SystemEnforcedEvent
    Client-->>Orchestrator: buffer event
    Backend-->>Client: TraceMetadataEvent
    Client-->>Orchestrator: buffer event
    Backend-->>Client: DoneEvent
    Client-->>Orchestrator: buffer event

    Note over Orchestrator: Final flush
    Orchestrator->>AI_MFE: zone.run(() => signal.set(finalState))
    Note over AI_MFE: status = 'complete'<br/>Full markdown render<br/>Citations resolved<br/>Action bar (copy to workpaper, feedback)
```
