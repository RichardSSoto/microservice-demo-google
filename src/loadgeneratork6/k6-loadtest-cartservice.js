import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    vus: 10,
    duration: '1m',
};

const BASE_URL = __ENV.BASE_URL || 'http://cartservice:7070';

export default function () {
    const res = http.get(`${BASE_URL}/cart`);
    check(res, { 'viewCart status is 200': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 5));
}
