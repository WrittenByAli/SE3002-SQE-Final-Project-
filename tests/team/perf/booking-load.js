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
 * Performance limits (justified below):
 *   p95 latency  ≤ 2000 ms  (Indico is an intranet app; 2 s covers cold-cache DB round trips)
 *   error rate   ≤ 1 %      (unexpected failures: ignore intentional 418/422 from BVA inputs)
 *
 * Run environment: single Docker stack on dev machine; not production-grade hardware.
 * Baseline established from Check #1 in docs/team/02-local-setup-verification.md.
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('unexpected_errors');
const createTrend = new Trend('booking_create_ms', true);
const timelineTrend = new Trend('timeline_get_ms', true);

// --- Configuration ---------------------------------------------------
const BASE_URL = __ENV.INDICO_BASE_URL || 'http://localhost:8081';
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
    'booking_create_ms{percentile:95}': ['p(95)<2000'],
    'timeline_get_ms{percentile:95}':   ['p(95)<2000'],
    'unexpected_errors':                 ['rate<0.01'],
  },
};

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

  const createRes = http.post(`${BASE_URL}/rooms/api/booking/create`, payload, { headers });
  createTrend.add(createRes.timings.duration);

  const createOk = check(createRes, {
    'create: status 200': (r) => r.status === 200,
    'create: is_pending true': (r) => {
      try { return JSON.parse(r.body).booking.is_pending === true; }
      catch { return false; }
    },
  });
  if (!createOk) {
    // 418 from business-rule conflicts (slot reuse) are expected; count unexpected codes
    if (createRes.status !== 418 && createRes.status !== 422) {
      errorRate.add(1);
    } else {
      errorRate.add(0);
    }
  } else {
    errorRate.add(0);
  }

  // --- Read timeline after booking ---
  const tlRes = http.get(
    `${BASE_URL}/rooms/api/rooms/${ROOM_ID}/timeline?start_dt=${startDate}&end_dt=${startDate}`,
    { headers }
  );
  timelineTrend.add(tlRes.timings.duration);

  check(tlRes, { 'timeline: status 200': (r) => r.status === 200 });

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
