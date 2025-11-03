import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    vus: 10,
    duration: '1m',
};

const BASE_URL = __ENV.BASE_URL || 'http://frontend:80';

export default function () {
    // Generar tráfico real simulando usuario navegando
    let res;
    
    // 1. Homepage
    res = http.get(`${BASE_URL}/`);
    check(res, { 'homepage status is 200': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 3));
    
    // 2. Ver un producto aleatorio
    const productIds = ['OLJCESPC7Z', '66VCHSJNUP', '1YMWWN1N4O', 'L9ECAV7KIM', '2ZYFJ3GM2N'];
    const randomProduct = productIds[Math.floor(Math.random() * productIds.length)];
    res = http.get(`${BASE_URL}/product/${randomProduct}`);
    check(res, { 'product page status is 200': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 3));
    
    // 3. Ver carrito
    res = http.get(`${BASE_URL}/cart`);
    check(res, { 'cart page status is 200': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 2));
}
