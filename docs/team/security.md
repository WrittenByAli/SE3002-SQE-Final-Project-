# Security analysis: Room Booking (Area 3, Muhammad Ali)

> Evidence is in `docs/team/evidence/area3/`; each section names its files.
> Scope: the local test instance only, synthetic accounts, passive inspection, source review and normal application actions.

---

## 1. Route inventory (Workflow A + B)

| Method | Route | Handler | Auth required | Notes |
|---|---|---|---|---|
| POST | `/rooms/api/booking/create` | `RHCreateBooking` | Yes | Creates a Reservation; BR1, BR4 |
| POST | `/rooms/api/bookings/<id>/approve` | `RHBookingStateActions` | Yes | `can_accept`; BR2, BR3 |
| POST | `/rooms/api/bookings/<id>/reject` | `RHBookingStateActions` | Yes | `can_reject`; BR3 |
| POST | `/rooms/api/bookings/<id>/cancel` | `RHBookingStateActions` | Yes | `can_cancel`; BR3 |
| GET | `/rooms/api/bookings/<id>` | `RHBookingDetails` | Yes | Booking read-back |
| GET | `/rooms/api/rooms/<id>/timeline` | `RHTimeline` | Yes | Room availability |
| GET | `/rooms/api/config` | `RHConfig` | Yes | Room-booking settings |
| GET | `/rooms/` | `RHRoomBooking` (SPA) | Yes (cookie) | React front end |

Authentication is a session cookie (browser) or a personal API token (`Authorization: Bearer`, used by the tests).

---

## 2. Access matrix: role × action

| Role | Action | Expected | Observed | Row in `access-matrix.spec.ts` |
|---|---|---|---|---|
| `user1` (booker) | Pre-book R1 | 200, pending | 200, pending | 1 |
| `user1` | Direct-book R1 | 403 | 403 | 2 |
| `user1` | Approve a pending booking | 403 | 403 | 3 |
| `mgr1` (R1 moderator) | Approve a pending booking | 200, accepted | 200, accepted | 4 |
| `user1` | Reject a pending booking | 403 | 403 | 5 |
| Anonymous | POST create without CSRF token | 400 (CSRF check) | 400 | 6 |
| Anonymous | Read a booking | 302 to `/login/` | 302 to `/login/` | 7 |

Evidence: `docs/team/evidence/area3/2026-11-29-e2e-without-fix/e2e-run.txt`.
Row 6 shows only the CSRF check; row 7 is the authentication check.

---

## 3. Security controls reviewed (observed behaviour + source)

### Control 1: session cookie attributes

| Attribute | Observed | Source | Assessment |
|---|---|---|---|
| `HttpOnly` | Present | `indico/web/flask/session.py`, `save_session` | Page scripts cannot read the cookie |
| `SameSite=Lax` | Present | `indico/web/flask/app.py:80` | Limits cross-site sending of the cookie |
| `Secure` | Absent | `session.py:172`: `get_cookie_secure` returns `request.is_secure` | Expected on the local HTTP stack. A real deployment must use HTTPS; this setup cannot verify that |

Evidence: `docs/team/evidence/area3/2026-11-29-zap-passive-run2/login-response-headers.txt` (cookie value redacted when captured).

### Control 2: CSRF protection

| Point | Detail |
|---|---|
| Rule | `indico/web/rh.py:220` `_check_csrf`: for non-GET requests, the `X-CSRF-Token` header or `csrf_token` form field must equal `session.csrf_token`, otherwise 400 |
| Exception | Requests authenticated as `oauth` or `signed_url` skip the check (`rh.py:221`) because they need a secret that another site does not have. Personal API tokens are used this way by the tests |
| Observed | Anonymous booking POST without a token: 400 (access matrix row 6) |
| Observed | `POST /change-timezone` without a token: 400 (`2026-11-29-zap-passive-run2/change-timezone-without-token.txt`) |
| Not tested | A logged-in browser session sending a missing or wrong token |

### Control 3: role checks

| Check | Source | Verified by |
|---|---|---|
| `can_accept`: user present, booking pending, `room.can_moderate` | `indico/modules/rb/models/reservations.py:439` | Access matrix rows 3, 4 |
| `can_reject`: booking not rejected or cancelled, `room.can_moderate` | `reservations.py:444` | Row 5 |
| `can_cancel`: not rejected, cancelled or archived; a non-pending booking needs an occurrence in the cancel grace period; booker, booked-for user or RB admin | `reservations.py:451` | Owner cancelling a pending booking (UC-A2). A moderator cancelling someone else's booking is not tested |
| The action handler raises `Forbidden` when the matching `can_*` is false | `rb/controllers/backend/bookings.py`, `RHBookingStateActions._check_access` | Rows 3, 5 |
| Direct booking needs `can_book`; pre-booking needs `can_prebook` | `bookings.py`, `RHCreateBooking._check_access` | Rows 1, 2 |

---

## 4. ZAP passive scan

ZAP 2.16.1 with passive rules only (no spider, no active scan). 768 messages to the app were recorded while the usability,
UC-A1, UC-A2 and access-matrix tests ran through the proxy: 20 passed and 1 failed (the open accessibility defect A11Y-2).

Reproduce: `bash tests/team/run.sh env-reset`, then `bash tests/team/security/zap-passive.sh <output-dir>`.
Evidence: `docs/team/evidence/area3/2026-11-29-zap-passive-run2/` (`zap-report.html`, `zap-report.json`,
`zap-message-count.json`, `playwright-through-zap.txt`). The earlier folder `2026-11-29-zap-passive/` is superseded:
a date bug in the tests made one test fail there.

| ID | ZAP alert (risk / confidence) | Root cause | Likely impact here (assessment) | Our severity | Risk | Correction |
|---|---|---|---|---|---|---|
| SEC-01 | Vulnerable JS library: Axios 1.8.2 (High / Medium) | Old Axios inside the prebuilt `common` bundle of Indico 3.3.14 | ZAP matched the version only. The report cites CVE-2025-58754 among others. Whether each advisory affects browser use is not verified | Medium until verified | R-08 | Upgrade Axios in Indico's JavaScript dependencies and rebuild |
| SEC-02 | Content Security Policy header not set (Medium / High) | `CSP_ENABLED` defaults to `False` (`indico/core/config.py:50`) and our `indico.conf` does not set it | No second line of defence if script injection existed. No injection was found or tested | Medium | R-09 | Set `CSP_ENABLED = 'report-only'`, review the reports, then enforce |
| SEC-03 | Missing anti-clickjacking header (Medium / Medium) | Our `nginx.conf` adds no `X-Frame-Options`, and no `frame-ancestors` policy is sent | Another site might frame a page to trick a moderator into clicking. `SameSite=Lax` limits the logged-in cross-site case. Not tested | Medium | R-09 | `X-Frame-Options: SAMEORIGIN`, or CSP `frame-ancestors 'self'` |
| SEC-04 | `X-Content-Type-Options` header missing (Low / Medium) | Not set by our nginx configuration | Browser MIME sniffing is not disabled | Low | R-09 | `add_header X-Content-Type-Options nosniff always;` |
| SEC-05 | `Server` header shows the version (Low / High) | nginx default `server_tokens on` | Helps fingerprinting | Low | R-09 | `server_tokens off;` |
| SEC-06 | Absence of anti-CSRF tokens in `tz-mode-form` (Medium / Low) | The HTML form has no hidden token field | The server rejects a post without a token (400), so this alert alone does not show a CSRF hole | Not confirmed | R-09 | None required on this evidence |
| SEC-07 | Timestamp disclosure; suspicious comments (Low, Informational) | A number and keywords matched inside minified bundles | The reported matches are code or data, not secrets (only the listed instances were looked at) | Informational | none | None |
| SEC-08 | Session management response identified; ZAP out of date (Informational, Low) | Scanner notes | Not an application weakness | Informational | none | Update the pinned ZAP image before the next scan |

---

## 5. Dependency audit (pip-audit)

`pip-audit -r requirements.txt --no-deps --disable-pip -f json` on the pinned Indico 3.3.14 requirements:
**132 packages audited; 81 entries in 8 packages**, which are 79 distinct advisories (the `brotli` and `certifi` entries are
each listed twice). The running container has the same versions of those 8 packages.

Evidence: `docs/team/evidence/area3/2026-11-28-pip-audit/` (`pip-audit.json`, `command.txt`, `container-versions.txt`).

pip-audit gives no severity. The severities below are our assessment from where Indico uses each package.
**No advisory was reproduced or tested for exploitability.** JavaScript dependencies are not covered (see SEC-01).

| ID | Component (advisories) | How it reaches Indico (evidence) | Likely impact (assessment) | Our severity | Fix version |
|---|---|---|---|---|---|
| DEP-01 | pillow 12.3.0 (42) | Any logged-in user can upload a profile picture; `Image.open` parses it **before** the format allow-list (`indico/modules/users/controllers.py:474-478`). Room photos follow the same pattern for RB admins and managers (`rb/controllers/backend/admin.py:424-429`) | The advisories include memory-safety errors and denial of service in image handling. Some concern formats or operations Indico may never use. Ghostscript use is disabled (`indico/__init__.py:24`) | High | 13.0.0 |
| DEP-02 | pypdf 6.19.0 (18) | `PdfWriter` in event registration lists and receipts; no import in `modules/rb` | Mostly loops or memory use on crafted PDFs. Whether untrusted PDFs reach these paths was not checked | Medium | 6.21.4 |
| DEP-03 | authlib 1.7.2 (9) | Indico's OAuth provider and token handling (`indico/core/oauth/`, `indico/modules/oauth/`) | Several advisories name OpenID, JWT-bearer or client-registration features; no import of the JWT-bearer or registration classes was found. Each advisory still needs review | Medium | 1.9.1 |
| DEP-04 | certifi 2026.7.22 (1) | Trust store for outgoing HTTPS (`requests`, `sentry-sdk`) | A root certificate named in the advisory is still trusted | Low | 2026.10.18 |
| DEP-05 | brotli 1.2.0 (1) | Transitive, through `fonttools` | Out-of-bounds write while decoding Brotli data. Whether untrusted data is decoded was not checked | Low (unverified) | 1.2.1 |
| DEP-06 | dnspython 2.8.0 (2) | Transitive, through `email-validator` | Resource exhaustion on crafted DNS data or zone files | Low | 2.9.2 |
| DEP-07 | joserfc 1.7.4 (2) | Transitive, through `authlib`; no direct import | Resource exhaustion on crafted tokens | Low | 1.7.6 |
| DEP-08 | pyasn1 0.6.4 (4) | Transitive; no direct import | Resource exhaustion on crafted ASN.1 data | Low | 0.6.5 |

All link to **R-08**. Correction: change the pins in `requirements.in`, regenerate `requirements.txt`, rebuild, then rerun the
tests and pip-audit. Pillow is a major-version upgrade, so do it first and on its own. **No upgrade has been applied.**

**EC2** asks for 0 critical pip-audit CVEs. pip-audit reports no severity, so this part of EC2 is **not demonstrated** until the
severity of each advisory is looked up.

---

## 6. Defects and weaknesses to log

| Finding | Evidence | Status |
|---|---|---|
| All 7 access decisions matched the expected result | Section 2 | No access defect found |
| The room timeline returns 500 on a healthy database when `repeat_frequency` and `repeat_interval` are omitted | `2026-11-28-timeline-500/` | Reproduce, then log a GitHub Issue (R-04) |
| A multi-day booking inside the limit with `repeat_frequency: NEVER` returns 500 instead of a validation error (web log: `end_dt != start_dt for non-repeating booking`) | `2026-11-28-e2e/e2e-run.txt` shows the 500; the log line is not saved | Reproduce, save the log line, then log an Issue (R-04) |
| SEC-02 to SEC-05, DEP-01 | Sections 4, 5 | Log as GitHub Issues |
