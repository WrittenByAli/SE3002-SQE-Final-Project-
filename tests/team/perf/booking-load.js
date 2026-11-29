/**
 * k6 load test: POST /rooms/api/booking/create (Workflow A) + GET /rooms/api/rooms/<id>/timeline.
 * Owner: Muhammad Ali (WrittenByAli).
 *
 * Usage:
 *   # 1 VU, 60 s measured
 *   bash tests/team/run.sh perf booking-load.js
 *
 *   # 5 VUs, 60 s measured (set K6_VUS=5)
 *   K6_VUS=5 bash tests/team/run.sh perf booking-load.js
 *
 * Performance limits: EC3 in docs/team/risk-register.md, set before testing:
 *   p95 latency  < 500 ms   (booking create; the same limit is applied to the timeline read)
 *   error rate   < 1 %      (any failed create or read; the script sends only valid, unique slots)
 *
 * Run environment: single Docker stack on a dev machine; run env-reset before each run.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('unexpected_errors');
const createTrend = new Trend('booking_create_ms', true);
const timelineTrend = new Trend('timeline_get_ms', true);
const measuredRequests = new Counter('measured_requests'); // count / 60 = req/s

// --- Configuration ---------------------------------------------------
const BASE_URL = __ENV.K6_BASE_URL || 'http://host.docker.internal:8081';
// Indico answers 404 unless Host matches its configured base URL.
const HOST = __ENV.K6_HOST_HEADER || 'localhost:8081';
const USER1_TOKEN = __ENV.USER1_TOKEN;
const ROOM_ID = parseInt(__ENV.ROOM_ID || '1', 10);
const VUS = parseInt(__ENV.K6_VUS || '1', 10);

if (!USER1_TOKEN) {
  throw new Error('USER1_TOKEN not set — run env-reset first and pass it via K6_VUS env');
}

export const options = {
  stages: [
    { duration: '10s', target: VUS },   // ramp-up
    { duration: '60s', target: VUS },   // measured plateau
    { duration: '10s', target: 0 },     // ramp-down
  ],
  thresholds: {
    booking_create_ms: ['p(95)<500'],
    timeline_get_ms: ['p(95)<500'],
    'unexpected_errors':                 ['rate<0.01'],
  },
};

export function setup() {
  const r = http.get(`${BASE_URL}/rooms/api/config`, { headers: { Authorization: `Bearer ${USER1_TOKEN}`, Host: HOST } });
  if (r.status !== 200) exec.test.abort(`preflight failed: HTTP ${r.status}`);
}

// Each VU gets its own monotonically increasing slot offset to avoid conflicts.
// Offset = VU index * 1000 + iteration count, starting far in the future.
export default function () {
  const vuOffset = (__VU - 1) * 1000 + __ITER;
  const baseDays = 300 + vuOffset;

  const startDate = futureDate(baseDays);
  const endDate = futureDate(baseDays);

  const headers = {
    Authorization: `Bearer ${USER1_TOKEN}`,
    'Content-Type': 'application/json',
    Host: HOST,
  };

  // --- Workflow A: create booking ---
  const payload = JSON.stringify({
    room_id: ROOM_ID,
    start_dt: `${startDate}T09:00:00`,
    end_dt: `${endDate}T10:00:00`,
    repeat_frequency: 'NEVER',
    repeat_interval: 0,
    is_prebooking: true,
    reason: `k6 load test VU${__VU} iter${__ITER}`,
  });

  // Only requests started inside the 60 s plateau are measured.
  const elapsed = exec.instance.currentTestRunDuration;
  const measured = elapsed >= 10000 && elapsed < 70000;

  const createRes = http.post(`${BASE_URL}/rooms/api/booking/create`, payload, { headers });
  const createOk = check(createRes, {
    'create: status 200 and pending': (r) => {
      try { return r.status === 200 && r.json('booking.is_pending') === true; }
      catch { return false; }
    },
  });

  const tlRes = http.get(
    `${BASE_URL}/rooms/api/rooms/${ROOM_ID}/timeline?start_dt=${startDate}T00:00:00&end_dt=${startDate}T23:59:00&repeat_frequency=NEVER&repeat_interval=0`,
    { headers }
  );
  const tlOk = check(tlRes, { 'timeline: status 200': (r) => r.status === 200 });

  if (measured) {
    createTrend.add(createRes.timings.duration);
    timelineTrend.add(tlRes.timings.duration);
    // Every slot is unique, so any failed create or read is unexpected.
    errorRate.add(!createOk);
    errorRate.add(!tlOk);
    measuredRequests.add(2);
  }

  sleep(1);
}

/** Returns YYYY-MM-DD for today + daysFromNow, without timezone dependency. */
function futureDate(daysFromNow) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}
