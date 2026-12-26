// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"errors"
	"net/http"
	"net/http/httputil"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/access"
	"github.com/snapflowio/edge/internal/web"
	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/transport"
)

const (
	bufferedFlushInterval  = 100 * time.Millisecond
	immediateFlushInterval = -1
	connectionClose        = "close"
)

func (frontend *Frontend) proxy(
	writer *observedResponse,
	request *http.Request,
	selection routeSelection,
	metadata requestMetadata,
) {
	route := selection.route
	tokenProtocol := access.TokenProtocol(request)
	access.StripCredentials(request)
	controller := http.NewResponseController(writer)
	guardedBody := &stallGuardedBody{ReadCloser: request.Body, controller: controller}
	defer guardedBody.release()
	request.Body = http.MaxBytesReader(writer, guardedBody, route.Policy.MaxBodyBytes)
	tunnelTransport := &tunnelTransport{
		route:              route,
		routes:             interchangeableHTTPRoutes(selection.matches, route),
		requiredBackend:    selection.requiredBackend,
		hasRequiredBackend: selection.hasRequiredBackend,
		tried:              make(map[uuid.UUID]struct{}, len(selection.matches)),
		source:             metadata.source,
		streams:            frontend.streams,
		meter:              frontend.meter,
		counter:            frontend.meter.OpenCounter(route.BackendID),
	}
	defer tunnelTransport.finish()
	responseCounter := &countingResponseWriter{
		ResponseWriter: writer,
		controller:     controller,
		counter:        tunnelTransport.servedCounter,
	}
	reverseProxy := &httputil.ReverseProxy{
		Rewrite: func(proxyRequest *httputil.ProxyRequest) {
			rewriteUpstreamRequest(proxyRequest.Out, proxyRequest.In, route, metadata)
		},
		Transport: tunnelTransport,
		ModifyResponse: func(response *http.Response) error {
			applyResponsePolicy(response.Header, request, route)
			selectTokenProtocol(response, tokenProtocol)
			writer.observeUpstream(response.StatusCode)
			return nil
		},
		BufferPool:    frontend.buffers,
		FlushInterval: flushInterval(route.Policy.Streaming),
		ErrorHandler: func(_ http.ResponseWriter, failedRequest *http.Request, proxyErr error) {
			if responseCounter.committed {
				return
			}
			frontend.writeProxyFailure(writer, failedRequest, proxyErr, tunnelTransport, guardedBody.stalled())
		},
	}
	frontend.compression.serve(reverseProxy, responseCounter, request, route)
}

func (frontend *Frontend) writeProxyFailure(
	writer *observedResponse,
	failedRequest *http.Request,
	proxyErr error,
	tunnelTransport *tunnelTransport,
	bodyStalled bool,
) {
	route := tunnelTransport.route
	if bodyStalled {
		frontend.logger.Debug(
			"edge HTTP client request body stalled",
			"backend_id", tunnelTransport.SelectedRoute().BackendID,
			"path", failedRequest.URL.Path,
			"error", proxyErr,
		)
		writer.Header().Set(web.Connection, connectionClose)
		writeEdgeError(writer, edgeErrorClientRequestStalled)
		return
	}
	if errors.Is(context.Cause(failedRequest.Context()), access.ErrSessionEnded) {
		access.ExpireCookie(writer, route.BackendID)
		frontend.denyProtectedAccess(writer, failedRequest, route.Policy, access.DenialReasonSessionInvalid)
		return
	}
	if errors.Is(proxyErr, context.Canceled) {
		if frontend.admission.IsDraining() {
			writeEdgeError(writer, edgeErrorDraining)
		}
		return
	}
	frontend.logger.Debug(
		"edge HTTP upstream unavailable",
		"backend_id", tunnelTransport.SelectedRoute().BackendID,
		"path", failedRequest.URL.Path,
		"error", proxyErr,
	)
	frontend.writeRouteError(writer, failedRequest, route, upstreamFailure(proxyErr))
}

func flushInterval(streaming bool) time.Duration {
	if streaming {
		return immediateFlushInterval
	}
	return bufferedFlushInterval
}

func upstreamFailure(err error) edgeError {
	var oversized *http.MaxBytesError
	if errors.As(err, &oversized) {
		return edgeErrorRequestTooLarge
	}
	var rejected *transport.StreamOpenRejectedError
	if !errors.As(err, &rejected) {
		return edgeErrorUpstreamUnavailable
	}
	return rejectionFailure(rejected.Status)
}

func rejectionFailure(status protocol.StreamOpenStatus) edgeError {
	switch status {
	case protocol.StreamOpenStatusTargetCapacity:
		return edgeErrorTargetCapacity
	case protocol.StreamOpenStatusTargetUnavailable,
		protocol.StreamOpenStatusMachineDraining:
		return edgeErrorTargetUnavailable
	case protocol.StreamOpenStatusBindingMismatch,
		protocol.StreamOpenStatusBackendNotFound:
		return edgeErrorNoReadyBackend
	default:
		return edgeErrorUpstreamUnavailable
	}
}
