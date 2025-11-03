#!/usr/bin/python
#
# Copyright 2018 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#      http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

import logging
import sys
from pythonjsonlogger import jsonlogger


# Remarque : cette classe est dupliquée car les autres services Python ne partagent pas le module de logging.
class CustomJsonFormatter(jsonlogger.JsonFormatter):
  """
  Formateur JSON personnalisé pour la journalisation structurée, compatible avec OpenTelemetry.
  """
  def add_fields(self, log_record, record, message_dict):
    """
    Ajoute des champs personnalisés au log, y compris timestamp, sévérité et identifiants de trace OpenTelemetry.
    """
    super(CustomJsonFormatter, self).add_fields(log_record, record, message_dict)
    if not log_record.get('timestamp'):
      log_record['timestamp'] = record.created
    if log_record.get('severity'):
      log_record['severity'] = log_record['severity'].upper()
    else:
      log_record['severity'] = record.levelname
    
    # Ajoute la corrélation de trace OpenTelemetry si disponible
    try:
      from opentelemetry import trace
      current_span = trace.get_current_span()
      if current_span:
        span_context = current_span.get_span_context()
        if span_context.trace_id:
          log_record['trace_id'] = format(span_context.trace_id, '032x')
        if span_context.span_id:
          log_record['span_id'] = format(span_context.span_id, '016x')
    except Exception:
      # Ne rien faire si OpenTelemetry n'est pas disponible ou contexte invalide
      pass


def getJSONLogger(name):
  """
  Crée et retourne un logger JSON structuré avec le nom donné.
  Le logger écrit sur la sortie standard et utilise le CustomJsonFormatter.
  """
  logger = logging.getLogger(name)
  handler = logging.StreamHandler(sys.stdout)
  formatter = CustomJsonFormatter('%(timestamp)s %(severity)s %(name)s %(message)s')
  handler.setFormatter(formatter)
  logger.addHandler(handler)
  logger.setLevel(logging.INFO)
  logger.propagate = False
  return logger
