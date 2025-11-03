import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomItem, randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const products = [
    '0PUK6V6EV0', '1YMWWN1N4O', '2ZYFJ3GM2N', '66VCHSJNUP', '6E92ZMYYFZ',
    '9SIQT8TOJO', 'L9ECAV7KIM', 'LS4PSXUNUM', 'OLJCESPC7Z'
];
const currencies = ['EUR', 'USD', 'JPY', 'CAD', 'GBP', 'TRY'];

export const options = {
    stages: [
        { duration: '1m', target: 10 }, // ramp-up
        { duration: '3m', target: 50 }, // peak
        { duration: '1m', target: 0 },  // ramp-down
    ],
    thresholds: {
        http_req_duration: ['p(95)<500'],
        http_req_failed: ['rate<0.01'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

function setCurrency() {
    const res = http.post(`${BASE_URL}/setCurrency`, { currency_code: randomItem(currencies) });
    check(res, { 'setCurrency status is 200': (r) => r.status === 200 });
}

function browseProduct() {
    const res = http.get(`${BASE_URL}/product/${randomItem(products)}`);
    check(res, { 'browseProduct status is 200': (r) => r.status === 200 });
}

function viewCart() {
    const res = http.get(`${BASE_URL}/cart`);
    check(res, { 'viewCart status is 200': (r) => r.status === 200 });
}

function addToCart() {
    const product = randomItem(products);
    http.get(`${BASE_URL}/product/${product}`);
    const res = http.post(`${BASE_URL}/cart`, {
        product_id: product,
        quantity: randomIntBetween(1, 10),
    });
    check(res, { 'addToCart status is 200': (r) => r.status === 200 });
}

function emptyCart() {
    const res = http.post(`${BASE_URL}/cart/empty`);
    check(res, { 'emptyCart status is 200': (r) => r.status === 200 });
}

function checkout() {
    addToCart();
    const res = http.post(`${BASE_URL}/cart/checkout`, {
        email: `user${Math.floor(Math.random()*10000)}@test.com`,
        street_address: '123 Main St',
        zip_code: '12345',
        city: 'Testville',
        state: 'TS',
        country: 'Testland',
        credit_card_number: '4111111111111111',
        credit_card_expiration_month: randomIntBetween(1, 12),
        credit_card_expiration_year: 2030,
        credit_card_cvv: `${randomIntBetween(100, 999)}`,
    });
    check(res, { 'checkout status is 200': (r) => r.status === 200 });
}

function logout() {
    const res = http.get(`${BASE_URL}/logout`);
    check(res, { 'logout status is 200': (r) => r.status === 200 });
}

export default function () {
    http.get(`${BASE_URL}/`);
    setCurrency();
    browseProduct();
    addToCart();
    viewCart();
    checkout();
    emptyCart();
    logout();
    sleep(randomIntBetween(1, 10));
}
