"""Demo dataset.

Everything here is fabricated. The point is volume and *variety*: enough returns
at enough different stages, with enough awkward edge cases (a duplicate W-2, a
handwritten receipt that extracts badly, a firm employee who is also a client,
a brand-new user who has never logged in) that the interface is tested against
something more honest than a single happy path.

Run standalone with:  python -m app.db.seed --reset
"""

import argparse
import random
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import domain
from app.core.security import hash_password
from app.db.session import Base, SessionLocal, engine
from app.models import (
    AICitation,
    AIOutput,
    Client,
    Document,
    DocumentPage,
    FieldSource,
    Message,
    OnboardingStep,
    QuestionnaireItem,
    ReturnEvent,
    ReturnField,
    Task,
    TaxReturn,
    Thread,
    User,
    UserRole,
    ValueRevision,
)
from app.services import ai_mock

DEMO_PASSWORD = "demo1234"
TAX_YEAR = 2025

FIRST_NAMES = [
    "Elena", "Marcus", "Tom", "Jess", "Dana", "Aaron", "Bianca", "Caleb", "Divya",
    "Ethan", "Farah", "Gabriel", "Hana", "Ibrahim", "Julia", "Kenji", "Lucia", "Malik", "Nadia",
    "Omar", "Petra", "Quentin", "Rosa", "Samir", "Tessa", "Ugo", "Vera", "Wesley", "Ximena",
    "Yusuf", "Zoe", "Adaeze", "Bruno", "Camille", "Dmitri", "Esme", "Felix", "Greta", "Hugo",
]
LAST_NAMES = [
    "Ruiz", "Lee", "Alvarez", "Nakamura", "Whitfield", "Okonkwo", "Bergstrom", "Castellanos",
    "Dubois", "Eriksen", "Fontaine", "Gallagher", "Haddad", "Ivanov", "Jensen", "Kowalski", "Lindqvist",
    "Moreau", "Nakashima", "Oyelaran", "Petrov", "Quintero", "Rasmussen", "Silva", "Tanaka", "Ueda",
    "Vasquez", "Wojcik", "Xu", "Yilmaz", "Zambrano",
]
BUSINESS_NAMES = [
    ("Bright Harbor Coffee", "LLC", "Food & beverage"),
    ("Northgate Dental", "S-Corp", "Healthcare"),
    ("Sable Creek Landscaping", "LLC", "Construction"),
    ("Vector Loom Studio", "S-Corp", "Design services"),
    ("Ridgeline Freight", "Partnership", "Logistics"),
    ("Copper Kettle Bakery", "LLC", "Food & beverage"),
    ("Halcyon Physiotherapy", "S-Corp", "Healthcare"),
    ("Meridian Data Works", "S-Corp", "Software"),
    ("Fernwood Property Group", "Partnership", "Real estate"),
    ("Ashfield Veterinary", "LLC", "Veterinary"),
]
STATES = ["CA", "NY", "TX", "IL", "WA", "MA", "CO", "OR", "GA", "NC", "AZ", "MN"]

EMPLOYERS = [
    "Northwind Logistics", "Cerulean Health Systems", "Pinegrove University", "Atlas Manufacturing",
    "Riverstone Consulting", "Lakeshore Retail Group", "Vantage Analytics", "Harbor Point Media",
    "Summit Ridge Energy", "Crestwood Public Schools",
]
BANKS = ["First Meridian Bank", "Coastal Credit Union", "Union Ridge Savings", "Halcyon Financial"]
BROKERS = ["Falcon Securities", "Beacon Wealth", "Traverse Investments"]

DOC_TYPE_POOL = [
    ("W-2", 0.95, "employer"),
    ("1099-INT", 0.70, "bank"),
    ("1099-DIV", 0.55, "broker"),
    ("1099-NEC", 0.35, "employer"),
    ("1099-B", 0.35, "broker"),
    ("1098", 0.50, "bank"),
    ("1098-T", 0.18, "other"),
    ("K-1", 0.25, "other"),
    ("1095-A", 0.22, "other"),
    ("5498", 0.30, "bank"),
    ("Charitable receipt", 0.60, "other"),
    ("Property tax statement", 0.45, "other"),
    ("Bank statement", 0.40, "bank"),
    ("Business P&L", 0.25, "other"),
    ("Prior year return", 0.65, "other"),
]

# Roughly what fraction of a taxpayer's income (or deduction total) each kind of
# document accounts for. Without this the numbers are technically "fake data" but
# obviously nonsense — a return whose wages exceed its AGI is the sort of thing a
# CPA spots in two seconds and stops trusting the rest of the screen.
TYPE_SHARE = {
    "W-2": 0.62,
    "1099-NEC": 0.20,
    "K-1": 0.26,
    "Business P&L": 0.30,
    "1099-B": 0.16,
    "1098": 0.11,
    "1099-DIV": 0.03,
    "1099-INT": 0.015,
    "1098-T": 0.035,
    "1095-A": 0.02,
    "5498": 0.025,
    "Charitable receipt": 0.02,
    "Property tax statement": 0.025,
    "Bank statement": 0.01,
    "Prior year return": 0.9,
}

QUESTION_BANK = [
    ("Personal", "Did your marital status change during {year}?", "We ask because filing status changes your standard deduction and bracket.", "Marriage certificate or divorce decree"),
    ("Personal", "Did you move to a different state during {year}?", "A move can mean part-year returns in two states.", "Closing statement or lease"),
    ("Dependents", "Did anyone new join your household in {year}?", "New dependents can unlock the Child Tax Credit.", "Social Security card"),
    ("Income", "Did you receive income that isn't on a W-2 or 1099?", "Cash, side work and hobby income are all reportable.", "Records of amounts received"),
    ("Income", "Did you sell any stock, crypto or property in {year}?", "Sales create a gain or loss even if you reinvested.", "1099-B or closing statement"),
    ("Home", "Did you pay mortgage interest on a primary or second home?", "Mortgage interest is deductible if you itemise.", "Form 1098"),
    ("Home", "Do you use part of your home regularly and exclusively for business?", "This can qualify for the home-office deduction.", "Square footage of the space"),
    ("Deductions", "Did you make charitable contributions over $250 to any single organisation?", "Gifts over $250 need a written acknowledgement.", "Donation receipts"),
    ("Deductions", "Did you have significant unreimbursed medical expenses?", "Deductible above 7.5% of adjusted gross income.", "Medical bills and EOBs"),
    ("Retirement", "Did you contribute to an IRA or take a retirement distribution?", "Contributions may be deductible; distributions are taxable.", "Form 5498 or 1099-R"),
    ("Education", "Did you or a dependent pay tuition in {year}?", "Education credits can be worth up to $2,500.", "Form 1098-T"),
    ("Business", "Did you purchase equipment for your business over $2,500?", "Larger purchases may be depreciated or expensed.", "Purchase invoices"),
    ("Foreign", "Did you hold a foreign bank account exceeding $10,000 at any point?", "This triggers an FBAR filing requirement.", "Account statements"),
    ("Payments", "Did you make estimated tax payments during {year}?", "We credit these against your final liability.", "Payment confirmations"),
]

# Client-owned tasks are written in the second person, because the client is who
# reads them. Firm-owned tasks are written for staff. Same table, two voices.
TASK_BANK = [
    ("document_request", "Upload your {doc_type} from {issuer}", "We need this to finish the income section of your return.", "client"),
    ("question", "Tell us how much you use your vehicle for work", "We have your mileage, but not the split between business and personal use.", "client"),
    ("document_request", "Send us the closing statement from your property sale", "We need it to work out the gain and whether any of it is exempt.", "client"),
    ("review", "Reconcile Schedule C expenses against the P&L", "Two categories don't tie out to the statement.", "firm"),
    ("review", "Second-check the K-1 basis calculation", "Prior-year basis carried forward needs verifying.", "firm"),
    ("correction", "Resolve the duplicate W-2 flagged by extraction", "Two documents share an EIN and Box 1 amount.", "firm"),
    ("question", "Do you use a room at home only for work?", "If it's used exclusively for business you may be able to claim a deduction.", "client"),
    ("efile", "Sign your e-file authorisation", "We need your signature on Form 8879 before we can submit your return.", "client"),
    ("review", "Verify state apportionment for the multi-state return", "Income sourcing across two states needs a manual check.", "firm"),
    ("document_request", "Send us your charitable donation receipts", "Gifts over $250 need a written acknowledgement from the charity.", "client"),
]

# Corrections clients actually send: a reason, how they'd say it, and whether the
# figure goes up or down. Variety matters — four identical notes on a dashboard
# read as fake immediately.
CLIENT_PROPOSALS = [
    ("missing_income", "My March statement shows more than the copy you have. I've uploaded the corrected page.", 1.09),
    ("duplicate", "I think this has been counted twice — the same amount appears on two of the documents I sent.", 0.62),
    ("not_mine", "I don't recognise this employer. I've never worked for them.", 0.0),
    ("wrong_value", "This looks like it's picked up the gross figure rather than the net one.", 0.84),
    ("missing_income", "This is missing the second quarter. The total should be higher.", 1.23),
    ("wrong_value", "I closed that account in March, so only part of the year should count.", 0.41),
    ("duplicate", "My accountant last year split this across two lines. I think it's doubled here.", 0.55),
]

# The firm's book, hand-picked. Each one exists to put a different state on the
# dashboard: something overdue, something blocked, something waiting on a
# signature, something already filed. Ten legible clients beat forty forgettable
# ones — a reviewer can hold this many in their head.
CURATED_CLIENTS = [
    dict(name="Malik Haddad", kind="individual", state="IL", city="Chicago",
         contact_name="Malik Haddad", contact_email="malik.haddad@example.com",
         phone="(312) 555-0164", address="1180 Wabash Ave, Apt 12", postal_code="60605",
         tin_last4="7741", hue=205, stage=domain.STAGE_REVIEW, complexity="complex",
         due_offset=-19, agi=198_400, segment="premium"),
    dict(name="Northgate Dental", kind="business", entity_type="S-Corp",
         industry="Healthcare", state="TX", city="Austin",
         contact_name="Yusuf Demir", contact_email="yusuf@northgatedental.com",
         phone="(512) 555-0118", address="4400 Burnet Rd, Suite 200", postal_code="78756",
         tin_last4="3092", hue=160, stage=domain.STAGE_OPEN_ITEMS, complexity="complex",
         due_offset=-14, agi=524_000, form="1120S", segment="premium"),
    dict(name="Rosa Lindqvist", kind="individual", state="MN", city="Minneapolis",
         contact_name="Rosa Lindqvist", contact_email="rosa.lindqvist@example.com",
         phone="(612) 555-0133", address="77 Lake Harriet Pkwy", postal_code="55410",
         tin_last4="5518", hue=290, stage=domain.STAGE_PREP, complexity="standard",
         due_offset=6, agi=112_700),
    dict(name="Tessa Gallagher", kind="individual", state="MA", city="Boston",
         contact_name="Tessa Gallagher", contact_email="tessa.gallagher@example.com",
         phone="(617) 555-0107", address="22 Beacon Hill Rd", postal_code="02108",
         tin_last4="2260", hue=35, stage=domain.STAGE_OPEN_ITEMS, complexity="standard",
         due_offset=-9, agi=88_300, seasonal=True),
    dict(name="Halcyon Physiotherapy", kind="business", entity_type="S-Corp",
         industry="Healthcare", state="CO", city="Denver",
         contact_name="Bianca Moreau", contact_email="bianca@halcyonphysio.com",
         phone="(303) 555-0155", address="915 Cherry Creek Dr", postal_code="80246",
         tin_last4="6607", hue=120, stage=domain.STAGE_APPROVAL, complexity="standard",
         due_offset=13, agi=246_800, form="1120S"),
    dict(name="Ibrahim Okonkwo", kind="individual", state="NY", city="Brooklyn",
         contact_name="Ibrahim Okonkwo", contact_email="ibrahim.okonkwo@example.com",
         phone="(718) 555-0126", address="341 Bergen St, Apt 3F", postal_code="11217",
         tin_last4="9184", hue=15, stage=domain.STAGE_DOCS, complexity="simple",
         due_offset=31, agi=61_200, seasonal=True),
    dict(name="Vector Loom Studio", kind="business", entity_type="LLC",
         industry="Design services", state="OR", city="Portland",
         contact_name="Camille Dubois", contact_email="camille@vectorloom.com",
         phone="(503) 555-0171", address="60 Alberta St", postal_code="97211",
         tin_last4="4453", hue=265, stage=domain.STAGE_PREP, complexity="standard",
         due_offset=21, agi=173_500),
    dict(name="Bruno Fontaine", kind="individual", state="CA", city="San Diego",
         contact_name="Bruno Fontaine", contact_email="bruno.fontaine@example.com",
         phone="(619) 555-0149", address="1204 Sunset Cliffs Blvd", postal_code="92107",
         tin_last4="8836", hue=195, stage=domain.STAGE_FILED, complexity="simple",
         due_offset=-40, agi=74_900),
    dict(name="Greta Bergstrom", kind="individual", state="WA", city="Spokane",
         contact_name="Greta Bergstrom", contact_email="greta.bergstrom@example.com",
         phone="(509) 555-0182", address="88 Riverside Ave", postal_code="99201",
         tin_last4="1375", hue=330, stage=domain.STAGE_FILING, complexity="standard",
         due_offset=-3, agi=131_000),
    dict(name="Ridgeline Freight", kind="business", entity_type="Partnership",
         industry="Logistics", state="GA", city="Atlanta",
         contact_name="Omar Haddad", contact_email="omar@ridgelinefreight.com",
         phone="(404) 555-0193", address="2900 Peachtree Industrial Blvd", postal_code="30341",
         tin_last4="7028", hue=85, stage=domain.STAGE_DOCS, complexity="complex",
         due_offset=45, agi=389_000, form="1065"),
]

THREAD_BANK = [
    ("Question about your mortgage interest statement", "document", "shared",
     ["The 1098 you uploaded shows $14,320 of interest, but the loan balance suggests it should be higher. Could you check whether there's a second statement from the servicer? The loan was transferred in June.",
      "Good catch — the loan moved to a new servicer mid-year. I'll dig out the other statement this week.",
      "Perfect, thank you. I'll hold the deduction section until it arrives."]),
    ("Rental property — repairs vs. improvements", "field", "shared",
     ["We've got $8,400 of work on the rental. Repairs are deductible now; improvements have to be depreciated. Could you send the invoices so we can split them correctly?",
      "Sending them over now. Most of it was the roof.",
      "Thanks. A full roof replacement is an improvement, so that portion gets depreciated over 27.5 years. I'll flag the split on the return so you can see it."]),
    ("Internal: basis question on the K-1", "field", "internal",
     ["Basis carried forward from last year doesn't tie to the partnership's ending capital. Difference is about $3,100.",
      "Prior preparer used tax basis, the K-1 is on 704(b). I'd reconcile to tax basis and note it in the file.",
      "Agreed. Reconciling and adding a workpaper note before this goes to review."]),
    ("Your return is ready for review", "general", "shared",
     ["Your 2025 return is prepared and in our internal review queue. You don't need to do anything right now — we'll send it over for your approval once review is complete, usually within two business days.",
      "Great, thanks for the update."]),
    ("Missing 1099-INT from Coastal Credit Union", "document", "shared",
     ["Last year you had interest income from Coastal Credit Union but we haven't seen a 1099-INT this year. Did you close that account?",
      "Yes, closed it in March. There was about $40 of interest before it closed.",
      "Thanks — under $10 payers don't always issue a form, but $40 does need reporting. Could you send the final statement?"]),
    ("Internal: client is slow on open items", "general", "internal",
     ["Third follow-up on the vehicle log with no response. Return is stuck at open items and the deadline is close.",
      "Give them a call rather than another message. If we don't hear back by Friday we should extend."]),
    ("Estimated payments for next year", "general", "shared",
     ["Based on this year's numbers your quarterly estimates should go up to about $2,400. I'll include vouchers with the final package.",
      "That's higher than I expected — can we talk through why?",
      "Of course. The main driver is the increase in consulting income; withholding from the W-2 no longer covers the whole liability."]),
]


# ---------------------------------------------------------------------------
STREETS = ["Maple Ave", "Cedar Ln", "Harbor Way", "Elm St", "Pine Ridge Rd",
           "Lakeview Dr", "Grant Ave", "Willow Creek Rd"]
CITIES = ["Springfield", "Riverton", "Fairview", "Northgate", "Clayton",
          "Brookhaven", "Ashford", "Milbrook"]


def _rng(seed: int) -> random.Random:
    return random.Random(seed)


def _contact(rng: random.Random, email: str, tin_kind: str) -> dict:
    """Administrative details for a generated client. Only the last four digits
    of any identifier are ever produced — a prototype has no business holding a
    full SSN or EIN, even a fake one."""
    return {
        "email": email,
        "phone": f"({rng.randint(200, 989)}) 555-{rng.randint(100, 199):04d}",
        "address_line": f"{rng.randint(12, 4800)} {rng.choice(STREETS)}",
        "city": rng.choice(CITIES),
        "postal_code": f"{rng.randint(10000, 99999)}",
        "tin_last4": f"{rng.randint(1000, 9999)}",
        "tin_kind": tin_kind,
    }


def _make_user(
    db: Session,
    email: str,
    name: str,
    roles: list[tuple[str, str | None, bool]],
    title: str | None = None,
    hue: int = 210,
    onboarded: bool = True,
) -> User:
    user = User(
        email=email,
        full_name=name,
        hashed_password=hash_password(DEMO_PASSWORD),
        title=title,
        avatar_hue=hue,
        has_completed_onboarding=onboarded,
    )
    db.add(user)
    db.flush()
    for role, scope, is_default in roles:
        db.add(UserRole(user_id=user.id, role=role, scope_label=scope, is_default=is_default))
    return user


# ---------------------------------------------------------------------------
def seed_if_empty(db: Session, scale: str = "full") -> bool:
    existing = db.scalar(select(func.count(User.id))) or 0
    if existing:
        return False
    seed_all(db, scale=scale)
    return True


def seed_all(db: Session, scale: str = "full") -> None:
    rng = _rng(20260806)
    today = date.today()
    now = datetime.now(timezone.utc)
    # The full book is ten curated clients plus the three showcase ones. Small
    # trims it further for the test suite, which doesn't need the breadth.
    n_extra_clients = len(CURATED_CLIENTS) if scale == "full" else 5

    print(f"[seed] building demo dataset (scale={scale})...")

    # -- Firm staff ---------------------------------------------------------
    admin = _make_user(db, "dana@meridiancpa.com", "Dana Whitfield",
                       [(domain.ROLE_ADMIN, "Meridian CPA — all offices", True)],
                       "Managing partner", 275)
    reviewer = _make_user(db, "marcus@meridiancpa.com", "Marcus Lee",
                          [(domain.ROLE_REVIEWER, "Individual & small business", True)],
                          "Senior reviewer, CPA", 200)
    tom = _make_user(db, "tom@meridiancpa.com", "Tom Alvarez",
                     [(domain.ROLE_PREPARER, "His book of returns", True)],
                     "Tax preparer, EA", 25)
    seasonal = _make_user(db, "jess@meridiancpa.com", "Jess Nakamura",
                          [(domain.ROLE_SEASONAL, "Data entry — Feb to Apr", True)],
                          "Seasonal associate", 320)
    preparers = [tom]
    # Seasonal staff carry a small book too — that is the whole point of the
    # role. They can see and key those returns but cannot verify AI output or
    # sign off, which is what makes the permission model visible in the demo.
    assignment_pool = [tom, tom, tom, tom, tom, seasonal]

    # -- Showcase clients ---------------------------------------------------
    # Elena is the brand-new user challenge 03 is about: never logged in,
    # nothing uploaded, no muscle memory.
    elena = _make_user(db, "elena@example.com", "Elena Ruiz",
                       [(domain.ROLE_INDIVIDUAL, "Personal return", True)],
                       "New client", 340, onboarded=False)
    sam = _make_user(db, "sam@brightharbor.com", "Sam Okonkwo",
                     [(domain.ROLE_BUSINESS_OWNER, "Bright Harbor Coffee LLC", True),
                      (domain.ROLE_INDIVIDUAL, "Personal return", False)],
                     "Owner, Bright Harbor Coffee", 95)
    db.flush()

    clients: list[Client] = []

    elena_client = Client(name="Elena Ruiz", kind="individual", state="CA",
                          primary_contact_id=elena.id, segment="standard",
                          email="elena@example.com", phone="(415) 555-0148",
                          address_line="2140 Fillmore St, Apt 4", city="San Francisco",
                          postal_code="94115", tin_last4="4417", tin_kind="SSN")
    sam_biz = Client(name="Bright Harbor Coffee LLC", kind="business", entity_type="LLC",
                     industry="Food & beverage", state="WA", primary_contact_id=sam.id,
                     segment="premium", email="accounts@brightharbor.com",
                     phone="(206) 555-0192", address_line="88 Harbor Way, Unit B",
                     city="Seattle", postal_code="98104", tin_last4="8802", tin_kind="EIN")
    sam_personal = Client(name="Sam Okonkwo", kind="individual", state="WA",
                          primary_contact_id=sam.id, segment="premium",
                          email="sam@brightharbor.com", phone="(206) 555-0177",
                          address_line="15 Pike Ridge Rd", city="Seattle",
                          postal_code="98122", tin_last4="6135", tin_kind="SSN")
    db.add_all([elena_client, sam_biz, sam_personal])
    db.flush()
    clients += [elena_client, sam_biz, sam_personal]

    # -- The rest of the book -----------------------------------------------
    # Every client here is deliberate. A wall of randomly generated names makes
    # a dashboard impressive and unreadable; a short, legible book means a
    # reviewer can hold the whole firm in their head while judging the product.
    extra: list[Client] = []
    for spec in CURATED_CLIENTS[:n_extra_clients]:
        if spec["kind"] == "business":
            owner = _make_user(
                db, spec["contact_email"], spec["contact_name"],
                [(domain.ROLE_BUSINESS_OWNER, spec["name"], True)],
                f"Owner, {spec['name']}", spec["hue"],
            )
        else:
            owner = _make_user(
                db, spec["contact_email"], spec["name"],
                [(domain.ROLE_INDIVIDUAL, "Personal return", True)], "Client", spec["hue"],
            )
        db.flush()
        extra.append(
            Client(
                name=spec["name"],
                kind=spec["kind"],
                entity_type=spec.get("entity_type"),
                industry=spec.get("industry"),
                state=spec["state"],
                city=spec["city"],
                primary_contact_id=owner.id,
                segment=spec.get("segment", "standard"),
                email=spec["contact_email"],
                phone=spec["phone"],
                address_line=spec["address"],
                postal_code=spec["postal_code"],
                tin_last4=spec["tin_last4"],
                tin_kind="EIN" if spec["kind"] == "business" else "SSN",
            )
        )
    clients += extra
    db.add_all(extra)
    db.flush()
    print(f"[seed]   {len(clients)} clients")

    # -- Returns ------------------------------------------------------------
    showcase = {
        elena_client.id: dict(stage=domain.STAGE_INTAKE, complexity="simple", preparer=tom,
                              due_offset=52, agi=68_400),
        sam_biz.id: dict(stage=domain.STAGE_PREP, complexity="complex", preparer=tom,
                         due_offset=11, agi=412_000, form="1120S"),
        sam_personal.id: dict(stage=domain.STAGE_OPEN_ITEMS, complexity="complex", preparer=tom,
                              due_offset=4, agi=286_500),
    }

    # Every curated client carries its own stage and deadline, so the spread
    # across the eight stages is designed rather than left to chance.
    by_name = {c["name"]: c for c in CURATED_CLIENTS}
    returns: list[TaxReturn] = []

    for client in clients:
        cfg = showcase.get(client.id) or by_name.get(client.name)
        if not cfg:
            continue

        stage = cfg["stage"]
        complexity = cfg["complexity"]
        preparer = seasonal if cfg.get("seasonal") else cfg.get("preparer", tom)
        due = today + timedelta(days=cfg["due_offset"])
        agi = cfg["agi"]
        form = cfg.get("form", "1040")

        blocked = None
        if stage == domain.STAGE_OPEN_ITEMS and rng.random() < 0.55:
            blocked = rng.choice([
                "Waiting on the vehicle mileage log",
                "Missing the closing statement for the property sale",
                "Awaiting the corrected 1099-B from the broker",
                "Client has not confirmed dependent details",
            ])

        filed_at = now - timedelta(days=rng.randint(3, 40)) if stage == domain.STAGE_FILED else None
        refund = round(rng.uniform(400, 9_800), 2) if rng.random() < 0.6 else None
        balance = None if refund else round(rng.uniform(300, 14_500), 2)

        ret = TaxReturn(
            client_id=client.id,
            tax_year=TAX_YEAR,
            form_type=form,
            stage=stage,
            blocked_reason=blocked,
            preparer_id=preparer.id,
            reviewer_id=reviewer.id if domain.stage_index(stage) >= domain.stage_index(domain.STAGE_REVIEW) else None,
            due_date=due,
            filed_at=filed_at,
            extension_filed=rng.random() < 0.25,
            refund_amount=refund,
            balance_due=balance,
            agi=agi,
            complexity=complexity,
            fee_estimate=round(rng.uniform(450, 4_800), 2),
            created_at=now - timedelta(days=rng.randint(30, 150)),
            updated_at=now - timedelta(hours=rng.randint(1, 400)),
        )
        db.add(ret)
        returns.append(ret)
    db.flush()
    print(f"[seed]   {len(returns)} returns")

    # -- Per-return content -------------------------------------------------
    totals = {"docs": 0, "pages": 0, "fields": 0, "sources": 0, "tasks": 0,
              "threads": 0, "messages": 0, "ai": 0, "questions": 0, "events": 0}

    for ret in returns:
        deep = ret.client_id in showcase
        counts = _build_return_content(db, ret, rng, deep=deep, today=today, now=now,
                                       preparers=preparers, reviewer=reviewer, admin=admin,
                                       seasonal=seasonal)
        for k, v in counts.items():
            totals[k] += v
        db.flush()

    # -- Onboarding for the brand-new client --------------------------------
    elena_return = next(r for r in returns if r.client_id == elena_client.id)
    steps = [
        ("verify", "Confirm your details", "Check your name, address and filing status. Takes about a minute.",
         "Review details", f"/returns/{elena_return.id}/questionnaire", 2),
        ("upload", "Upload your first document", "Start with your W-2. You can photograph it — we'll read it for you.",
         "Upload now", f"/returns/{elena_return.id}/documents", 3),
        ("questions", "Answer a few questions", "A short set of questions so we know which forms apply to you.",
         "Start questions", f"/returns/{elena_return.id}/questionnaire", 6),
        ("meet", "Say hello to your preparer", "Tom will handle your return. Send him anything he should know.",
         "Send a message", f"/returns/{elena_return.id}/messages", 2),
    ]
    for i, (key, title, desc, cta, route, mins) in enumerate(steps):
        db.add(OnboardingStep(user_id=elena.id, return_id=elena_return.id, key=key, title=title,
                              description=desc, cta_label=cta, cta_route=route, minutes=mins, sort_order=i))

    db.commit()
    print("[seed] done:", ", ".join(f"{v} {k}" for k, v in totals.items()))
    print(f"[seed] demo logins — password '{DEMO_PASSWORD}':")
    for email in ("dana@meridiancpa.com", "marcus@meridiancpa.com",
                  "tom@meridiancpa.com", "jess@meridiancpa.com", "elena@example.com",
                  "sam@brightharbor.com"):
        print(f"[seed]   {email}")


# ---------------------------------------------------------------------------
def _build_return_content(db, ret, rng, *, deep, today, now, preparers, reviewer, admin, seasonal) -> dict:
    counts = dict.fromkeys(
        ["docs", "pages", "fields", "sources", "tasks", "threads", "messages", "ai", "questions", "events"], 0
    )
    stage_idx = domain.stage_index(ret.stage)
    client_user_id = ret.client.primary_contact_id
    preparer_id = ret.preparer_id

    # --- documents ---------------------------------------------------------
    if ret.stage == domain.STAGE_INTAKE:
        n_docs = rng.randint(0, 2)
    elif deep:
        n_docs = rng.randint(16, 26)
    elif ret.complexity == "complex":
        n_docs = rng.randint(18, 34)
    elif ret.complexity == "standard":
        n_docs = rng.randint(8, 16)
    else:
        n_docs = rng.randint(4, 9)

    documents: list[Document] = []
    doc_specs: list[tuple[Document, ai_mock.ExtractionResult]] = []

    # Pick every document type up front so each one can be given a *share* of the
    # taxpayer's income rather than an independent random amount. Three W-2s then
    # split the wage total between them instead of each claiming all of it.
    chosen = [_weighted_doc_type(rng) for _ in range(n_docs)]
    type_counts = Counter(t for t, _, _ in chosen)
    income_basis = float(ret.agi or 60000)

    for i, (doc_type, _, issuer_kind) in enumerate(chosen):
        issuer = {
            "employer": rng.choice(EMPLOYERS),
            "bank": rng.choice(BANKS),
            "broker": rng.choice(BROKERS),
        }.get(issuer_kind, rng.choice(EMPLOYERS + BANKS))

        source = rng.choice(
            ["client_upload"] * 5 + ["client_photo"] * 3 + ["firm_scan"] * 2 + ["bank_connect"]
        )
        pages = rng.randint(1, 3) if doc_type not in ("Prior year return", "Business P&L") else rng.randint(4, 9)
        uploaded = now - timedelta(days=rng.randint(1, 90), hours=rng.randint(0, 23))

        doc = Document(
            return_id=ret.id,
            name=f"{doc_type}_{issuer.split()[0]}_{ret.tax_year}{'' if i == 0 else f'_{i}'}.pdf",
            doc_type=doc_type,
            issuer=issuer,
            tax_year=ret.tax_year,
            page_count=pages,
            size_kb=rng.randint(90, 3200),
            source=source,
            uploaded_by_id=client_user_id if source.startswith("client") else preparer_id,
            uploaded_at=uploaded,
            is_client_visible=True,
            tags=[t for t in [doc_type, "photographed" if source == "client_photo" else None] if t],
        )
        db.add(doc)
        db.flush()

        share = TYPE_SHARE.get(doc_type, 0.05) / max(1, type_counts[doc_type])
        result = ai_mock.extract_document(
            document_id=doc.id, doc_type=doc_type, source=source,
            page_count=pages, base_amount=round(income_basis * share * rng.uniform(0.85, 1.15), 2),
        )
        doc.ocr_status = "complete" if rng.random() > 0.06 else rng.choice(["needs_review", "processing"])
        doc.ocr_confidence = round(sum(result.page_confidences) / len(result.page_confidences), 3)

        for p in range(1, pages + 1):
            db.add(DocumentPage(
                document_id=doc.id, page_number=p,
                ocr_text=ai_mock.synthesize_page_text(doc_type, issuer, p, result.values, ret.tax_year),
                layout={"width": 850, "height": 1100},
            ))
            counts["pages"] += 1

        documents.append(doc)
        doc_specs.append((doc, result))
        counts["docs"] += 1

    # A deliberate duplicate so the AI has something real to flag.
    if deep and documents:
        w2s = [d for d in documents if d.doc_type == "W-2"]
        if w2s:
            orig = w2s[0]
            dupe = Document(
                return_id=ret.id, name=orig.name.replace(".pdf", "_copy.pdf"), doc_type="W-2",
                issuer=orig.issuer, tax_year=ret.tax_year, page_count=orig.page_count,
                size_kb=orig.size_kb + 3, source="client_photo", uploaded_by_id=client_user_id,
                uploaded_at=orig.uploaded_at + timedelta(days=6), ocr_status="complete",
                ocr_confidence=round((orig.ocr_confidence or 0.8) - 0.11, 3),
                tags=["W-2", "possible duplicate"],
            )
            db.add(dupe)
            db.flush()
            db.add(DocumentPage(document_id=dupe.id, page_number=1,
                                ocr_text=ai_mock.synthesize_page_text("W-2", orig.issuer, 1, [], ret.tax_year),
                                layout={"width": 850, "height": 1100}))
            documents.append(dupe)
            counts["docs"] += 1
            counts["pages"] += 1

    # --- fields, built from the extracted values so the numbers reconcile ---
    by_line: dict[str, list[tuple[Document, ai_mock.ExtractedValue]]] = {}
    for doc, result in doc_specs:
        for v in result.values:
            if v.target_line == "Reference":
                continue
            by_line.setdefault(v.target_line, []).append((doc, v))

    LINE_META = {
        "Line 1a": ("Income", "Wages, salaries, tips", 10),
        "Line 2b": ("Income", "Taxable interest", 20),
        "Line 3a": ("Income", "Qualified dividends", 30),
        "Line 3b": ("Income", "Ordinary dividends", 31),
        "Sch C Line 1": ("Business income", "Gross receipts or sales", 40),
        "Sch C Line 31": ("Business income", "Net profit or loss", 45),
        "Sch D Line 1b": ("Capital gains", "Proceeds from sales", 50),
        "Sch D Line 1e": ("Capital gains", "Cost or other basis", 51),
        "Sch E Line 28": ("Pass-through income", "Partnership / S-Corp income", 60),
        "Sch A Line 5b": ("Itemised deductions", "State and local real estate taxes", 70),
        "Sch A Line 8a": ("Itemised deductions", "Home mortgage interest", 71),
        "Sch A Line 8d": ("Itemised deductions", "Mortgage insurance premiums", 72),
        "Sch A Line 11": ("Itemised deductions", "Gifts to charity", 73),
        "Sch 1 Line 20": ("Adjustments", "IRA deduction", 80),
        "Line 25a": ("Payments", "Federal tax withheld from W-2", 90),
        "Line 25b": ("Payments", "Federal tax withheld from 1099s", 91),
        "State Line 14": ("State", "State income tax withheld", 95),
        "Sch SE": ("Business income", "Self-employment earnings", 46),
        "Form 8863": ("Credits", "Education credits", 85),
        "Form 8962": ("Credits", "Premium tax credit reconciliation", 86),
    }

    created_fields: list[ReturnField] = []
    for line, entries in by_line.items():
        section, label, order = LINE_META.get(line, ("Other", line, 200))
        total = round(sum(v.normalized for _, v in entries), 2)
        avg_conf = sum(v.confidence for _, v in entries) / len(entries)

        # State progression mirrors how far the return has actually got.
        if ret.stage == domain.STAGE_FILED:
            state, origin = "locked", "ai_extracted"
        elif stage_idx >= domain.stage_index(domain.STAGE_REVIEW) and rng.random() < 0.75:
            state, origin = "verified", "ai_extracted"
        elif avg_conf < 0.78 or rng.random() < 0.12:
            state, origin = "needs_approval", "ai_extracted"
        else:
            state, origin = "ai_suggested", "ai_extracted"

        field = ReturnField(
            return_id=ret.id,
            form="Form 1040" if not line.startswith("Sch") and not line.startswith("Form") else line.split()[0],
            schedule=line.split(" Line")[0] if line.startswith("Sch") else None,
            section=section,
            line_ref=line,
            label=label,
            value=total,
            display_value=f"${total:,.2f}",
            origin=origin,
            state=state,
            confidence=round(avg_conf, 3) if state in ("ai_suggested", "needs_approval") else None,
            locked_reason="Filed with the IRS on "
                          + (ret.filed_at.strftime("%d %b %Y") if ret.filed_at else "an earlier date")
            if state == "locked" else None,
            verified_by_id=reviewer.id if state == "verified" else None,
            verified_at=now - timedelta(days=rng.randint(1, 12)) if state == "verified" else None,
            sort_order=order,
        )
        db.add(field)
        db.flush()
        created_fields.append(field)
        counts["fields"] += 1

        # Every value starts with the extraction that produced it, so the
        # history panel is never empty.
        db.add(ValueRevision(
            field_id=field.id, return_id=ret.id, kind="ai_extracted",
            new_value=total, actor_role="preparer",
            note=f"Read from {len(entries)} document(s) by {ai_mock.MODEL_LABEL}.",
            created_at=now - timedelta(days=rng.randint(8, 40)),
        ))
        if state == "verified":
            db.add(ValueRevision(
                field_id=field.id, return_id=ret.id, kind="reviewer_verified",
                previous_value=total, new_value=total,
                actor_id=reviewer.id, actor_role="reviewer",
                created_at=field.verified_at or now,
            ))
        if state == "locked":
            field.locked_by_id = reviewer.id
            field.locked_at = ret.filed_at or now
            field.state_before_lock = "verified"
            db.add(ValueRevision(
                field_id=field.id, return_id=ret.id, kind="locked",
                previous_value=total, new_value=total,
                actor_id=reviewer.id, actor_role="reviewer",
                note="Locked after filing.",
                created_at=ret.filed_at or now,
            ))

        multi = len(entries) > 1
        for doc, v in entries:
            db.add(FieldSource(
                field_id=field.id, document_id=doc.id, page_number=v.page,
                bbox_x=v.bbox[0], bbox_y=v.bbox[1], bbox_w=v.bbox[2], bbox_h=v.bbox[3],
                extracted_label=v.label, extracted_raw_value=f"${v.raw_value}",
                contribution=v.normalized,
                transformation=(f"{v.transformation}. This document contributes "
                                f"${v.normalized:,.2f} of the ${total:,.2f} total.")
                if multi else v.transformation,
                confidence=v.confidence,
            ))
            counts["sources"] += 1

    # --- calculated fields, with real formulas over the fields above -------
    income_fields = [f for f in created_fields if f.section in ("Income", "Business income", "Pass-through income")]
    deduction_fields = [f for f in created_fields if f.section == "Itemised deductions"]
    payment_fields = [f for f in created_fields if f.section == "Payments"]

    def _calc(line_ref, label, section, inputs, order, formula_verb="Sum of"):
        total = round(sum(float(f.value or 0) for f in inputs), 2)
        fld = ReturnField(
            return_id=ret.id, form="Form 1040", section=section, line_ref=line_ref, label=label,
            value=total, display_value=f"${total:,.2f}",
            origin="calculated",
            state="locked" if ret.stage == domain.STAGE_FILED else "calculated",
            calc_formula=f"{formula_verb} {', '.join(f.line_ref for f in inputs)}" if inputs else "Not yet computed",
            calc_inputs=[{"field_id": f.id, "line_ref": f.line_ref, "label": f.label,
                          "value": float(f.value or 0)} for f in inputs],
            locked_reason="Derived from other lines — change the inputs instead."
            if ret.stage != domain.STAGE_FILED else "Filed with the IRS.",
            sort_order=order,
        )
        db.add(fld)
        counts["fields"] += 1
        return fld

    if income_fields:
        total_income = _calc("Line 9", "Total income", "Totals", income_fields, 300)
        db.flush()
        _calc("Line 11", "Adjusted gross income", "Totals", [total_income], 310,
              formula_verb="Total income less adjustments:")
        db.flush()
        if deduction_fields:
            _calc("Line 12", "Itemised deductions", "Totals", deduction_fields, 320)
        if payment_fields:
            _calc("Line 33", "Total payments", "Totals", payment_fields, 330)

        # Make the return header agree with the return itself: the AGI on the
        # summary card is the AGI the lines actually add up to, and the refund is
        # payments less a liability derived from those same payments. Otherwise
        # the traceability story falls apart at the first total.
        ret.agi = round(float(total_income.value or 0), 2)
        payments_total = round(sum(float(f.value or 0) for f in payment_fields), 2)
        if payments_total > 0:
            liability = round(payments_total * rng.uniform(0.72, 1.28), 2)
            delta = round(payments_total - liability, 2)
            if delta >= 0:
                ret.refund_amount, ret.balance_due = delta, None
            else:
                ret.refund_amount, ret.balance_due = None, abs(delta)

    # --- tasks -------------------------------------------------------------
    n_tasks = rng.randint(3, 7) if ret.stage != domain.STAGE_FILED else rng.randint(0, 1)
    for _ in range(n_tasks):
        cat, title_tpl, desc, side = rng.choice(TASK_BANK)
        doc = rng.choice(documents) if documents else None
        title = title_tpl.format(
            doc_type=doc.doc_type if doc else "1099-INT",
            issuer=doc.issuer if doc else "your bank",
        )
        status = rng.choice(["open"] * 5 + ["in_progress"] * 2 + ["done"] * 2 + ["blocked"])
        if ret.stage == domain.STAGE_FILED:
            status = "done"
        db.add(Task(
            return_id=ret.id, title=title, description=desc, category=cat,
            owner_id=client_user_id if side == "client" else preparer_id,
            owner_side=side, status=status,
            priority=rng.choice(["normal"] * 4 + ["high"] * 2 + ["urgent", "low"]),
            is_blocking=(ret.stage == domain.STAGE_OPEN_ITEMS and side == "client" and rng.random() < 0.5),
            due_date=today + timedelta(days=rng.randint(-14, 40)),
            created_at=now - timedelta(days=rng.randint(2, 60)),
            completed_at=now - timedelta(days=rng.randint(1, 10)) if status == "done" else None,
            document_id=doc.id if doc and cat == "document_request" else None,
            field_id=rng.choice(created_fields).id if created_fields and cat == "review" else None,
        ))
        counts["tasks"] += 1

    # --- conversations -----------------------------------------------------
    n_threads = rng.randint(2, 4) if deep else rng.randint(1, 3)
    if ret.stage == domain.STAGE_INTAKE:
        n_threads = 1
    for subject, topic, visibility, bodies in rng.sample(THREAD_BANK, min(n_threads, len(THREAD_BANK))):
        anchor_doc = rng.choice(documents) if documents and topic == "document" else None
        anchor_field = rng.choice(created_fields) if created_fields and topic == "field" else None
        created = now - timedelta(days=rng.randint(3, 45))
        thread = Thread(
            return_id=ret.id, subject=subject, visibility=visibility, topic=topic,
            document_id=anchor_doc.id if anchor_doc else None,
            field_id=anchor_field.id if anchor_field else None,
            next_action_side="client" if len(bodies) % 2 == 1 else "firm",
            next_action_user_id=client_user_id if len(bodies) % 2 == 1 else preparer_id,
            status="resolved" if rng.random() < 0.25 else
                   ("awaiting_client" if len(bodies) % 2 == 1 else "awaiting_firm"),
            created_at=created,
            updated_at=created + timedelta(days=len(bodies)),
        )
        db.add(thread)
        db.flush()
        counts["threads"] += 1

        for j, body in enumerate(bodies):
            if visibility == "internal":
                author = preparer_id if j % 2 == 0 else reviewer.id
                vis = "internal"
            else:
                author = preparer_id if j % 2 == 0 else client_user_id
                vis = "shared"
            db.add(Message(thread_id=thread.id, author_id=author, body=body, visibility=vis,
                           created_at=created + timedelta(days=j, hours=rng.randint(1, 8))))
            counts["messages"] += 1

        # An internal aside inside a client-visible thread — the permission case
        # that is easy to claim and hard to actually build.
        if visibility == "shared" and rng.random() < 0.5:
            db.add(Message(
                thread_id=thread.id, author_id=preparer_id, visibility="internal",
                body=rng.choice([
                    "Note to file: if this doesn't arrive by Friday we should extend rather than rush it.",
                    "Reviewer FYI — I've assumed the servicer transfer is legitimate; worth a second look at review.",
                    "Client has been slow historically. Flagging early so the deadline doesn't creep up on us.",
                ]),
                created_at=created + timedelta(days=len(bodies), hours=2),
            ))
            counts["messages"] += 1

    # --- AI outputs --------------------------------------------------------
    n_ai = rng.randint(4, 6) if deep else rng.randint(2, 4)
    agi_val = float(ret.agi or 80000)
    numbers = {
        "delta": agi_val * 0.04, "itemized": agi_val * 0.22, "standard": 14_600,
        "mortgage": agi_val * 0.11, "charity": agi_val * 0.03, "floor": agi_val * 0.01,
        "shortfall": agi_val * 0.05, "covered": rng.uniform(62, 88), "prior": agi_val * 0.19,
        "needed": agi_val * 0.21, "drop": rng.uniform(28, 71), "current": agi_val * 0.012,
        "prior_amt": agi_val * 0.031, "ein": f"{rng.randint(10, 99)}-{rng.randint(1000000, 9999999)}",
        "sched_c": agi_val * 0.42, "simplified": rng.uniform(900, 1500),
        "docs": counts["docs"], "fields": counts["fields"],
        "high": rng.randint(64, 88), "low": max(1, counts["fields"] // 5),
    }
    for k in rng.sample(range(len(ai_mock.RECOMMENDATION_TEMPLATES)),
                        min(n_ai, len(ai_mock.RECOMMENDATION_TEMPLATES))):
        insight = ai_mock.build_insight(k, numbers, rng)
        target_field = rng.choice(created_fields) if created_fields and rng.random() < 0.6 else None
        target_doc = rng.choice(documents) if documents and rng.random() < 0.7 else None

        status = "pending"
        if ret.stage == domain.STAGE_FILED:
            status = rng.choice(["accepted", "accepted", "corrected", "rejected"])
        elif stage_idx >= domain.stage_index(domain.STAGE_REVIEW):
            status = rng.choice(["pending", "accepted", "accepted", "corrected"])

        out = AIOutput(
            return_id=ret.id, kind=insight["kind"], title=insight["title"], summary=insight["summary"],
            rationale=insight["rationale"], what_it_did=insight["what_it_did"],
            uncertainty=insight["uncertainty"], recommended_action=insight["recommended_action"],
            confidence=insight["confidence"], severity=insight["severity"],
            model_label=insight["model_label"], status=status,
            suggested_value=f"${target_field.value:,.2f}" if target_field else None,
            corrected_value=f"${float(target_field.value or 0) * 1.04:,.2f}"
            if target_field and status == "corrected" else None,
            correction_reason="wrong_value" if status == "corrected" else None,
            correction_note="Source document showed a corrected amount on the second page."
            if status == "corrected" else None,
            field_id=target_field.id if target_field else None,
            document_id=target_doc.id if target_doc else None,
            reviewed_by_id=reviewer.id if status != "pending" else None,
            reviewed_at=now - timedelta(days=rng.randint(1, 15)) if status != "pending" else None,
            created_at=now - timedelta(days=rng.randint(1, 30)),
        )
        db.add(out)
        db.flush()
        counts["ai"] += 1

        if target_doc:
            page = rng.randint(1, target_doc.page_count)
            db.add(AICitation(
                ai_output_id=out.id, document_id=target_doc.id, page_number=page,
                quote=f"{target_doc.doc_type} · {target_doc.issuer} — reported amount "
                      f"${float(target_field.value or 0):,.2f}" if target_field
                      else f"{target_doc.doc_type} · {target_doc.issuer}",
                locator=f"Page {page}, box region", relevance=round(rng.uniform(0.74, 0.98), 2),
                kind="document",
            ))
        kind, text_, src = ai_mock.rule_citation(rng)
        db.add(AICitation(ai_output_id=out.id, document_id=None, page_number=0, quote=text_,
                          locator=src, relevance=round(rng.uniform(0.6, 0.9), 2), kind="rule"))
        if rng.random() < 0.4:
            db.add(AICitation(
                ai_output_id=out.id, document_id=None, page_number=0,
                quote=f"Prior-year return ({ret.tax_year - 1}) reported ${agi_val * 0.94:,.0f} of adjusted gross income.",
                locator=f"{ret.tax_year - 1} Form 1040", relevance=0.71, kind="prior_year",
            ))

    # --- a live client proposal, waiting on the firm -----------------------
    # Showcase returns carry one unresolved correction from the taxpayer so the
    # "clients propose, the firm decides" loop is visible without anyone having
    # to create one first.
    if deep and created_fields and client_user_id:
        target = rng.choice([f for f in created_fields if f.state != "locked"] or created_fields)
        reason, note, direction = rng.choice(CLIENT_PROPOSALS)
        proposed = round(float(target.value or 1000) * direction, 2)
        db.add(ValueRevision(
            field_id=target.id, return_id=ret.id, kind="client_proposed",
            previous_value=target.value, new_value=proposed,
            reason=reason, note=note,
            status="pending",
            actor_id=client_user_id, actor_role="individual",
            created_at=now - timedelta(days=rng.randint(1, 5)),
        ))
        if target.state in ("ai_suggested", "verified", "editable"):
            target.state = "needs_approval"

    # --- AI edge cases -----------------------------------------------------
    # Every showcase return carries one output whose sources disagree and one
    # with nothing to back it up. These are the two situations where a
    # confidence percentage on its own is actively misleading, so the UI has to
    # say something different — and it needs real data to say it about.
    if deep and documents:
        doc_a, doc_b = documents[0], documents[min(1, len(documents) - 1)]
        field_c = rng.choice(created_fields) if created_fields else None
        amount = float(field_c.value or 4200) if field_c else 4200.0

        conflicting = AIOutput(
            return_id=ret.id,
            kind="warning",
            title="Two documents report different wages for the same employer",
            summary=f"{doc_a.issuer} appears on two documents with amounts "
                    f"${amount:,.2f} and ${amount * 1.18:,.2f}.",
            what_it_did="Matched documents by employer identification number and compared "
                        "the wage boxes on each.",
            rationale="Both documents carry the same EIN and tax year. One is an original "
                      "filing and the other may be a corrected W-2c, but the control numbers "
                      "differ so the order cannot be determined from the documents alone.",
            uncertainty="There is no way to tell which figure is correct without asking the "
                        "employer or the client. Do not accept either value on the model's word.",
            recommended_action="Ask the client which statement is current",
            confidence=0.52,
            severity="critical",
            evidence_state="conflicting",
            conflict_note=f"{doc_a.name} reports ${amount:,.2f}; {doc_b.name} reports "
                          f"${amount * 1.18:,.2f}. The difference is ${amount * 0.18:,.2f}.",
            status="pending",
            suggested_value=f"${amount:,.2f}",
            field_id=field_c.id if field_c else None,
            document_id=doc_a.id,
            created_at=now - timedelta(days=rng.randint(1, 6)),
        )
        db.add(conflicting)
        db.flush()
        counts["ai"] += 1
        for d, amt in ((doc_a, amount), (doc_b, amount * 1.18)):
            db.add(AICitation(
                ai_output_id=conflicting.id, document_id=d.id, page_number=1,
                quote=f"{d.doc_type} · {d.issuer} — Box 1 wages ${amt:,.2f}",
                locator=f"{d.name}, page 1", relevance=0.9, kind="document",
            ))

        missing = AIOutput(
            return_id=ret.id,
            kind="anomaly",
            title="Deduction claimed with no supporting document",
            summary=f"${amount * 0.31:,.2f} of charitable giving is on the return, but no "
                    "receipt or acknowledgement letter was uploaded.",
            what_it_did="Checked every deduction line for at least one linked source document.",
            rationale="The amount was entered manually rather than extracted, and nothing in "
                      "the document set supports it.",
            uncertainty="No evidence was found either way. This is not a finding that the "
                        "deduction is wrong — only that nothing on file substantiates it.",
            recommended_action="Request the acknowledgement letter before filing",
            confidence=0.44,
            severity="caution",
            evidence_state="missing",
            status="pending",
            suggested_value=None,
            field_id=None,
            document_id=None,
            created_at=now - timedelta(days=rng.randint(1, 9)),
        )
        db.add(missing)
        db.flush()
        counts["ai"] += 1
        # Deliberately no citations — the UI must handle an empty evidence list.

    # --- questionnaire -----------------------------------------------------
    n_q = 14 if deep else rng.randint(8, 12)
    for i, (section, q, help_text, triggers) in enumerate(QUESTION_BANK[:n_q]):
        answered = ret.stage != domain.STAGE_INTAKE and rng.random() < (
            0.9 if stage_idx >= domain.stage_index(domain.STAGE_REVIEW) else 0.55
        )
        db.add(QuestionnaireItem(
            return_id=ret.id, section=section, question=q.format(year=ret.tax_year),
            help_text=help_text,
            answer=rng.choice(["Yes", "No", "No", "Yes — details to follow"]) if answered else None,
            status="answered" if answered else rng.choice(["unanswered"] * 4 + ["needs_followup"]),
            required=i < 8, sort_order=i, triggers=triggers,
            answered_at=now - timedelta(days=rng.randint(1, 40)) if answered else None,
        ))
        counts["questions"] += 1

    # --- timeline ----------------------------------------------------------
    events = [("stage_change", "Engagement opened", "shared", domain.STAGE_INTAKE)]
    for s in domain.STAGES:
        if s["order"] > domain.STAGE_BY_KEY[ret.stage]["order"]:
            break
        events.append(("stage_change", f"Moved to: {s['staff_label']}", "shared", s["key"]))
    events += [
        ("document", f"{counts['docs']} documents received", "shared", ret.stage),
        ("ai", f"Extraction completed across {counts['docs']} documents", "internal", ret.stage),
        ("task", f"{counts['tasks']} items created", "internal", ret.stage),
    ]
    base_time = now - timedelta(days=len(events) * 4)
    for i, (kind, title, vis, stage_key) in enumerate(events):
        db.add(ReturnEvent(
            return_id=ret.id, kind=kind, title=title, stage=stage_key, visibility=vis,
            actor_label="Meridian CPA" if kind == "stage_change" else
                        ("TaxLens-Sim v0.4" if kind == "ai" else "Preparer"),
            created_at=base_time + timedelta(days=i * 4, hours=rng.randint(0, 20)),
        ))
        counts["events"] += 1

    return counts


def _weighted_doc_type(rng: random.Random) -> tuple[str, float, str]:
    while True:
        doc_type, weight, issuer_kind = rng.choice(DOC_TYPE_POOL)
        if rng.random() < weight:
            return doc_type, weight, issuer_kind


# ---------------------------------------------------------------------------
def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the TaxFlow demo database")
    parser.add_argument("--reset", action="store_true", help="drop and recreate all tables first")
    parser.add_argument("--scale", default="full", choices=["full", "small"])
    args = parser.parse_args()

    if args.reset:
        print("[seed] dropping all tables")
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        if args.reset:
            seed_all(db, scale=args.scale)
        elif not seed_if_empty(db, scale=args.scale):
            print("[seed] database already contains data — use --reset to rebuild")


if __name__ == "__main__":
    main()
