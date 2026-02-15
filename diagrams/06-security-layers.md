# Security Layers — Defense in Depth

```mermaid
graph TB
    subgraph Layer6["Layer 6: CSP"]
        CSP["Content Security Policy<br/>script-src 'self', no inline, no eval<br/>Blocks payload execution even if<br/>all other layers fail"]
    end

    subgraph Layer5["Layer 5: Anomaly Detection"]
        Anomaly["Document anomaly detection<br/>(hidden HTML, instruction patterns, invisible unicode)<br/>Response-tool inconsistency detection<br/>Alerts user, reports to security"]
    end

    subgraph Layer4["Layer 4: Sanitization"]
        Sanitize["AST-level node filtering<br/>+ DOMPurify runtime sanitization<br/>Double pass — both must agree"]
    end

    subgraph Layer3["Layer 3: Typed Rendering"]
        Typed["Structured output renders by data type<br/>(currency, date, number, text)<br/>No innerHTML for tool results<br/>Unknown type → plain text (safe by default)"]
    end

    subgraph Layer2["Layer 2: Data Masking"]
        Masking["DataMaskingService<br/>PII, amounts, sensitive fields<br/>Role + compliance tier rules<br/>Backend primary, frontend defense in depth"]
    end

    subgraph Layer1["Layer 1: Scope Enforcement"]
        Scope["Tenant + Engagement headers on every request<br/>Response scope validation interceptor<br/>AI citation scope validation<br/>Hard navigation on engagement switch"]
    end

    Layer1 --> Layer2 --> Layer3 --> Layer4 --> Layer5 --> Layer6

    style Layer6 fill:#ffebee
    style Layer5 fill:#fff3e0
    style Layer4 fill:#fff9c4
    style Layer3 fill:#e8f5e9
    style Layer2 fill:#e3f2fd
    style Layer1 fill:#f3e5f5
```
