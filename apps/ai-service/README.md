# Afyattude AI Service (`apps/ai-service`)

Internal FastAPI service providing human-gated clinical AI drafting and multimodal nutrition parsing for the Afyattude Metabolic Wellness Platform.

## Safety & Architecture Invariants

- **Mandatory Clinician Gate:** Triage drafts (`requires_clinician_review=True`), coaching drafts (`status="pending_review"`), and report narratives (`review_status="pending_clinician_review"`) are never released directly to members without clinician confirmation in Core Platform.
- **No LLM Clinical Arithmetic:** Never computes BMI, WHtR, HOMA-IR, or biomarker units. Report narratives operate strictly around locked `computed_metrics` JSON.
- **Prompt Injection Defense:** All member-supplied free text is wrapped in `<untrusted_external_input>...</untrusted_external_input>` delimiters with closing-tag sanitization.
- **Multi-Provider Model Gateway:** Routes across OpenAI, DeepSeek, Anthropic, and Google Gemini per workload scope (`client_triage`, `admin_copilot`, `reports`) with `global` fallback and strict non-leakage of API keys in errors/logs.
- **Snap & Verify Guardrail:** Photo analysis and English/Swahili meal text parsing enforce a strict maximum of 2 clarifying quick-taps.

## Local Setup

```powershell
python -m venv apps/ai-service/.venv
apps/ai-service/.venv/Scripts/python.exe -m pip install -e "apps/ai-service[dev]"
apps/ai-service/.venv/Scripts/python.exe -m pytest apps/ai-service/tests
```
