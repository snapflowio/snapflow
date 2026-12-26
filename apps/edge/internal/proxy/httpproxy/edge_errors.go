// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"io"
	"net/http"
	"strconv"

	"github.com/snapflowio/edge/internal/admit"
	"github.com/snapflowio/edge/internal/web"
)

const (
	edgeErrorHeader    = "X-Snapflow-Edge-Error"
	retryAfterHeader   = "Retry-After"
	refreshHeader      = "Refresh"
	locationHeader     = "Location"
	htmlContentType    = "text/html; charset=utf-8"
	protectedRetryPage = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Connecting</title></head><body><main><h1>Connecting</h1><p>Secure access is not ready yet. This page will retry automatically.</p></main></body></html>"
	shortRetryAfter    = 1
	drainingRetryAfter = 5
)

const (
	edgeErrorCodeRouteNotFound           = "route_not_found"
	edgeErrorCodeHostNotRunning          = "host_not_running"
	edgeErrorCodeServiceStopped          = "service_stopped"
	edgeErrorCodeNoReadyBackend          = "no_ready_backend"
	edgeErrorCodeEdgeDraining            = "edge_draining"
	edgeErrorCodeRateLimited             = "rate_limited"
	edgeErrorCodeCapacityLimited         = "capacity_limited"
	edgeErrorCodeProtectedAccessRequired = "protected_access_required"
	edgeErrorCodeOriginRejected          = "origin_rejected"
	edgeErrorCodeClientRequestStalled    = "client_request_stalled"
	edgeErrorCodeUpstreamUnavailable     = "upstream_unavailable"
	edgeErrorCodeTargetUnavailable       = "target_unavailable"
	edgeErrorCodeTargetCapacity          = "target_capacity"
	edgeErrorCodeRedirectInvalid         = "redirect_invalid"
	edgeErrorCodeBasicAuthRequired       = "basic_auth_required"
	edgeErrorCodeRequestTooLarge         = "request_too_large"
)

type edgeError uint8

const (
	edgeErrorRouteNotFound edgeError = iota
	edgeErrorHostNotRunning
	edgeErrorServiceStopped
	edgeErrorNoReadyBackend
	edgeErrorDraining
	edgeErrorRateLimited
	edgeErrorCapacityLimited
	edgeErrorProtectedAccessRequired
	edgeErrorOriginRejected
	edgeErrorClientRequestStalled
	edgeErrorUpstreamUnavailable
	edgeErrorTargetUnavailable
	edgeErrorTargetCapacity
	edgeErrorRedirectInvalid
	edgeErrorBasicAuthRequired
	edgeErrorRequestTooLarge
)

type edgeErrorDescriptor struct {
	code       string
	message    string
	statusCode int
	retryAfter int
}

func (failure edgeError) descriptor() edgeErrorDescriptor {
	descriptors := [...]edgeErrorDescriptor{
		edgeErrorRouteNotFound:           {code: edgeErrorCodeRouteNotFound, message: "route not found", statusCode: http.StatusNotFound},
		edgeErrorHostNotRunning:          {code: edgeErrorCodeHostNotRunning, message: "nothing is running at this address", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorServiceStopped:          {code: edgeErrorCodeServiceStopped, message: "the app at this path is not running", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorNoReadyBackend:          {code: edgeErrorCodeNoReadyBackend, message: "no backend is ready", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorDraining:                {code: edgeErrorCodeEdgeDraining, message: "edge is draining", statusCode: http.StatusServiceUnavailable, retryAfter: drainingRetryAfter},
		edgeErrorRateLimited:             {code: edgeErrorCodeRateLimited, message: "rate limit exceeded", statusCode: http.StatusTooManyRequests, retryAfter: shortRetryAfter},
		edgeErrorCapacityLimited:         {code: edgeErrorCodeCapacityLimited, message: "edge capacity reached", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorProtectedAccessRequired: {code: edgeErrorCodeProtectedAccessRequired, message: "this address is private", statusCode: http.StatusUnauthorized},
		edgeErrorOriginRejected:          {code: edgeErrorCodeOriginRejected, message: "request origin does not match the preview host", statusCode: http.StatusForbidden},
		edgeErrorClientRequestStalled:    {code: edgeErrorCodeClientRequestStalled, message: "request body stalled", statusCode: http.StatusRequestTimeout},
		edgeErrorTargetUnavailable:       {code: edgeErrorCodeTargetUnavailable, message: "the app at this address does not answer; check that it is running and listens on 0.0.0.0", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorTargetCapacity:          {code: edgeErrorCodeTargetCapacity, message: "target reached capacity", statusCode: http.StatusServiceUnavailable, retryAfter: shortRetryAfter},
		edgeErrorRedirectInvalid:         {code: edgeErrorCodeRedirectInvalid, message: "redirect target is invalid", statusCode: http.StatusInternalServerError},
		edgeErrorBasicAuthRequired:       {code: edgeErrorCodeBasicAuthRequired, message: "401 Unauthorized", statusCode: http.StatusUnauthorized},
		edgeErrorRequestTooLarge:         {code: edgeErrorCodeRequestTooLarge, message: "request body is too large", statusCode: http.StatusRequestEntityTooLarge},
		edgeErrorUpstreamUnavailable:     {code: edgeErrorCodeUpstreamUnavailable, message: "upstream unavailable", statusCode: http.StatusBadGateway, retryAfter: shortRetryAfter},
	}
	return descriptors[failure]
}

func (descriptor edgeErrorDescriptor) setHeaders(header http.Header) {
	header.Set(edgeErrorHeader, descriptor.code)
	if descriptor.retryAfter > 0 {
		header.Set(retryAfterHeader, strconv.Itoa(descriptor.retryAfter))
	}
}

func writeEdgeError(writer http.ResponseWriter, failure edgeError) {
	descriptor := failure.descriptor()
	descriptor.setHeaders(writer.Header())
	http.Error(writer, descriptor.message, descriptor.statusCode)
}

func (frontend *Frontend) writeProtectedRetryPage(writer http.ResponseWriter) {
	descriptor := edgeErrorNoReadyBackend.descriptor()
	writer.Header().Set(edgeErrorHeader, descriptor.code)
	writer.Header().Set(retryAfterHeader, strconv.Itoa(descriptor.retryAfter))
	writer.Header().Set(refreshHeader, strconv.Itoa(descriptor.retryAfter))
	writer.Header().Set(web.ContentType, htmlContentType)
	writer.Header().Set(web.CacheControl, web.NoStore)
	writer.WriteHeader(descriptor.statusCode)
	if _, err := io.WriteString(writer, protectedRetryPage); err != nil {
		frontend.logger.Debug("could not write protected access retry page", "error", err)
	}
}

func writeAdmissionError(writer http.ResponseWriter, result admit.Result) {
	switch result {
	case admit.ResultRateLimited:
		writeEdgeError(writer, edgeErrorRateLimited)
	case admit.ResultDraining:
		writeEdgeError(writer, edgeErrorDraining)
	default:
		writeEdgeError(writer, edgeErrorCapacityLimited)
	}
}
