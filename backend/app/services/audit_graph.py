"""LangGraph workflow orchestrating SSRF-safe fetch, deterministic audit, and LLM summary."""

import logging
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from app.core.config import get_settings
from app.services.fetcher import FetchError, FetchResult, fetch_public_page
from app.services.llm_client import LLMClient
from app.services.parser import (
    AuditChecks,
    RiskLevel,
    analyze_policy_clauses,
    build_deterministic_audit_narrative,
    parse_html_audit,
)

logger = logging.getLogger(__name__)


class AuditState(TypedDict, total=False):
    """State passed across the 3-node LangGraph passive audit pipeline."""

    url: str
    fetch_result: FetchResult
    policy_clauses: list[str]
    checks: AuditChecks
    compliance_score: int
    risk_level: RiskLevel
    ai_summary: str
    recommendations: list[str]
    llm_provider: str


def build_audit_graph(llm_client: LLMClient | None = None):
    """Compile a 3-node LangGraph StateGraph for passive UU PDP website auditing."""
    client = llm_client or LLMClient()

    async def validate_and_fetch_node(state: AuditState) -> AuditState:
        fetch_result = await fetch_public_page(state["url"])
        policy_clauses: list[str] = []

        # Run a quick pre-parse solely to check if there is a 1-hop privacy policy link
        initial_checks, _, _ = parse_html_audit(
            html=fetch_result.html,
            headers=fetch_result.headers,
            base_url=fetch_result.final_url,
            https_enabled=fetch_result.https_enabled,
        )
        if initial_checks.privacy_policy_url:
            settings = get_settings()
            try:
                policy_page = await fetch_public_page(
                    initial_checks.privacy_policy_url,
                    timeout_seconds=4.0,
                    max_bytes=settings.max_policy_bytes,
                    max_redirects=3,
                )
                policy_clauses = analyze_policy_clauses(policy_page.html)
            except (FetchError, ValueError):
                logger.debug("Optional 1-hop privacy policy fetch skipped.")

        return {
            "fetch_result": fetch_result,
            "policy_clauses": policy_clauses,
        }

    def deterministic_parser_node(state: AuditState) -> AuditState:
        fetch_result = state["fetch_result"]
        checks, score, risk_level = parse_html_audit(
            html=fetch_result.html,
            headers=fetch_result.headers,
            base_url=fetch_result.final_url,
            https_enabled=fetch_result.https_enabled,
            policy_clauses_found=state.get("policy_clauses", []),
        )
        return {
            "checks": checks,
            "compliance_score": score,
            "risk_level": risk_level,
        }

    async def llm_auditor_node(state: AuditState) -> AuditState:
        checks = state["checks"]
        score = state["compliance_score"]
        risk_level = state["risk_level"]
        target_host = state["fetch_result"].target_host

        checks_summary = {
            "https_enabled": checks.https_enabled,
            "privacy_policy_found": checks.privacy_policy_found,
            "trackers_detected": checks.trackers_detected,
            "personal_data_forms": checks.personal_data_forms,
            "security_headers": checks.security_headers,
            "privacy_contact_found": checks.privacy_contact_found,
            "policy_clauses_found": checks.policy_clauses_found,
        }
        llm_output = await client.generate_audit_narrative(
            target_host=target_host,
            score=score,
            risk_level=risk_level,
            checks_summary=checks_summary,
        )
        if llm_output is not None:
            summary, recs, provider = llm_output
            return {
                "ai_summary": summary,
                "recommendations": recs,
                "llm_provider": provider,
            }

        summary, recs = build_deterministic_audit_narrative(checks, score, risk_level)
        return {
            "ai_summary": summary,
            "recommendations": recs,
            "llm_provider": "deterministic_template",
        }

    graph = StateGraph(AuditState)
    graph.add_node("validate_and_fetch", validate_and_fetch_node)
    graph.add_node("deterministic_parser", deterministic_parser_node)
    graph.add_node("llm_auditor", llm_auditor_node)

    graph.add_edge(START, "validate_and_fetch")
    graph.add_edge("validate_and_fetch", "deterministic_parser")
    graph.add_edge("deterministic_parser", "llm_auditor")
    graph.add_edge("llm_auditor", END)

    return graph.compile()
