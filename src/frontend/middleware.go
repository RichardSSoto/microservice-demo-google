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

package main

import (
	"context"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/mux"
	"github.com/sirupsen/logrus"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
)

type ctxKeyLog struct{}
type ctxKeyRequestID struct{}

type logHandler struct {
	log  *logrus.Logger
	next http.Handler
}

type responseRecorder struct {
	b      int
	status int
	w      http.ResponseWriter
}

// Header retourne les en-têtes HTTP de la réponse.
func (r *responseRecorder) Header() http.Header { return r.w.Header() }

// Write écrit les données dans la réponse HTTP et met à jour le compteur d'octets.
func (r *responseRecorder) Write(p []byte) (int, error) {
	if r.status == 0 {
		r.status = http.StatusOK
	}
	n, err := r.w.Write(p)
	r.b += n
	return n, err
}

// WriteHeader définit le code de statut HTTP de la réponse.
func (r *responseRecorder) WriteHeader(statusCode int) {
	r.status = statusCode
	r.w.WriteHeader(statusCode)
}

// ServeHTTP gère la journalisation structurée de chaque requête HTTP entrante.
func (lh *logHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	requestID, _ := uuid.NewRandom()
	ctx = context.WithValue(ctx, ctxKeyRequestID{}, requestID.String())

	start := time.Now()
	rr := &responseRecorder{w: w}
	log := lh.log.WithFields(logrus.Fields{
		"http.req.path":   r.URL.Path,
		"http.req.method": r.Method,
		"http.req.id":     requestID.String(),
	})
	if v, ok := r.Context().Value(ctxKeySessionID{}).(string); ok {
		log = log.WithField("session", v)
	}
	log.Debug("request started")
	defer func() {
		log.WithFields(logrus.Fields{
			"http.resp.took_ms": int64(time.Since(start) / time.Millisecond),
			"http.resp.status":  rr.status,
			"http.resp.bytes":   rr.b}).Debugf("request complete")
	}()

	ctx = context.WithValue(ctx, ctxKeyLog{}, log)
	r = r.WithContext(ctx)
	lh.next.ServeHTTP(rr, r)
}

// ensureSessionID est un middleware qui garantit qu'un identifiant de session est présent dans les cookies utilisateur.
func ensureSessionID(next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var sessionID string
		c, err := r.Cookie(cookieSessionID)
		if err == http.ErrNoCookie {
			if os.Getenv("ENABLE_SINGLE_SHARED_SESSION") == "true" {
				// Hard coded user id, shared across sessions
				sessionID = "12345678-1234-1234-1234-123456789123"
			} else {
				u, _ := uuid.NewRandom()
				sessionID = u.String()
			}
			http.SetCookie(w, &http.Cookie{
				Name:   cookieSessionID,
				Value:  sessionID,
				MaxAge: cookieMaxAge,
			})
		} else if err != nil {
			return
		} else {
			sessionID = c.Value
		}
		ctx := context.WithValue(r.Context(), ctxKeySessionID{}, sessionID)
		r = r.WithContext(ctx)
		next.ServeHTTP(w, r)
	}
}

// metricsMiddleware est un middleware qui collecte les métriques Prometheus pour chaque requête HTTP.
type metricsMiddleware struct {
	next http.Handler
}

// ServeHTTP gère la collecte des métriques Prometheus pour chaque requête HTTP.
func (m *metricsMiddleware) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	httpRequestsInFlight.Inc()
	defer httpRequestsInFlight.Dec()

	// Wrap ResponseWriter to capture status code
	wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

	// Get route pattern from mux
	route := mux.CurrentRoute(r)
	path := r.URL.Path
	if route != nil {
		if template, err := route.GetPathTemplate(); err == nil {
			path = template
		}
	}

	// Serve the request
	m.next.ServeHTTP(wrapped, r)

	// Record metrics
	duration := time.Since(start).Seconds()
	status := strconv.Itoa(wrapped.statusCode)

	httpRequestsTotal.WithLabelValues(r.Method, path, status).Inc()
	httpRequestDuration.WithLabelValues(r.Method, path).Observe(duration)
}

type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

// WriteHeader définit le code de statut HTTP pour la réponse et le stocke dans le writer personnalisé.
func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

// newMetricsMiddleware crée une instance du middleware de métriques Prometheus.
func newMetricsMiddleware(next http.Handler) http.Handler {
	return &metricsMiddleware{next: next}
}

// tracingMiddleware est un middleware qui ajoute le traçage OpenTelemetry à chaque requête HTTP.
type tracingMiddleware struct {
	next http.Handler
}

// ServeHTTP gère le traçage OpenTelemetry pour chaque requête HTTP.
func (t *tracingMiddleware) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	tracer := otel.Tracer("frontend")

	ctx, span := tracer.Start(r.Context(), r.Method+" "+r.URL.Path)
	defer span.End()

	// Add attributes
	span.SetAttributes(
		attribute.String("http.method", r.Method),
		attribute.String("http.url", r.URL.String()),
		attribute.String("http.scheme", r.URL.Scheme),
		attribute.String("http.host", r.Host),
	)

	// Wrap ResponseWriter to capture status code
	wrapped := &responseWriter{ResponseWriter: w, statusCode: http.StatusOK}

	// Serve request with tracing context
	t.next.ServeHTTP(wrapped, r.WithContext(ctx))

	// Set response attributes
	span.SetAttributes(attribute.Int("http.status_code", wrapped.statusCode))
}

// newTracingMiddleware crée une instance du middleware de traçage OpenTelemetry.
func newTracingMiddleware(next http.Handler) http.Handler {
	return &tracingMiddleware{next: next}
}
