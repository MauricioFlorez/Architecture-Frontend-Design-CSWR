// AI Provenance & Trust Layer — Type Contracts
// Referenced by: frontend-architecture-design.md § 1.2 Trust & Provenance Layer

// --- Provenance Classifications ---

export type ContentProvenance = GroundedProvenance | InferredProvenance;

export interface GroundedProvenance {
  type: 'grounded';
  confidence: number;
  citationIds: string[];
  groundingType: 'direct_quote' | 'data_retrieval' | 'standard_reference';
}

export interface InferredProvenance {
  type: 'inferred';
  confidence: number;
  inferenceType: 'synthesis' | 'reasoning' | 'analogy' | 'recommendation';
  supportingCitationIds: string[];
}

// --- System-Enforced Output ---
// Separate from provenance — does not originate from the AI model.

export interface SystemEnforcedEvent {
  type: 'system_enforced';
  enforcementType:
    | 'compliance_notice'
    | 'data_restriction'
    | 'guardrail_triggered'
    | 'approval_required'
    | 'disclaimer'
    | 'redaction_notice';
  message: string;
  severity: 'info' | 'warning' | 'blocking';
  policyId: string;
  action?: {
    type: 'acknowledge' | 'request_approval' | 'escalate';
    label: string;
  };
}
