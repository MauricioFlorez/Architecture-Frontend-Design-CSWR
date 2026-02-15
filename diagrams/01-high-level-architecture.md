# High-Level Frontend Architecture

```mermaid
graph TB
    subgraph Shell["Platform Shell"]
        TCP["TenantContextProvider"]
        UCP["UserContextProvider"]
        FFS["FeatureFlagService"]
        CPE["CompliancePolicyEngine"]
    end

    subgraph Monolith["Angular Modular Monolith (Host)"]
        subgraph Legacy["Legacy Modules"]
            MA["Module A<br/>Angular ~6<br/>Imperative patterns"]
            MB["Module B<br/>Angular ~10<br/>Mixed patterns"]
        end
        subgraph Modern["Modern Modules"]
            MC["Module C<br/>Angular ~16+<br/>Signals / OnPush"]
        end
    end

    subgraph MFEs["Embedded Microfrontends"]
        AI_MFE["AI Chat MFE<br/>(Angular, Standalone)"]
        Future_MFE["Future MFEs"]
    end

    subgraph DS["Design System"]
        DSCore["Design System Core<br/>Tokens, primitives, layout"]
        AICK["AI Component Kit<br/>Chat, citations, trust indicators"]
    end

    subgraph Infra["Shared Infrastructure"]
        DAL["Data Access Layer<br/>DataQuery / DataResult"]
        SPL["Streaming Platform Layer<br/>@org/ai-streaming-client"]
    end

    subgraph API["Backend APIs"]
        REST["REST APIs<br/>(bulk of traffic)"]
        SSE["Streaming Endpoints<br/>(AI / SSE)"]
    end

    Shell --> Monolith
    Shell --> MFEs
    Monolith --> DS
    MFEs --> DS
    AICK --> DSCore
    Monolith --> DAL
    MFEs --> SPL
    DAL --> REST
    DAL --> SSE
    SPL --> SSE
```
