"""
Recovery test: booking creation survives a PostgreSQL outage during the write.

Workflow tested: Workflow A — POST /rooms/api/booking/create.

Protocol:
1. Create a booking (baseline — succeeds).
2. Stop the PostgreSQL container while the second booking write is in-flight.
   The request must fail (5xx / connection error), not silently succeed.
3. Restart PostgreSQL.
4. Retry the same booking: it must succeed without creating a duplicate.
5. Verify via GET /rooms/api/bookings/<id> that exactly one booking exists for the slot.

Usage (from repo root, app stack must be running):
    python tests/team/perf/recovery_test.py

Requirements: docker CLI on PATH, .env.test written by env-reset.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
ENV_FILE = Path(__file__).parent.parent / '.env.test'
COMPOSE_DIR = Path(__file__).parent.parent.parent.parent / 'infra' / 'indico-containers' / 'indico-prod'


def load_env() -> dict[str, str]:
    if not ENV_FILE.exists():
        sys.exit(f'ERROR: {ENV_FILE} not found — run "bash tests/team/run.sh env-reset" first')
    pairs = {}
    for line in ENV_FILE.read_text().splitlines():
        if '=' in line:
            k, v = line.split('=', 1)
            pairs[k.strip()] = v.strip()
    return pairs


def headers(token: str) -> dict:
    return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}


def future_datetime(days: int, hour: int = 9) -> str:
    from datetime import date, timedelta
    d = date.today() + timedelta(days=days)
    return f'{d.isoformat()}T{hour:02d}:00:00'


def docker(args: list[str], check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(
        ['docker', 'compose'] + args,
        cwd=COMPOSE_DIR,
        capture_output=True,
        text=True,
        check=check,
    )


def slot_pre_bookings(base: str, token: str, room_id: int, start_dt: str, end_dt: str) -> list:
    r = requests.get(f'{base}/rooms/api/rooms/{room_id}/timeline?start_dt={start_dt}&end_dt={end_dt}&repeat_frequency=NEVER&repeat_interval=0',
                     headers=headers(token), timeout=30)
    r.raise_for_status()
    return [occ for day in r.json()['availability']['pre_bookings'].values() for occ in day]


def print_step(n: int, msg: str) -> None:
    print(f'\nStep {n}: {msg}')


# ---------------------------------------------------------------------------
# Test
# ---------------------------------------------------------------------------
def run() -> None:
    cfg = load_env()
    base = cfg['INDICO_BASE_URL']
    token = cfg['USER1_TOKEN']
    room_id = int(cfg['ROOM_ID'])

    slot_day = 200   # far future; unlikely to conflict with other tests
    start_dt = future_datetime(slot_day, hour=9)
    end_dt = future_datetime(slot_day, hour=10)

    payload = {
        'room_id': room_id,
        'start_dt': start_dt,
        'end_dt': end_dt,
        'repeat_frequency': 'NEVER',
        'repeat_interval': 0,
        'is_prebooking': True,
        'reason': 'recovery test',
    }

    # ------------------------------------------------------------------
    print_step(1, 'Baseline: create a booking for a different slot to confirm the stack is healthy')
    r = requests.post(f'{base}/rooms/api/booking/create',
                      headers=headers(token), json={**payload, 'start_dt': future_datetime(slot_day - 1, 9),
                                                    'end_dt': future_datetime(slot_day - 1, 10)})
    assert r.status_code == 200, f'Baseline create failed: {r.status_code} {r.text}'
    baseline_id = r.json()['booking']['id']
    print(f'  Baseline booking id={baseline_id}  status=200  ✓')

    # ------------------------------------------------------------------
    print_step(2, 'Stop PostgreSQL container')
    docker(['stop', 'indico-postgres'])
    print('  postgres stopped  ✓')
    time.sleep(2)

    # ------------------------------------------------------------------
    print_step(3, 'Attempt booking with DB unavailable (expect 5xx or connection error)')
    outage_failed = False
    try:
        r2 = requests.post(f'{base}/rooms/api/booking/create',
                           headers=headers(token), json=payload, timeout=10)
        if r2.status_code >= 500:
            print(f'  Request failed as expected: {r2.status_code}  ✓')
            outage_failed = True
        else:
            print(f'  WARNING: request succeeded unexpectedly ({r2.status_code}) — '
                  'possible caching or connection pooling artefact')
    except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as exc:
        print(f'  Connection error as expected: {exc.__class__.__name__}  ✓')
        outage_failed = True

    # ------------------------------------------------------------------
    print_step(4, 'Restart PostgreSQL and wait for the app to reconnect')
    docker(['start', 'indico-postgres'])
    print('  postgres started  ✓')

    # The probe must read from the database: /rooms/api/config answers before the app can reach it again.
    restarted = time.monotonic()
    healthy = 0
    while healthy < 3:
        if time.monotonic() - restarted > 180:
            sys.exit('ERROR: App did not recover within 180 s — aborting recovery test')
        time.sleep(3)
        try:
            slot_pre_bookings(base, token, room_id, start_dt, end_dt)
            healthy += 1
        except requests.exceptions.RequestException as exc:
            healthy = 0
            print(f'  not ready at {time.monotonic() - restarted:.0f}s: {exc.__class__.__name__}')
    print(f'  3 consecutive database reads succeeded after {time.monotonic() - restarted:.0f}s  ✓')

    assert outage_failed, 'The write did not fail during the outage, so recovery was not exercised'
    persisted = slot_pre_bookings(base, token, room_id, start_dt, end_dt)
    print(f'  Persisted pre-bookings for the slot before retry: {len(persisted)}')
    assert not persisted, 'The failed write left data behind'

    # ------------------------------------------------------------------
    print_step(5, 'Retry the booking: must succeed and must not duplicate')
    r3 = requests.post(f'{base}/rooms/api/booking/create',
                       headers=headers(token), json=payload)
    assert r3.status_code == 200, f'Retry failed: {r3.status_code} {r3.text}'
    retry_id = r3.json()['booking']['id']
    print(f'  Retry booking id={retry_id}  status=200  ✓')

    # ------------------------------------------------------------------
    print_step(6, 'Verify no duplicate: GET booking detail + slot timeline')
    get_r = requests.get(f'{base}/rooms/api/bookings/{retry_id}',
                         headers={'Authorization': f'Bearer {cfg["MGR1_TOKEN"]}'})
    assert get_r.status_code == 200
    detail = get_r.json()
    assert detail['is_pending'], f'Expected pending, got: {detail}'
    print(f'  Booking {retry_id} is_pending=True  ✓')

    # Check timeline shows exactly one booking for the slot
    tl_r = requests.get(
        f'{base}/rooms/api/rooms/{room_id}/timeline?start_dt={start_dt}&end_dt={end_dt}&repeat_frequency=NEVER&repeat_interval=0',
        headers={'Authorization': f'Bearer {token}'},
    )
    assert tl_r.status_code == 200
    tl = tl_r.json()
    bookings_in_slot = [occ for day in tl['availability']['pre_bookings'].values() for occ in day]
    assert len(bookings_in_slot) == 1, \
        f'Expected 1 booking in slot, found {len(bookings_in_slot)}: {json.dumps(bookings_in_slot, indent=2)}'
    print(f'  Timeline shows exactly 1 booking in slot  ✓')

    # ------------------------------------------------------------------
    print('\n=== Recovery test PASSED ===')
    print(f'  Outage detected: {outage_failed}')
    print(f'  Retry booking id: {retry_id}')
    print(f'  No duplicates: 1 booking in slot  ✓')


if __name__ == '__main__':
    run()
