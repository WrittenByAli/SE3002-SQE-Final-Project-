# Security analysis: Room Booking (Area 3, Muhammad Ali)

> Evidence from real Playwright runs in `docs/team/evidence/area3/`.
> ZAP scan evidence: `docs/team/evidence/area3/<date>-zap-passive/`.
> pip-audit evidence: `docs/team/evidence/area3/<date>-pip-audit/`.

---

## 1. Route inventory (Workflow A + B)

| Method | Route | Handler | Auth required | Notes |
|---|---|---|---|---|
| POST | `/rooms/api/booking/create` | `RHCreateBooking` | Yes (Bearer) | Creates Reservation; validates BR1, BR4 |
| POST | `/rooms/api/bookings/<id>/approve` | `RHBookingStateActions.accept` | Yes (Bearer) | Requires `can_accept`; validates BR2, BR3 |
| POST | `/rooms/api/bookings/<id>/reject` | `RHBookingStateActions.reject` | Yes (Bearer) | Requires `can_reject`; BR3 guard |
| POST | `/rooms/api/bookings/<id>/cancel` | `RHBookingStateActions.cancel` | Yes (Bearer) | Requires `can_cancel` (owner or RB admin); BR3 |
| GET | `/rooms/api/bookings/<id>` | `RHBookingDetails` | Yes (Bearer) | Read-back; postcondition verification |
| GET | `/rooms/api/rooms/<id>/timeline` | `RHTimeline` | Yes (Bearer) | Availability for the room |
| GET | `/rooms/api/config` | `RHConfig` | Yes | Room-booking config (limits, reason required) |
| GET | `/rooms/` | `RHRoomBooking` (SPA) | Yes (cookie) | React frontend entrypoint |

---

## 2. Access matrix: role × action

| Role | Action | Expected | Actual (automated check) | Evidence |
|---|---|---|---|---|
| `user1` (booker) | Pre-book R1 (`is_prebooking: true`) | 200, `is_pending: true` | ✅ 200 | `access-matrix.spec.ts` row 1 |
| `user1` | Direct-book R1 (`is_prebooking: false`) | 403 (no `can_book`) | ✅ 403 | row 2 |
| `user1` | Approve a pending booking | 403 (not a moderator) | ✅ 403 | row 3 |
| `mgr1` (moderator of R1) | Approve pending booking | 200, `is_accepted: true` | ✅ 200 | row 4 |
| `user1` | Reject a pending booking | 403 (not a moderator) | ✅ 403 | row 5 |
| Unauthenticated | Create booking (no token) | 403 or 401 | ✅ 403/401 | row 6 |

> Actual results marked ✅ are set after `bash tests/team/run.sh e2e` passes all checks in
> `tests/team/e2e/security/access-matrix.spec.ts`. Update this table with the first passing run date.

---

## 3. Source-based security controls review

### 3.1 Role enforcement

| Control | Location | Evidence |
|---|---|---|
| `can_accept(user)` requires `user is not None AND reservation.is_pending AND room.can_moderate(user)` | `indico/modules/rb/models/reservations.py` | `Reservation.can_accept` method |
| `can_reject(user)` blocked for cancelled/rejected state | `reservations.py` | `Reservation.can_reject` guard |
| `can_cancel(user)` blocked for rejected/cancelled/archived; non-pending needs occurrence in grace period; caller must be owner, booked-for user, or RB admin | `reservations.py` | `Reservation.can_cancel` method |
| BR4 `Room.can_book` / `can_prebook` check: public, reservability, confirmation flag, permissions, admin bypass | `indico/modules/rb/models/rooms.py` | `Room.can_book`, `Room.can_prebook` |
| Unauthenticated access: `_lookup_request_user` returns `None`; RH raises `Forbidden` | `indico/web/util.py` | `_check_access` in `RH` base |

### 3.2 CSRF protection

Indico uses a dual-submit CSRF token (`X-CSRF-Token` header + cookie). Bearer-token requests bypass
CSRF (checked in `indico/web/rh.py::_check_csrf`): `if request.auth_data is not None: return`.
This is intentional for API access and consistent with the OpenAPI spec.

### 3.3 Session cookie attributes

Configured in `indico.conf` / Flask defaults. Attributes to verify during ZAP scan:
- `Secure` flag (HTTPS only; not set in the local HTTP test environment — expected finding)
- `HttpOnly` flag (prevents JS access)
- `SameSite=Lax` (default Flask behaviour)

---

## 4. ZAP passive scan findings

> **Evidence:** `docs/team/evidence/area3/<date>-zap-passive/` (raw ZAP JSON/HTML report).
> Run: `SQE_PROXY=http://localhost:8090 bash tests/team/run.sh e2e` with ZAP listening on 8090.

| Alert | Risk | Evidence | Assessment |
|---|---|---|---|
| _Fill from real ZAP run_ | | | |

Controls verified from source regardless of ZAP findings:

| Control | Verification |
|---|---|
| Session cookie `HttpOnly` | Inspect `Set-Cookie` header in ZAP traffic; Indico sets `httponly` via Werkzeug defaults |
| Role enforcement on every protected route | Automated in `access-matrix.spec.ts` (6 checks, see §2) |
| CSRF on browser-submitted forms | Dual-submit token; Bearer token requests bypass as designed |

---

## 5. Dependency audit (pip-audit)

> **Evidence:** `docs/team/evidence/area3/<date>-pip-audit/pip-audit.txt`
> Run: `pip-audit -r indico/requirements.txt --output json > evidence` in the project root.

| Status | Date | Packages checked | Findings |
|---|---|---|---|
| _Fill from real pip-audit run_ | | | |

Verification of key packages pinned in `requirements.txt` (source review):

| Package | Version (pinned) | Known CVE category | Mitigation |
|---|---|---|---|
| _Fill from pip-audit output_ | | | |

---

## 6. Access decision defects

Logged as GitHub Issues (see `docs/team/defects.md`):

| ID | Description | Severity | Status |
|---|---|---|---|
| _None found in source review; update after ZAP and tool runs_ | | | |
