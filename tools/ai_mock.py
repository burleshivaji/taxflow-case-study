"""Simulated AI / OCR layer.

NOTHING HERE CALLS A MODEL. The case study explicitly allows fabricated AI
output, so this module is a deterministic stub that returns the *shape* a real
extraction service would return — value, confidence, grounded citations,
rationale, and a stated uncertainty — so the UI around it is genuinely exercised.

Determinism matters: seeding the RNG per document id means the same document
always "extracts" the same way, so demos are repeatable and the traceability
links stay stable across restarts. Swapping this for a real pipeline means
replacing `extract_document` and `generate_insights` with calls that return the
same dataclasses; no UI code would change.
"""

import random
from dataclasses import asdict, dataclass, field

from app import domain

MODEL_LABEL = "TaxLens-Sim v0.4"

# --------------------------------------------------------------------------
# Document type -> the fields a real extractor would pull off it
# --------------------------------------------------------------------------
DOC_FIELD_MAP: dict[str, list[tuple[str, str, str]]] = {
    # doc_type: [(box label, target return line, transformation note)]
    "W-2": [
        ("Box 1 — Wages, tips, other compensation", "Line 1a", "Summed across all W-2s for the taxpayer"),
        ("Box 2 — Federal income tax withheld", "Line 25a", "Summed across all W-2s"),
        ("Box 17 — State income tax", "State Line 14", "Carried to the state return"),
    ],
    "1099-INT": [
        ("Box 1 — Interest income", "Line 2b", "Summed with all other 1099-INT interest"),
        ("Box 4 — Federal income tax withheld", "Line 25b", "Summed across information returns"),
    ],
    "1099-DIV": [
        ("Box 1a — Total ordinary dividends", "Line 3b", "Summed across payers"),
        ("Box 1b — Qualified dividends", "Line 3a", "Subset of Box 1a; taxed at capital-gains rates"),
    ],
    "1099-NEC": [
        ("Box 1 — Nonemployee compensation", "Sch C Line 1", "Flows to Schedule C gross receipts"),
    ],
    "1099-B": [
        ("Proceeds", "Sch D Line 1b", "Netted against cost basis on Form 8949"),
        ("Cost basis", "Sch D Line 1e", "Reported basis per broker"),
    ],
    "1098": [
        ("Box 1 — Mortgage interest received", "Sch A Line 8a", "Deductible portion only; loan cap applied"),
        ("Box 5 — Mortgage insurance premiums", "Sch A Line 8d", "Subject to AGI phase-out"),
    ],
    "1098-T": [
        ("Box 1 — Payments received for qualified tuition", "Form 8863", "Net of scholarships in Box 5"),
    ],
    "K-1": [
        ("Box 1 — Ordinary business income", "Sch E Line 28", "Passed through from the entity"),
        ("Box 14 — Self-employment earnings", "Sch SE", "Basis for SE tax"),
    ],
    "1095-A": [
        ("Monthly premium amounts", "Form 8962", "Reconciled against advance premium tax credit"),
    ],
    "5498": [
        ("Box 1 — IRA contributions", "Sch 1 Line 20", "Deductible subject to income limits"),
    ],
    "Charitable receipt": [
        ("Contribution amount", "Sch A Line 11", "Aggregated; 60%-of-AGI limit applied"),
    ],
    "Property tax statement": [
        ("Real estate tax paid", "Sch A Line 5b", "Included in the $10,000 SALT cap"),
    ],
    "Business P&L": [
        ("Net profit", "Sch C Line 31", "Gross receipts less total expenses"),
    ],
    "Bank statement": [
        ("Interest credited", "Line 2b", "Cross-checked against 1099-INT"),
    ],
    "Prior year return": [
        ("Prior-year AGI", "Reference", "Used for e-file identity verification"),
    ],
}

DEFAULT_FIELDS = [("Reported amount", "Reference", "Manually mapped by the preparer")]

# --------------------------------------------------------------------------
# Insight templates. `{...}` slots are filled from the return's real numbers.
# --------------------------------------------------------------------------
RECOMMENDATION_TEMPLATES = [
    {
        "kind": "recommendation",
        "title": "Itemising beats the standard deduction by ${delta:,.0f}",
        "summary": "Schedule A totals ${itemized:,.0f} against a ${standard:,.0f} standard deduction.",
        "what_it_did": "Added the deductible amounts found on the mortgage interest statement, property tax bill and charitable receipts, then compared the total to the standard deduction for this filing status.",
        "rationale": "Mortgage interest (${mortgage:,.0f}) plus SALT capped at $10,000 plus charitable gifts (${charity:,.0f}) exceeds the standard deduction.",
        "uncertainty": "Two charitable receipts are handwritten and were read at lower confidence. If either amount is wrong, the margin narrows but the conclusion holds down to a ${floor:,.0f} swing.",
        "recommended_action": "Switch this return to itemised deductions",
        "severity": "info",
        "confidence": 0.93,
    },
    {
        "kind": "warning",
        "title": "Estimated tax payments may be short by ${shortfall:,.0f}",
        "summary": "Withholding plus estimates covers {covered:.0f}% of the projected liability; the safe-harbour threshold is 90%.",
        "what_it_did": "Compared total payments on the return against the projected liability and last year's tax.",
        "rationale": "Prior-year tax was ${prior:,.0f}, so the 100%-of-prior-year safe harbour requires ${needed:,.0f} in payments.",
        "uncertainty": "The projection assumes no further Q4 income. Self-employment income has been volatile month to month on this client.",
        "recommended_action": "Raise the Q4 estimate or discuss a penalty waiver",
        "severity": "caution",
        "confidence": 0.81,
    },
    {
        "kind": "anomaly",
        "title": "Interest income dropped {drop:.0f}% versus last year",
        "summary": "Reported interest is ${current:,.0f} against ${prior_amt:,.0f} in the prior year.",
        "what_it_did": "Compared this year's information returns to the prior-year return on file.",
        "rationale": "Only two 1099-INTs were received this year against four last year. A missing payer is the most common cause of a drop this size.",
        "uncertainty": "A closed account would produce exactly the same signal. This is a prompt to check, not a finding.",
        "recommended_action": "Ask the client whether an account was closed",
        "severity": "caution",
        "confidence": 0.68,
    },
    {
        "kind": "warning",
        "title": "Two documents look like duplicates of the same W-2",
        "summary": "Both carry EIN {ein} and identical Box 1 wages.",
        "what_it_did": "Compared employer identification numbers and box values across every wage document on the return.",
        "rationale": "Identical EIN, identical Box 1 and Box 2, uploaded 6 days apart — consistent with a re-upload rather than a second job.",
        "uncertainty": "A corrected W-2 (W-2c) would also match on EIN. Check the control number before discarding either copy.",
        "recommended_action": "Mark the older copy as superseded",
        "severity": "critical",
        "confidence": 0.88,
    },
    {
        "kind": "recommendation",
        "title": "Home-office deduction appears unclaimed",
        "summary": "Schedule C shows ${sched_c:,.0f} of net profit with no home-office expense.",
        "what_it_did": "Checked Schedule C expense lines against the client's questionnaire answer about working from home.",
        "rationale": "The client answered 'yes' to regular and exclusive business use of a home space, but no Form 8829 expense is present.",
        "uncertainty": "Square footage was not collected, so the deduction cannot be sized yet. The simplified method would be worth roughly ${simplified:,.0f}.",
        "recommended_action": "Request square footage and add Form 8829",
        "severity": "info",
        "confidence": 0.74,
    },
    {
        "kind": "summary",
        "title": "Return summary: {docs} documents, {fields} values extracted",
        "summary": "{high}% of extracted values came back at high confidence; {low} need a human check.",
        "what_it_did": "Ran extraction across every uploaded document and mapped each value to a return line.",
        "rationale": "Confidence is driven by print quality and form recognition. Machine-printed federal forms score highest; scans and photos score lowest.",
        "uncertainty": "Handwritten and photographed documents are where errors concentrate. They are listed first in the review queue for that reason.",
        "recommended_action": "Start with the low-confidence queue",
        "severity": "info",
        "confidence": 0.9,
    },
]

CITATION_RULES = [
    ("rule", "IRC §63(c) — standard deduction amounts for the tax year", "Internal Revenue Code"),
    ("rule", "IRC §164(b)(6) — $10,000 limitation on state and local taxes", "Internal Revenue Code"),
    ("rule", "IRC §6654(d) — required annual estimated tax payment", "Internal Revenue Code"),
    ("rule", "Pub. 587 — Business Use of Your Home, simplified method", "IRS Publication"),
]


@dataclass
class ExtractedValue:
    label: str
    raw_value: str
    normalized: float
    target_line: str
    transformation: str
    confidence: float
    page: int
    bbox: tuple[float, float, float, float]
    note: str = ""


@dataclass
class ExtractionResult:
    document_id: int
    model: str = MODEL_LABEL
    status: str = "complete"
    duration_ms: int = 0
    page_confidences: list[float] = field(default_factory=list)
    values: list[ExtractedValue] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        d["values"] = [asdict(v) for v in self.values]
        return d


# --------------------------------------------------------------------------
def _rng(document_id: int, salt: int = 0) -> random.Random:
    return random.Random(document_id * 7919 + salt)


def quality_penalty(source: str, doc_type: str) -> float:
    """Photographs and handwritten receipts genuinely extract worse than
    machine-printed federal forms. Encoding that here is what makes the
    confidence numbers feel earned rather than random."""
    penalty = 0.0
    if source == "client_photo":
        penalty += 0.16
    elif source == "firm_scan":
        penalty += 0.06
    if doc_type in {"Charitable receipt", "Bank statement", "Business P&L"}:
        penalty += 0.10
    if doc_type in {"K-1", "1099-B"}:
        penalty += 0.05
    return penalty


def extract_document(
    document_id: int,
    doc_type: str,
    source: str,
    page_count: int,
    base_amount: float,
    attempt: int = 0,
) -> ExtractionResult:
    """Fabricate a plausible extraction for one document."""
    rng = _rng(document_id, attempt)
    specs = DOC_FIELD_MAP.get(doc_type, DEFAULT_FIELDS)
    penalty = quality_penalty(source, doc_type)
    # A second pass ("re-run extraction") does slightly better — as a real
    # pipeline would with a deskew/upscale retry.
    boost = 0.07 * attempt

    values: list[ExtractedValue] = []
    for idx, (label, target, transform) in enumerate(specs):
        share = [1.0, 0.18, 0.06, 0.04][idx] if idx < 4 else 0.03
        amount = round(base_amount * share, 2)
        conf = max(0.42, min(0.995, rng.uniform(0.80, 0.985) - penalty + boost))
        values.append(
            ExtractedValue(
                label=label,
                raw_value=f"{amount:,.2f}",
                normalized=amount,
                target_line=target,
                transformation=transform,
                confidence=round(conf, 3),
                page=min(page_count, 1 + idx // 2),
                bbox=(
                    round(rng.uniform(8, 46), 1),
                    round(14 + idx * 12 + rng.uniform(0, 6), 1),
                    round(rng.uniform(24, 40), 1),
                    round(rng.uniform(3.4, 5.2), 1),
                ),
                note="Low print quality — verify against the original" if conf < 0.75 else "",
            )
        )

    page_confs = [round(max(0.5, min(0.99, rng.uniform(0.78, 0.98) - penalty + boost)), 3) for _ in range(page_count)]
    return ExtractionResult(
        document_id=document_id,
        status="complete",
        duration_ms=rng.randint(420, 2600),
        page_confidences=page_confs,
        values=values,
    )


def build_insight(template_index: int, numbers: dict, rng: random.Random) -> dict:
    """Render one insight template against a return's real (seeded) numbers."""
    tpl = RECOMMENDATION_TEMPLATES[template_index % len(RECOMMENDATION_TEMPLATES)]
    safe = dict(numbers)
    out = {}
    for key in ("title", "summary", "what_it_did", "rationale", "uncertainty"):
        try:
            out[key] = tpl[key].format(**safe)
        except (KeyError, IndexError, ValueError):
            out[key] = tpl[key]
    out["kind"] = tpl["kind"]
    out["severity"] = tpl["severity"]
    out["recommended_action"] = tpl["recommended_action"]
    out["confidence"] = round(min(0.99, max(0.45, tpl["confidence"] + rng.uniform(-0.09, 0.05))), 3)
    out["model_label"] = MODEL_LABEL
    out["confidence_band"] = domain.confidence_band(out["confidence"])
    return out


def rule_citation(rng: random.Random) -> tuple[str, str, str]:
    return rng.choice(CITATION_RULES)


def synthesize_page_text(doc_type: str, issuer: str, page: int, values: list[ExtractedValue], tax_year: int) -> str:
    """A fake OCR text layer, so the document viewer shows something that reads
    like a real form instead of a grey rectangle."""
    header = [
        f"{doc_type}  ·  Tax year {tax_year}",
        f"PAYER / EMPLOYER: {issuer}",
        f"Page {page}",
        "-" * 52,
    ]
    body = []
    for v in values:
        if v.page == page:
            body.append(f"{v.label:<48} {v.raw_value:>14}")
    if not body:
        body = [
            "(continuation page)",
            "",
            "See page 1 for reported amounts. This page contains",
            "filing instructions and payer contact information.",
        ]
    footer = [
        "-" * 52,
        "This is simulated document text generated for the",
        "TaxFlow prototype. No real taxpayer data is present.",
    ]
    return "\n".join(header + body + footer)
