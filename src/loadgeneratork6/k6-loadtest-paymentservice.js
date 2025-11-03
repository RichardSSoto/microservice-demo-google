// PaymentService es gRPC - se usa a través del flujo de checkout
import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    vus: 8,
    duration: '1m',
};

const FRONTEND_URL = 'http://frontend:80';

export default function () {
    // Simular flujo completo de compra para activar paymentservice
    
    // 1. Homepage
    let res = http.get(`${FRONTEND_URL}/`);
    check(res, { 'homepage loaded': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 2));
    
    // 2. Ver producto
    const productIds = ['OLJCESPC7Z', '66VCHSJNUP', '1YMWWN1N4O'];
    const productId = productIds[Math.floor(Math.random() * productIds.length)];
    res = http.get(`${FRONTEND_URL}/product/${productId}`);
    check(res, { 'product page loaded': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 2));
    
    // 3. Agregar al carrito (POST request)
    const addToCartData = {
        'product_id': productId,
        'quantity': '1'
    };
    res = http.post(`${FRONTEND_URL}/cart`, addToCartData);
    check(res, { 'add to cart success': (r) => r.status >= 200 && r.status < 400 });
    sleep(randomIntBetween(1, 2));
    
    // 4. Ver carrito
    res = http.get(`${FRONTEND_URL}/cart`);
    check(res, { 'cart page loaded': (r) => r.status === 200 });
    sleep(randomIntBetween(2, 4));
}
