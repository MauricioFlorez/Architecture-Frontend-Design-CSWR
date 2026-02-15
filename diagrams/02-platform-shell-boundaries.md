# Platform Shell & Module Boundaries

```mermaid
graph TB
    subgraph Shell["Platform Shell (resolved at bootstrap)"]
        TCP["TenantContextProvider<br/>tenantId, region, complianceTier,<br/>featureFlags, branding, aiEnablement,<br/>activeEngagement"]
        UCP["UserContextProvider<br/>userId, role, permissions, sessionId"]
        FFS["FeatureFlagService<br/>tenant-granular, kill-switch"]
        CPE["CompliancePolicyEngine<br/>masking rules, export gates,<br/>disclosure requirements"]
    end

    subgraph ModuleA["Legacy Module"]
        direction TB
        MA_Internal["Internal State<br/>(mutable services, BehaviorSubjects)<br/>PRIVATE"]
        MA_Resolver["PageContextResolver<br/>EXTERNAL CONTRACT"]
        MA_Internal --> MA_Resolver
    end

    subgraph ModuleB["Modern Module"]
        direction TB
        MB_Internal["Internal State<br/>(Signals, OnPush, Standalone)<br/>PRIVATE"]
        MB_Resolver["PageContextResolver<br/>EXTERNAL CONTRACT"]
        MB_Internal --> MB_Resolver
    end

    Shell -->|"immutable context"| ModuleA
    Shell -->|"immutable context"| ModuleB
    MA_Resolver -->|"snapshot on demand"| Consumers["Any Consumer<br/>(AI MFE, other modules)"]
    MB_Resolver -->|"snapshot on demand"| Consumers
```
