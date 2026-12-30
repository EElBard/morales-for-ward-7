# Elena Morales for Ward 7 — Sample Political Campaign Website

A **fictional, non-partisan** sample local political campaign website built as a portfolio showcase for [Ethan's Web Studio](https://ethan.bard.quest/studio).

> **Demo Disclaimer:** Elena Morales and **Las Vegas City Council Ward 7** are entirely fictional (real Las Vegas has Wards 1–6). No real candidacy, endorsements, or fundraising occur on this site.

## Pages & Features

- `/` (`index.html`) — Campaign home: hero with editorial 4:5 portrait frame, sample election timeline + official Nevada `.gov` voter links, 4 core priorities, sample endorsements, upcoming community events, and `Person` JSON-LD.
- `/about` (`about.html`) — Fictional candidate biography, Ward 7 community story, civic experience timeline, and "Why I'm Running" callout.
- `/issues` (`issues.html`) — Full platform breakdown with jump pills and accessible `<details>` Campaign Q&A accordion.
- `/endorsements` (`endorsements.html`) — Grouped fictional sample endorsements, upcoming Ward 7 listening sessions, and endorsement CTA.
- `/volunteer` (`volunteer.html` + `/api/volunteer.js`) — Accessible volunteer, yard-sign, and supporter signup form with `:user-invalid` validation, WeakMap fallback, honeypot filtering, non-JS POST fallback, and official `.gov` voter resources.
- **Donate Modal (`#donate-dialog`)** — Native `<dialog>` preview explaining how live campaign sites connect Donate CTAs strictly to compliant external processors (**ActBlue, WinRed, Anedot, Donorbox**).

## Environment Variables (Optional for Live Campaigns)

When deployed for a real candidate via Ethan's Web Studio:

- `RESEND_API_KEY` — Resend API key for forwarding volunteer/yard-sign signups.
- `CAMPAIGN_TO_EMAIL` — Destination campaign inbox.
- `CAMPAIGN_FROM_EMAIL` — Verified Resend sender address (optional default fallback).

When unset, `POST /api/volunteer` validates input normally and returns a safe demo confirmation without storing personal information.

## Local Preview

```bash
python3 -m http.server 4173
```
