-- CekPDP.id Zero-PII Schema for Neon PostgreSQL
-- Prinsip: TIDAK menyimpan IP mentah, nama pemilik, email, atau isi kebijakan privasi.

CREATE TABLE IF NOT EXISTS scan_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_hash VARCHAR(64) NOT NULL,
    has_https BOOLEAN NOT NULL,
    has_privacy_policy BOOLEAN NOT NULL,
    trackers_count INT NOT NULL DEFAULT 0,
    forms_detected INT NOT NULL DEFAULT 0,
    compliance_score INT NOT NULL CHECK (compliance_score BETWEEN 0 AND 100),
    risk_level VARCHAR(20) NOT NULL,
    processing_ms INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_created_at ON scan_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_scan_logs_domain_hash ON scan_logs(domain_hash);

CREATE TABLE IF NOT EXISTS policy_generation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_category VARCHAR(50) NOT NULL,
    llm_provider VARCHAR(30) NOT NULL,
    processing_ms INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
