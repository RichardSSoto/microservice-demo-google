import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    stages: [
        { duration: '30s', target: 5 },
        { duration: '1m', target: 20 },
        { duration: '30s', target: 0 },
    ],
    thresholds: {
        http_req_failed: ['rate>0.2'], // Alert if >20% requests fail
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
    // Intentionally call a non-existent endpoint to simulate failure
    const res = http.get(`${BASE_URL}/nonexistent-endpoint`);
    check(res, { 'status is 404 or 500': (r) => r.status === 404 || r.status === 500 });
    sleep(randomIntBetween(1, 5));
}
