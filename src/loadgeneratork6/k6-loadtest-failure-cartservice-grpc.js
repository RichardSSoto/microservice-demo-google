import grpc from 'k6/net/grpc';
import { check, sleep } from 'k6';

const client = new grpc.Client();
client.load(['protos'], 'Cart.proto');

export const options = {
    vus: 10,
    duration: '30s',
};

const CART_HOST = __ENV.CART_HOST || 'cartservice:7070';

export default () => {
    client.connect(CART_HOST, { plaintext: true });

    // Enviar peticiones inválidas para simular errores gRPC
    // 1. AddItem con user_id vacío
    const addRes = client.invoke('hipstershop.CartService/AddItem', {
        user_id: '', // inválido
        item: {
            product_id: '', // inválido
            quantity: -1, // inválido
        },
    });
    check(addRes, { 'AddItem error': (r) => r && r.status !== grpc.StatusOK });

    // 2. GetCart con user_id inválido
    const getRes = client.invoke('hipstershop.CartService/GetCart', {
        user_id: '', // inválido
    });
    check(getRes, { 'GetCart error': (r) => r && r.status !== grpc.StatusOK });

    // 3. EmptyCart con user_id inválido
    const emptyRes = client.invoke('hipstershop.CartService/EmptyCart', {
        user_id: '', // inválido
    });
    check(emptyRes, { 'EmptyCart error': (r) => r && r.status !== grpc.StatusOK });

    sleep(1);
    client.close();
};
