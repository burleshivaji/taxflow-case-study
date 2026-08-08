# Who's who, and what each person can do

This file explains every demo account in the prototype: who they are, why they
exist, and exactly what they're allowed to do. Written to be readable in ten
minutes.

`frontend/src/api/local/session.js` and `serialize.js` implement this file. If
they disagree with it, one of them is a bug.

---

## Two rules that explain most of the decisions

**1. Clients raise it, the firm decides.**
A client can say "that number is wrong" and attach proof. They do it in Messages,
because that is where client and firm talk. They can never change an official
return value themselves. Every change to a return is made by firm staff, under a
name, with a reason.

An earlier version put confirm, dispute and suggest-a-figure buttons on the
client's own copy of the line-by-line figures. That screen is firm-only now, so
those three came out. What clients raised while it existed is still in the
history of the figures it touched.

**2. Nothing is deleted.**
Documents get superseded, values get corrected. The previous version stays
visible. That's what makes the history worth keeping.

---

## The cast at a glance

| Person         | Role(s)                                  | Exists to show                                       |
|----------------|------------------------------------------|------------------------------------------------------|
| Elena Ruiz     | Individual taxpayer                      | A brand-new client's first ten seconds               |
| Sam Okonkwo    | Business owner **+** individual taxpayer | One person, two entities, two contexts               |
| Jess Nakamura  | Seasonal staff                           | A deliberately narrow permission set                 |
| Tom Alvarez    | Tax preparer                             | Owns the firm's book of returns                      |
| Marcus Lee     | Reviewer                                 | Separation of duties — the only person who signs off |
| Dana Whitfield | Firm administrator                       | Authority over people, *not* over tax numbers        |

Sign-in takes an email and ignores the password, so any of them gets you in.

---

# The clients

## Elena Ruiz — `elena@example.com`

**Who she is.** A first-time client. Has never logged in. Nothing uploaded yet.

**Why she exists.** She is the ten-second test. A new client should know their next
action immediately, with no training and no tax vocabulary.

**Role.** Individual taxpayer (one role only).

**What she's connected to.** One personal 1040 for 2025, at the *intake* stage,
prepared by Tom Alvarez. A short questionnaire and an onboarding checklist.

**Tasks she gets.** Only her own: upload documents, answer questions, respond to
clarification requests.

**What she sees.** Her return's progress in plain words, her own documents, her own
open items, and messages the firm sent to her.

**What she can do.**
- Upload and replace her own documents
- Answer questionnaire items
- Message her tax team, and say there what looks wrong to her
- Approve (e-sign) her finished return
- Download her own documents and her finished return

**What she can't do.**
- See any other client
- See internal firm notes
- See the return line by line, or edit an official value
- See confidence scores, model names or AI reasoning
- Delete anything

**How her experience differs.** Simplest interface in the product. Four navigation
items. One headline action on the home page. No jargon, no dashboards, no counters.

---

## Sam Okonkwo — `sam@brightharbor.com`

**Who he is.** Owner of Bright Harbor Coffee LLC. Also files a personal return.

**Why he exists.** To show one person working in two contexts, and to prove that
switching context actually changes what the server returns.

**Roles.** Business owner **and** individual taxpayer.

**What he's connected to.**
- *Business context* — Bright Harbor Coffee LLC, 1120S, complex, in preparation
- *Personal context* — his own 1040, open items with client

**Tasks he gets.** Only for whichever entity he is currently acting as.

**What he sees.** In business context, the company return and its documents. In
personal context, only his own. Never both mixed together.

**What he can do.** Everything Elena can, plus switch between his two entities.

**What he can't do.** Same limits as Elena. He also cannot see anything about the
firm's other clients, including other businesses.

**How his experience differs.** His home page has a context switcher naming the
entity he is acting for. Everything else follows that choice.

---

# The firm

## Jess Nakamura — `jess@meridiancpa.com`

**Who she is.** A seasonal associate, hired February to April. Data entry and
chasing missing documents.

**Why she exists.** She is the permission demo. Temporary staff genuinely should
not have the same reach as a CPA, and the product should make that obvious without
feeling punitive.

**Role.** Seasonal staff.

**What she's connected to.** A small book of returns assigned to her — not the
firm's whole caseload.

**Tasks she gets.** Data-entry and document-chasing tasks on her assigned returns.

**What she sees.** Her assigned returns only. She *can* see AI values, evidence and
confidence — she needs those to do her job.

**What she can do.**
- Open and preview documents on her assigned returns
- Upload documents
- Enter and correct working values
- See AI confidence and reasoning
- Read and write internal notes

**What she can't do.**
- Mark anything verified
- Accept, reject or flag an AI finding
- Approve or sign off
- Message clients directly
- Download or export documents
- See returns she isn't assigned to
- Any administrative action


**Why she can't download.** A temporary worker leaving in April shouldn't be able
to walk out with a folder of client tax documents. She works inside the app.

**How her experience differs.** Three navigation items. Anything she changes drops
to *Review required* rather than counting as done. Buttons she can't use are hidden,
not greyed out — except where the action would normally be hers, in which case it's
disabled with a plain reason.

---

## Tom Alvarez — `tom@meridiancpa.com`

**Who he is.** A tax preparer with his own book of returns.

**Why he exists.** He is the preparer's-eye view: a book of returns to work
through, a prioritised queue, and everything a preparer needs up to the point
somebody else has to sign it off.

**Role.** Tax preparer.

**What he's connected to.** Most of the firm's returns, including Elena Ruiz's and
both of Sam Okonkwo's.

**Tasks he gets.** Review work, document chasing and open items on his own returns.

**What he sees.** His assigned returns only — not the whole firm's caseload, and
not Jess's small book.

**What he can do.**
- Everything on his assigned returns: edit working values, verify them, accept or
  reject AI output, flag, request clarification
- Message his clients
- Write internal notes
- Mark a return ready for review
- Download and export his returns' documents

**What he can't do.**
- Sign off a return for filing
- Lock or reopen a value
- Answer the client's questionnaire — those are the client's own statements
- See returns assigned to other preparers
- Manage users or reassign staff

**How his experience differs.** A prioritised dashboard of his own book, with a
single recommended return to start on.

---


## Marcus Lee — `marcus@meridiancpa.com`

**Who he is.** Senior reviewer, CPA. The last set of eyes before a return is filed.

**Why he exists.** Separation of duties only means something if somebody holds the
sign-off. That's Marcus, and only Marcus.

**Role.** Reviewer.

**What he's connected to.** Returns that have reached the review stage, plus any
return where he is named reviewer.

**Tasks he gets.** Sign-off work, and items a preparer escalated to him.

**What he sees.** Prepared returns and all supporting evidence — documents, AI
reasoning, confidence, correction history.

**What he can do.**
- Everything a preparer can
- Mark values verified
- Sign off a return for filing
- Lock a value after approval
- Reopen a locked value — **with a recorded reason**
- Send work back to the preparer

**What he can't do.**
- Manage users or roles
- Reassign staff
- Change a locked value without reopening it first, on the record

**How his experience differs.** His dashboard leads with the sign-off queue rather
than a preparation queue.

---

## Dana Whitfield — `dana@meridiancpa.com`

**Who she is.** Managing partner. Runs the firm.

**Why she exists.** To prove a point that's easy to get wrong: **being the boss is
not the same as being allowed to approve tax work.**

**Role.** Firm administrator.

**What she's connected to.** Operationally, the whole firm. Professionally,
nothing — she isn't assigned as preparer or reviewer on any return.

**Tasks she gets.** Staffing and workload, not tax tasks.

**What she sees.** Who owns what, deadlines, capacity, the user list, and the audit
trail of decisions.

**What she can do.** She owns the *account* and the *people*.

- **Open a new client account** — creates the account, a login for the contact,
  and an empty return at intake, with the standard welcome checklist
- Edit client details — name, email, phone, mailing address, business name,
  entity type
- Assign a preparer and a reviewer to a return, and reassign either
- Reassign an individual task to somebody else
- Invite staff, deactivate and reactivate accounts, change someone's roles
- Reset a person's sign-in access (she triggers it; she never sees a password)
- Send document reminders to clients who owe outstanding items
- Manage firm settings — firm name, default reviewer, reminder lead time
- See firm-wide status, deadlines and workload
- Read internal notes, archive a document, export completed returns
- Read the full activity log

Every one of those writes an audit row with her name and active role. Editing a
client's phone number records the old value and the new one.

**What she can't do.** She has no authority over the *numbers*.

- Edit a return value or any AI-extracted amount
- Verify a value, or accept, reject or correct AI output
- Sign off or file a return
- Answer the client's questionnaire on their behalf
- See confidence scores or model reasoning
- **Open or download a client document.** She sees that a W-2 arrived, who sent
  it and whether it's been processed. Opening it returns a locked state with the
  reason — running the firm is not a reason to read someone's wage statement.
- **Mark a task done.** She can move a task to somebody else, but declaring tax
  work finished is a claim about the return, not about staffing.
- Change a taxpayer identifier — SSN and EIN need verified documentation, and
  only the last four digits exist in the system at all

**If she is also a CPA**, she holds the reviewer role too, and gains sign-off in
that context — by holding the professional role, not by being an administrator.
The product supports exactly this, and a test covers it.

**Why.** Administrative authority and professional authority are different things.
If Dana were also a CPA doing review work, she'd hold the reviewer role as well —
and the product supports exactly that, because roles stack.

**How her experience differs.** Her dashboard is about people and workload, not tax
lines. Team capacity, who's overloaded, what's slipping.

---

# Quick reference

The tables below use four words. Two of them are "yes, but only up to a point".

**No** — cannot do it at all. The API refuses the call.
**Yes** — can do it, for everything that role can see.
**own** — only for their own things. A client reads their own documents and
nobody else's.
**assigned** — only on returns assigned to them. Tom gets his book, not Jess's
and not the firm's.

`own` and `assigned` are limits on *which rows*, not on which buttons. Rows a
person isn't entitled to never leave the API, so there is nothing for the
browser to hide.

## Documents

|                    | Client | Seasonal | Preparer | Reviewer | Admin |
|--------------------|:------:|:--------:|:--------:|:--------:|:-----:|
| See it exists      | own    | assigned | assigned | Yes      | Yes   |
| Open and read it   | own    | assigned | assigned | Yes      | No    |
| Download original  | own    | No       | Yes      | Yes      | No    |
| Upload             | Yes    | Yes      | Yes      | Yes      | No    |
| Replace with newer | Yes    | No       | Yes      | Yes      | No    |
| Archive            | No     | No       | No       | No       | Yes   |
| Hard delete        | No     | No       | No       | No       | No    |

If someone isn't allowed to know a document exists, it's left out of the API
response entirely — not hidden in the browser.

## Messages

|                              | Client | Seasonal | Preparer | Reviewer | Admin |
|------------------------------|:------:|:--------:|:--------:|:--------:|:-----:|
| Read client-visible messages | Yes    | Yes      | Yes      | Yes      | Yes   |
| Write to a client            | No     | No       | Yes      | Yes      | No    |
| Write to your tax team       | Yes    | No       | No       | No       | No    |
| Read internal notes          | No     | Yes      | Yes      | Yes      | Yes   |
| Write internal notes         | No     | Yes      | Yes      | Yes      | Yes   |
| Close / reopen a request     | No     | No       | Yes      | Yes      | No    |

Internal notes are stripped from the response before it leaves the server.

## AI values

The line-by-line figures are firm-side only. A client sees their summary, their
documents and the conversation; reviewing a return line by line is the firm's
job. The administrator is excluded for the opposite reason — she runs the
practice and has no business in the tax numbers.

|                                    | Client | Seasonal | Preparer | Reviewer | Admin |
|------------------------------------|:------:|:--------:|:--------:|:--------:|:-----:|
| See the value                      | No     | Yes      | Yes      | Yes      | No    |
| See the source document and region | No     | Yes      | Yes      | Yes      | No    |
| See confidence and reasoning       | No     | Yes      | Yes      | Yes      | No    |
| Edit the working value             | No     | Yes      | Yes      | Yes      | No    |
| Accept / reject / flag AI output   | No     | No       | Yes      | Yes      | No    |
| Mark verified                      | No     | No       | Yes      | Yes      | No    |
| Sign off / lock                    | No     | No       | No       | Yes      | No    |
| Reopen a locked value              | No     | No       | No       | Yes      | No    |

## The client account — not the return

This is the administrator's territory, and nobody else's. None of it touches a
figure on a return, which is exactly why she can hold it without holding any tax
authority.

|                                        | Client | Seasonal | Preparer | Reviewer | Admin |
|----------------------------------------|:------:|:--------:|:--------:|:--------:|:-----:|
| Open a new client account              | No     | No       | No       | No       | Yes   |
| Edit contact details                   | No     | No       | No       | No       | Yes   |
| Edit business name / entity type       | No     | No       | No       | No       | Yes   |
| Assign or reassign preparer / reviewer | No     | No       | No       | No       | Yes   |
| Reassign an individual task            | No     | No       | No       | No       | Yes   |
| Mark a task done                       | own    | Yes      | Yes      | Yes      | No    |
| Invite, deactivate or re-role a user   | No     | No       | No       | No       | Yes   |
| Reset someone's sign-in access         | No     | No       | No       | No       | Yes   |
| Manage firm settings                   | No     | No       | No       | No       | Yes   |
| Send a document reminder               | No     | No       | No       | No       | Yes   |
| See last 4 of an SSN / EIN             | No     | No       | No       | No       | Yes   |
| **Change** an SSN / EIN                | No     | No       | No       | No       | No    |
| Answer the questionnaire               | Yes    | No       | No       | No       | No    |

**Only the client answers the questionnaire.** Nobody at the firm can, including
the preparer. These are the taxpayer's own statements about their circumstances —
marital status, dependents, whether a room at home is used only for work — and
the return is built on them. A preparer filling one in creates a record saying the
client told them something they may never have said. If it came up on a phone
call, it belongs in a message, where it's attributed to whoever wrote it.

Only the last four digits of a taxpayer identifier are stored, so no endpoint can
return a full one. Changing an identifier needs verified documentation and is out
of scope here.

Accounts are deactivated, never deleted — a name attached to a decision in the
audit log has to keep resolving.

## What a value's history looks like

Every important value keeps its whole life, not just its current number:

```
AI extracted   $59,997.85   TaxLens-Sim, 77% confidence
Client proposed $61,240.00  Sam Okonkwo — "my March statement shows more"
Preparer edited $61,240.00  Tom Alvarez — accepted the client's evidence
Reviewer verified            Marcus Lee
Locked                       Marcus Lee, after sign-off
```

Each step records the previous value, the new value, the reason, who did it, which
role they were acting in, and when.

The "client proposed" step is history. Clients had a screen to raise one from and
no longer do, so the steps are there in the data but nothing new can be added to
that line. Everything else in the chain is still produced by the app.

## After a return is approved

- Values become read-only for everyone
- Only a reviewer can reopen one, and only with a written reason
- The reopening appears in the return's history

---

# What I changed, and why

Reviewing the personas one by one turned up four things.

**1. Sam's "business owner" role did nothing.**
It had one capability the individual role didn't — `switch_entity` — and that
capability was never checked anywhere in the code. So "business owner" was a label
with no behaviour behind it. *Fix:* give it a real entity switcher, a home page
listing each entity with its own deadline, and scope everything to the active
entity.

**2. I narrowed the reviewer's visibility, then reversed it.**
First attempt: restrict Marcus to returns at review stage or later. It broke ten
tests, and thinking it through, it was wrong. A reviewer is responsible for
quality across the firm — hiding returns from them stops them helping a preparer
who is stuck. **Separation of duties is about authority, not visibility.** *Final:*
reviewers see the whole caseload; only they can sign off, lock and reopen.

**3. The administrator could see full tax detail on every return.**
Dana could read AI reasoning and confidence on returns she has no professional
involvement in. *Fix:* the administrator sees the same list of returns a reviewer
does, but holds none of the tax capabilities, and confidence scores and model
reasoning are stripped from her API responses. Same visibility, different
authority — which is the honest distinction.

**4. I gave clients the return line by line, then took it back.**
First attempt: put the figures on the client's side with Confirm, Dispute and
Propose a correction, so they had a way to say "that's wrong". It worked, and it
was still wrong. A client opening their return met twenty schedule references and
a permission model — the firm's workings, not their answer. *Final:* the figures
are firm-side. Clients get their summary, their documents and the conversation,
and they say "that's wrong" in Messages, where they were going to say it anyway.
The three capabilities came out with the screen, and so did the code behind them.

**5. Priya Raman was removed.** She was a preparer who also filed her own return
— the "firm employee who is also a client" case. Tom absorbed her book. Her
removal is a deliberate simplification: the multi-role mechanism is still fully
demonstrated by **Sam Okonkwo**, who holds business-owner *and* individual roles
and switches between two entities. What's no longer shown is specifically the
staff-member-as-client variant.
