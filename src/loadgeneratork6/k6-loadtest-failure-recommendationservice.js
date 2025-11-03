import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    vus: 10,
    duration: '30s',
};

const BASE_URL = __ENV.BASE_URL || 'http://recommendationservice:8080';

export default function () {
    // Simulate failure by calling a non-existent endpoint
    const res = http.get(`${BASE_URL}/fail`);
    check(res, { 'status is 404 or 500': (r) => r.status === 404 || r.status === 500 });
    sleep(randomIntBetween(1, 3));
}
