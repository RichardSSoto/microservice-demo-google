#!/usr/bin/python

"""
Client de test pour le microservice RecommendationService.
Permet de faire une requête gRPC ListRecommendations et d'afficher la réponse.

Copyright 2018 Google LLC
Sous licence Apache 2.0. Voir le fichier LICENSE pour plus de détails.
"""

import sys
import grpc
import demo_pb2
import demo_pb2_grpc

from logger import getJSONLogger
logger = getJSONLogger('recommendationservice-server')

if __name__ == "__main__":
    """
    Point d'entrée principal du client RecommendationService.
    Lit le port en argument, crée un stub gRPC, envoie une requête ListRecommendations et affiche la réponse.
    """
    # Récupère le port à utiliser
    if len(sys.argv) > 1:
        port = sys.argv[1]
    else:
        port = "8080"

    # Crée le stub gRPC vers le serveur RecommendationService
    channel = grpc.insecure_channel('localhost:'+port)
    stub = demo_pb2_grpc.RecommendationServiceStub(channel)
    
    # Prépare la requête ListRecommendations
    request = demo_pb2.ListRecommendationsRequest(user_id="test", product_ids=["test"])
    
    # Envoie la requête et affiche la réponse
    response = stub.ListRecommendations(request)
    logger.info(response)
