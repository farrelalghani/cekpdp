"""Unit tests for 12-point PP 33/2026 assessment logic and draft outputs."""

from app.services.assessment import evaluate_pp33_assessment


def test_assessment_triggers_dpia_and_dpo_for_high_risk_ai_processing():
    result = evaluate_pp33_assessment(
        {
            "processes_specific_data": True,
            "uses_ai_ml_profiling": True,
            "large_scale_monitoring": True,
            "cross_border_transfer": True,
            "uses_third_party_processors": True,
            "has_privacy_policy": False,
            "has_ropa": False,
            "has_processor_agreement": False,
            "has_consent_mechanism": False,
            "has_retention_policy": False,
            "has_incident_sop_72h": False,
            "has_data_subject_channel": False,
            "has_encryption_rbac": False,
        },
        organization_label="Klinik Sehat Nusantara",
    )
    assert result.has_specific_data is True
    assert result.requires_dpia is True
    assert result.requires_dpo is True
    assert result.readiness_score == 0
    assert result.risk_level == "HIGH"
    assert "Klinik Sehat Nusantara" in result.ropa_markdown
    assert "Pasal 74" in result.ropa_markdown
    assert "3 × 24 Jam" in result.incident_notice_markdown


def test_assessment_full_controls_scores_100():
    result = evaluate_pp33_assessment(
        {
            "processes_specific_data": False,
            "uses_ai_ml_profiling": False,
            "large_scale_monitoring": False,
            "public_service_processing": False,
            "cross_border_transfer": False,
            "uses_third_party_processors": False,
            "has_privacy_policy": True,
            "has_ropa": True,
            "has_processor_agreement": True,
            "has_consent_mechanism": True,
            "has_retention_policy": True,
            "has_incident_sop_72h": True,
            "has_data_subject_channel": True,
            "has_encryption_rbac": True,
        }
    )
    assert result.readiness_score == 100
    assert result.risk_level == "LOW"
    assert result.requires_dpia is False
    assert result.requires_dpo is False
