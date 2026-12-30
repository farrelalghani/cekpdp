export type RiskLevel = "HIGH" | "MEDIUM" | "LOW";

export interface ScanChecks {
  https_enabled: boolean;
  privacy_policy_found: boolean;
  privacy_policy_url: string | null;
  trackers_detected: string[];
  personal_data_forms: number;
  security_headers: Record<string, boolean>;
  privacy_contact_found: boolean;
  policy_clauses_found: string[];
}

export interface ScanResponse {
  scan_id: string;
  target_host: string;
  compliance_score: number;
  risk_level: RiskLevel;
  checks: ScanChecks;
  ai_summary: string;
  recommendations: string[];
  disclaimer: string;
  llm_provider: string;
  cached: boolean;
}

export interface PublicStats {
  total_scans: number;
  total_policies_generated: number;
  avg_compliance_score: number;
}

export interface GeneratePolicyPayload {
  business_name: string;
  website_url: string;
  business_category: string;
  data_collected: string[];
  third_party_services: string[];
  contact_email: string;
  retention_months: number;
}

export interface GeneratePolicyResponse {
  markdown_content: string;
  html_content: string;
  generated_at: string;
  llm_provider: string;
}

export interface AssessmentPayload {
  organization_label: string;
  processes_specific_data: boolean;
  uses_ai_ml_profiling: boolean;
  large_scale_monitoring: boolean;
  public_service_processing: boolean;
  cross_border_transfer: boolean;
  uses_third_party_processors: boolean;
  has_privacy_policy: boolean;
  has_ropa: boolean;
  has_processor_agreement: boolean;
  has_consent_mechanism: boolean;
  has_retention_policy: boolean;
  has_incident_sop_72h: boolean;
  has_data_subject_channel: boolean;
  has_encryption_rbac: boolean;
}

export interface AssessmentResponse {
  readiness_score: number;
  risk_level: RiskLevel;
  has_specific_data: boolean;
  requires_dpia: boolean;
  requires_dpo: boolean;
  action_items: string[];
  ropa_markdown: string;
  incident_notice_markdown: string;
  disclaimer: string;
}
