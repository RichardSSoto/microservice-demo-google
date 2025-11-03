// Copyright 2018 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//      http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

using System;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using Grpc.Core;
using Microsoft.Extensions.Caching.Distributed;
using Google.Protobuf;
using cartservice.observability;

namespace cartservice.cartstore
{
    public class RedisCartStore : ICartStore
    {
        private readonly IDistributedCache _cache;

        public RedisCartStore(IDistributedCache cache)
        {
            _cache = cache;
        }

        public async Task AddItemAsync(string userId, string productId, int quantity)
        {
            using var activity = CartMetrics.ActivitySource.StartActivity("CartStore.AddItem");
            activity?.SetTag("user.id", userId);
            activity?.SetTag("product.id", productId);
            activity?.SetTag("item.quantity", quantity);
            
            var stopwatch = Stopwatch.StartNew();
            Console.WriteLine($"AddItemAsync called with userId={userId}, productId={productId}, quantity={quantity}");

            try
            {
                Hipstershop.Cart cart;
                
                // 🔥 MEDIR LATENCIA DE REDIS GET
                var getStopwatch = Stopwatch.StartNew();
                var value = await _cache.GetAsync(userId);
                getStopwatch.Stop();
                CartMetrics.RecordRedisOperation("GET", "success", getStopwatch.Elapsed.TotalSeconds, value?.Length ?? 0);
                
                if (value == null)
                {
                    cart = new Hipstershop.Cart();
                    cart.UserId = userId;
                    cart.Items.Add(new Hipstershop.CartItem { ProductId = productId, Quantity = quantity });
                }
                else
                {
                    cart = Hipstershop.Cart.Parser.ParseFrom(value);
                    var existingItem = cart.Items.SingleOrDefault(i => i.ProductId == productId);
                    if (existingItem == null)
                    {
                        cart.Items.Add(new Hipstershop.CartItem { ProductId = productId, Quantity = quantity });
                    }
                    else
                    {
                        existingItem.Quantity += quantity;
                    }
                }
                
                // 🔥 MEDIR LATENCIA DE REDIS SET
                var setStopwatch = Stopwatch.StartNew();
                var cartData = cart.ToByteArray();
                await _cache.SetAsync(userId, cartData);
                setStopwatch.Stop();
                CartMetrics.RecordRedisOperation("SET", "success", setStopwatch.Elapsed.TotalSeconds, cartData.Length);
                
                stopwatch.Stop();
                CartMetrics.RecordCartOperation("AddItem", "success", stopwatch.Elapsed.TotalSeconds, cart.Items.Count);
                
                activity?.SetTag("cart.items.count", cart.Items.Count);
                activity?.SetStatus(ActivityStatusCode.Ok);
            }
            catch (Exception ex)
            {
                stopwatch.Stop();
                CartMetrics.RecordRedisOperation("GET_SET", "error", stopwatch.Elapsed.TotalSeconds);
                CartMetrics.RecordCartOperation("AddItem", "error", stopwatch.Elapsed.TotalSeconds);
                
                activity?.SetStatus(ActivityStatusCode.Error, ex.Message);
                throw new RpcException(new Status(StatusCode.FailedPrecondition, $"Can't access cart storage. {ex}"));
            }
        }

        public async Task EmptyCartAsync(string userId)
        {
            using var activity = CartMetrics.ActivitySource.StartActivity("CartStore.EmptyCart");
            activity?.SetTag("user.id", userId);
            
            var stopwatch = Stopwatch.StartNew();
            Console.WriteLine($"EmptyCartAsync called with userId={userId}");

            try
            {
                var cart = new Hipstershop.Cart();
                var cartData = cart.ToByteArray();
                
                // 🔥 MEDIR LATENCIA DE REDIS SET
                var setStopwatch = Stopwatch.StartNew();
                await _cache.SetAsync(userId, cartData);
                setStopwatch.Stop();
                CartMetrics.RecordRedisOperation("SET", "success", setStopwatch.Elapsed.TotalSeconds, cartData.Length);
                
                stopwatch.Stop();
                CartMetrics.RecordCartOperation("EmptyCart", "success", stopwatch.Elapsed.TotalSeconds, 0);
                
                activity?.SetStatus(ActivityStatusCode.Ok);
            }
            catch (Exception ex)
            {
                stopwatch.Stop();
                CartMetrics.RecordRedisOperation("SET", "error", stopwatch.Elapsed.TotalSeconds);
                CartMetrics.RecordCartOperation("EmptyCart", "error", stopwatch.Elapsed.TotalSeconds);
                
                activity?.SetStatus(ActivityStatusCode.Error, ex.Message);
                throw new RpcException(new Status(StatusCode.FailedPrecondition, $"Can't access cart storage. {ex}"));
            }
        }

        public async Task<Hipstershop.Cart> GetCartAsync(string userId)
        {
            using var activity = CartMetrics.ActivitySource.StartActivity("CartStore.GetCart");
            activity?.SetTag("user.id", userId);
            
            var stopwatch = Stopwatch.StartNew();
            Console.WriteLine($"GetCartAsync called with userId={userId}");

            try
            {
                // 🔥 MEDIR LATENCIA DE REDIS GET
                var getStopwatch = Stopwatch.StartNew();
                var value = await _cache.GetAsync(userId);
                getStopwatch.Stop();
                CartMetrics.RecordRedisOperation("GET", "success", getStopwatch.Elapsed.TotalSeconds, value?.Length ?? 0);

                Hipstershop.Cart cart;
                if (value != null)
                {
                    cart = Hipstershop.Cart.Parser.ParseFrom(value);
                }
                else
                {
                    // We decided to return empty cart in cases when user wasn't in the cache before
                    cart = new Hipstershop.Cart();
                }
                
                stopwatch.Stop();
                CartMetrics.RecordCartOperation("GetCart", "success", stopwatch.Elapsed.TotalSeconds, cart.Items.Count);
                
                activity?.SetTag("cart.items.count", cart.Items.Count);
                activity?.SetStatus(ActivityStatusCode.Ok);
                
                return cart;
            }
            catch (Exception ex)
            {
                stopwatch.Stop();
                CartMetrics.RecordRedisOperation("GET", "error", stopwatch.Elapsed.TotalSeconds);
                CartMetrics.RecordCartOperation("GetCart", "error", stopwatch.Elapsed.TotalSeconds);
                
                activity?.SetStatus(ActivityStatusCode.Error, ex.Message);
                throw new RpcException(new Status(StatusCode.FailedPrecondition, $"Can't access cart storage. {ex}"));
            }
        }

        public bool Ping()
        {
            try
            {
                return true;
            }
            catch (Exception)
            {
                return false;
            }
        }
    }
}
