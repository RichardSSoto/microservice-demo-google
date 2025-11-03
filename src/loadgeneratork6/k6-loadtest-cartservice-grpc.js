import grpc from 'k6/net/grpc';
import { check, sleep } from 'k6';
import { randomItem } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const client = new grpc.Client();
client.load(['protos'], 'Cart.proto');

export const options = {
    vus: 10,
    duration: '1m',
};

const CART_HOST = __ENV.CART_HOST || 'cartservice:7070';
const USER_IDS = ['user1', 'user2', 'user3', 'user4'];
const PRODUCT_IDS = ['product1', 'product2', 'product3', 'product4'];

export default () => {
    client.connect(CART_HOST, { plaintext: true });

    // AddItem
    const addRes = client.invoke('hipstershop.CartService/AddItem', {
        user_id: randomItem(USER_IDS),
        item: {
            product_id: randomItem(PRODUCT_IDS),
            quantity: Math.floor(Math.random() * 3) + 1,
        },
    });
    check(addRes, { 'AddItem OK': (r) => r && r.status === grpc.StatusOK });

    // GetCart
    const getRes = client.invoke('hipstershop.CartService/GetCart', {
        user_id: randomItem(USER_IDS),
    });
    check(getRes, { 'GetCart OK': (r) => r && r.status === grpc.StatusOK });

    // EmptyCart
    const emptyRes = client.invoke('hipstershop.CartService/EmptyCart', {
        user_id: randomItem(USER_IDS),
    });
    check(emptyRes, { 'EmptyCart OK': (r) => r && r.status === grpc.StatusOK });

    sleep(1);
    client.close();
};
