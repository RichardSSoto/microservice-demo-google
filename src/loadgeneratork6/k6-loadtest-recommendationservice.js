// RecommendationService es gRPC - se usa indirectamente a través del frontend
// Este script genera tráfico en el frontend que internamente usa recommendationservice
import http from 'k6/http';
import { check, sleep } from 'k6';
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

export const options = {
    vus: 15,
    duration: '1m',
};

const FRONTEND_URL = 'http://frontend:80';

export default function () {
    // El frontend llama internamente a recommendationservice cuando mostramos productos
    // Esto genera carga real en recommendationservice vía gRPC
    
    // 1. Homepage (trigger recommendations)
    let res = http.get(`${FRONTEND_URL}/`);
    check(res, { 'homepage with recommendations loaded': (r) => r.status === 200 });
    sleep(randomIntBetween(1, 2));
    
    // 2. Ver productos (más recomendaciones)
    const productIds = ['OLJCESPC7Z', '66VCHSJNUP', '1YMWWN1N4O', 'L9ECAV7KIM'];
    for (let i = 0; i < 2; i++) {
        const productId = productIds[Math.floor(Math.random() * productIds.length)];
        res = http.get(`${FRONTEND_URL}/product/${productId}`);
        check(res, { 'product page loaded': (r) => r.status === 200 });
        sleep(randomIntBetween(1, 2));
    }
}
