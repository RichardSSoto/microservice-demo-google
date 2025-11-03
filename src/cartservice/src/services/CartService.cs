// Copyright 2020 Google LLC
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
using System.Threading.Tasks;
using Grpc.Core;
using Microsoft.Extensions.Logging;
using cartservice.cartstore;
using cartservice.observability;
using Hipstershop;

namespace cartservice.services
{
    public class CartService : Hipstershop.CartService.CartServiceBase
    {
        private readonly static Empty Empty = new Empty();
        private readonly ICartStore _cartStore;

    /// <summary>
    /// Initialise une nouvelle instance du service CartService avec le magasin de paniers spécifié.
    /// </summary>
    /// <param name="cartStore">Implémentation du stockage du panier (Redis, Spanner, etc.).</param>
    public CartService(ICartStore cartStore)
        {
            _cartStore = cartStore;
        }

    /// <summary>
    /// Ajoute un article au panier de l'utilisateur spécifié.
    /// </summary>
    /// <param name="request">Requête contenant l'ID utilisateur et l'article à ajouter.</param>
    /// <param name="context">Contexte d'appel gRPC.</param>
    /// <returns>Une tâche asynchrone qui retourne Empty si l'opération réussit.</returns>
    public async override Task<Empty> AddItem(AddItemRequest request, ServerCallContext context)
        {
            var stopwatch = Stopwatch.StartNew();
            try
            {
                await _cartStore.AddItemAsync(request.UserId, request.Item.ProductId, request.Item.Quantity);
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("AddItem", "success", stopwatch.Elapsed.TotalSeconds);
                return Empty;
            }
            catch (Exception)
            {
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("AddItem", "error", stopwatch.Elapsed.TotalSeconds);
                throw;
            }
        }

    /// <summary>
    /// Récupère le panier de l'utilisateur spécifié.
    /// </summary>
    /// <param name="request">Requête contenant l'ID utilisateur.</param>
    /// <param name="context">Contexte d'appel gRPC.</param>
    /// <returns>Une tâche asynchrone qui retourne le panier de l'utilisateur.</returns>
    public override async Task<Cart> GetCart(GetCartRequest request, ServerCallContext context)
        {
            var stopwatch = Stopwatch.StartNew();
            try
            {
                var cart = await _cartStore.GetCartAsync(request.UserId);
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("GetCart", "success", stopwatch.Elapsed.TotalSeconds);
                return cart;
            }
            catch (Exception)
            {
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("GetCart", "error", stopwatch.Elapsed.TotalSeconds);
                throw;
            }
        }

    /// <summary>
    /// Vide le panier de l'utilisateur spécifié.
    /// </summary>
    /// <param name="request">Requête contenant l'ID utilisateur.</param>
    /// <param name="context">Contexte d'appel gRPC.</param>
    /// <returns>Une tâche asynchrone qui retourne Empty si l'opération réussit.</returns>
    public async override Task<Empty> EmptyCart(EmptyCartRequest request, ServerCallContext context)
        {
            var stopwatch = Stopwatch.StartNew();
            try
            {
                await _cartStore.EmptyCartAsync(request.UserId);
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("EmptyCart", "success", stopwatch.Elapsed.TotalSeconds);
                return Empty;
            }
            catch (Exception)
            {
                stopwatch.Stop();
                CartMetrics.RecordGrpcRequest("EmptyCart", "error", stopwatch.Elapsed.TotalSeconds);
                throw;
            }
        }
    }
}