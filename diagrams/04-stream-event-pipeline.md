# Stream Event Pipeline

```mermaid
graph TB
    subgraph Transport["Layer 1: Transport (@org/ai-streaming-client)"]
        SSE["SSE Connection<br/>(raw bytes)"]
        Parser["Typed Event Parser"]
        Retry["Retry / Backoff"]
        Cancel["Cancellation"]
        Telemetry["Telemetry Hooks"]
        SSE --> Parser
        Parser --> Retry
        Parser --> Cancel
        Parser --> Telemetry
    end

    subgraph Accumulation["Layer 2: Accumulation (Turn Reducer)"]
        Reducer["Pure Turn Reducer<br/>event → AITurnState"]
        Buffer["Pending Events Buffer"]
    end

    subgraph Batching["Layer 3: Batching (RAF)"]
        RAF["requestAnimationFrame<br/>~16 flushes/second"]
        ZoneOut["Runs outside zone.js"]
        ZoneIn["Single zone.run() per frame<br/>→ 1 CD cycle"]
    end

    subgraph Rendering["Layer 4: Progressive Rendering"]
        Phase1["Thinking Steps<br/>(animated, collapsible)"]
        Phase2["Tool Call Cards<br/>(name, params, status, result)"]
        Phase3["Streaming Content<br/>(stable HTML + unstable tail)"]
        Phase4["Complete Response<br/>(full markdown, citations resolved)"]
    end

    subgraph Layout["Layer 5: Layout Coordination"]
        AutoScroll["Auto-scroll<br/>(respects user scroll-up)"]
        Transitions["Phase transitions<br/>(collapse thinking, expand content)"]
        VirtualScroll["Virtual scrolling<br/>(long conversations)"]
    end

    Transport -->|"Observable&lt;AIStreamEvent&gt;"| Buffer
    Buffer -->|"N events per frame"| RAF
    RAF -->|"reduce all pending"| Reducer
    Reducer -->|"signal.set(state)"| ZoneIn
    ZoneIn --> Rendering
    Rendering --> Layout
```
