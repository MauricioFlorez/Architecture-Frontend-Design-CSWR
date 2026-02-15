# Data Access Layer — Transport Abstraction

```mermaid
graph TB
    subgraph Consumers["Feature Modules (consumers)"]
        Legacy["Legacy Module<br/>(mutable services internally)"]
        Modern["Modern Module<br/>(Signals, OnPush)"]
        AI["AI Chat MFE<br/>(Turn Reducer as accumulator)"]
    end

    subgraph Interface["DataQuery Interface"]
        DQ["DataQuery&lt;Params, Result&gt;<br/>execute(params) → DataResult&lt;T&gt;"]
        DR["DataResult&lt;T&gt;<br/>data: Signal&lt;T&gt;<br/>status: Signal&lt;DataStatus&gt;<br/>error: Signal&lt;DataError&gt;<br/>isPartial: Signal&lt;boolean&gt;<br/>cancel() / retry() / destroy()"]
    end

    subgraph Registry["Query Registry (single config point)"]
        REG["Binds each query to its transport.<br/>Migration = one-line change."]
    end

    subgraph Adapters["Transport Adapters"]
        REST["RestAdapter<br/>HttpClient<br/>request/response<br/>retry, cache"]
        SSE_A["SSEAdapter<br/>EventSource<br/>chunks → accumulator<br/>reconnection, backoff"]
        WS["WSAdapter<br/>WebSocket<br/>bidirectional"]
    end

    subgraph Network["Backend"]
        REST_API["REST APIs"]
        SSE_API["SSE Endpoints"]
        WS_API["WebSocket Endpoints"]
    end

    Legacy --> DQ
    Modern --> DQ
    AI --> DQ
    DQ --> DR
    DQ --> Registry
    Registry --> REST
    Registry --> SSE_A
    Registry --> WS
    REST --> REST_API
    SSE_A --> SSE_API
    WS --> WS_API
```
