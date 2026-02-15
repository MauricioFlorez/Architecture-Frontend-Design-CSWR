# AI Context Injection Flow

```mermaid
sequenceDiagram
    participant User
    participant AI_MFE as AI Chat MFE
    participant Composer as AIContextComposer
    participant Resolver as PageContextResolver<br/>(Host Module)
    participant TCP as TenantContextProvider
    participant UCP as UserContextProvider
    participant Sanitizer as AIContextSanitizer
    participant Validator as AIContextValidator
    participant Backend as AI Backend

    User->>AI_MFE: Sends message
    AI_MFE->>Composer: compose(pageResolver, conversationId)
    
    Composer->>Resolver: resolve()
    Resolver-->>Composer: PageContext snapshot<br/>(filters, selections, search, resultCount)
    
    Composer->>TCP: read tenant context
    TCP-->>Composer: tenantId, region, complianceTier,<br/>engagement, aiCapabilities
    
    Composer->>UCP: read user context
    UCP-->>Composer: userId, role, permissions, sessionId
    
    Note over Composer: Compose raw AIEmbeddingContext
    
    Composer->>Sanitizer: sanitize(rawContext)
    Note over Sanitizer: Strip PII, redact per compliance tier,<br/>audit log what was sent
    Sanitizer-->>Composer: sanitized context
    
    Composer->>Validator: validate(sanitizedContext)
    
    alt Validation passes
        Note over Composer: Object.freeze(context)
        Composer-->>AI_MFE: Readonly<AIEmbeddingContext>
    else Validation fails
        Note over Composer: composeDegraded()
        Composer-->>AI_MFE: Degraded context (no page scope)
    end
    
    AI_MFE->>Backend: { message, conversationHistory,<br/>embeddingContext }
    Backend-->>AI_MFE: SSE stream of typed events
```
