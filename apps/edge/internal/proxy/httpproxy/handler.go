// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/access"
	"github.com/snapflowio/edge/internal/admit"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const (
	edgeHealthPath     = "/.well-known/snapflow-edge/health"
	speedtestPath      = "/_snapflow/speedtest"
	pathSeparator      = "/"
	windowsPathSegment = "\\"
	currentDirectory   = "."
	parentDirectory    = ".."

	invalidRequestMetadata = "invalid request metadata"
)

type routeSelection struct {
	matches            []routes.HTTP
	route              routes.HTTP
	requiredBackend    uuid.UUID
	hasRequiredBackend bool
}

func (frontend *Frontend) serveHTTP(writer http.ResponseWriter, request *http.Request) {
	if !routes.IsValidHostname(request.Host) || !isSafeIncomingPath(request.URL.Path) {
		http.Error(writer, "invalid request target", http.StatusBadRequest)
		return
	}
	if isSpeedtest(request) {
		frontend.serveSpeedtest(writer, request)
		return
	}
	if isEdgeHealthCheck(request) {
		frontend.serveEdgeHealth(writer)
		return
	}
	snapshot := frontend.routes.Load()
	if page, active := snapshot.Maintenance(request.Host, request.URL.Path, time.Now()); active {
		frontend.serveMaintenancePage(writer, request, page)
		return
	}
	response := &observedResponse{ResponseWriter: writer, startedAt: time.Now()}
	defer response.record(frontend.recorder)
	frontend.serveRoute(response, request, snapshot)
}

func (frontend *Frontend) serveRoute(
	writer *observedResponse,
	request *http.Request,
	snapshot *routes.Snapshot,
) {
	selection, found := frontend.selectRoute(writer, request, snapshot)
	if !found {
		return
	}
	if frontend.serveAbuseTakedown(writer, request, selection.route) {
		return
	}
	metadata, accepted := acceptRequestMetadata(writer, request, snapshot, selection.route)
	if !accepted {
		return
	}
	permit, result := frontend.admission.AdmitHTTP(
		metadata.source.Addr(),
		admit.RouteScope(selection.route.Base),
		selection.route.Policy.Streaming || web.IsWebSocketUpgrade(request),
	)
	if result != admit.ResultAllowed {
		writeAdmissionError(writer, result)
		return
	}
	defer permit.Release()
	if frontend.answerFromPolicy(writer, request, selection.route, metadata.scheme) {
		return
	}
	if !frontend.authenticateBasic(writer, request, selection.route, metadata.source.Addr()) {
		return
	}
	authorized, release, allowed := frontend.authorize(writer, request, selection.route)
	if !allowed {
		return
	}
	defer release()
	if frontend.handleBrowserWarning(writer, authorized, selection.route) {
		return
	}
	frontend.proxy(writer, authorized, selection, metadata)
}

func (frontend *Frontend) serveSpeedtest(writer http.ResponseWriter, request *http.Request) {
	if frontend.admitUnrouted(writer, request) {
		frontend.speedtest.ServeHTTP(writer, request)
	}
}

func (frontend *Frontend) admitUnrouted(writer http.ResponseWriter, request *http.Request) bool {
	metadata, err := resolveRequestMetadata(request, frontend.routes.Load())
	if err != nil {
		http.Error(writer, invalidRequestMetadata, http.StatusBadRequest)
		return false
	}
	if result := frontend.admission.AllowHTTP(metadata.source.Addr()); result != admit.ResultAllowed {
		writeAdmissionError(writer, result)
		return false
	}
	return true
}

func isEdgeHealthCheck(request *http.Request) bool {
	return request.URL.Path == edgeHealthPath &&
		(request.Method == http.MethodGet || request.Method == http.MethodHead)
}

func (frontend *Frontend) serveEdgeHealth(writer http.ResponseWriter) {
	writer.Header().Set(web.CacheControl, web.NoStore)
	if frontend.admission.IsDraining() {
		writeEdgeError(writer, edgeErrorDraining)
		return
	}
	writer.WriteHeader(http.StatusNoContent)
}

func (frontend *Frontend) selectRoute(
	writer *observedResponse,
	request *http.Request,
	snapshot *routes.Snapshot,
) (routeSelection, bool) {
	match, matched := snapshot.MatchHTTP(request.Host, request.URL.Path, time.Now())
	if !matched {
		if snapshot.ServesHost(request.Host, time.Now()) {
			writeEdgeError(writer, edgeErrorRouteNotFound)
		} else {
			frontend.writeServiceError(writer, request, edgeErrorHostNotRunning, hostNotRunningExplanation())
		}
		return routeSelection{}, false
	}
	writer.serviceID = match.Route.ServiceID
	requiredBackend, hasRequiredBackend := access.RequiredBackend(request, match.Backends)
	if hasRequiredBackend && len(match.Backends) > 0 && !containsHTTPBackend(match.Backends, requiredBackend) {
		frontend.writeServiceError(writer, request, edgeErrorProtectedAccessRequired, privateAddressExplanation())
		return routeSelection{}, false
	}
	route, found := selectHTTPBackend(match.Backends, requiredBackend, hasRequiredBackend, nil, frontend.streams)
	if !found {
		frontend.failures.noReadyBackend.Add(1)
		if match.Route.Policy.Visibility == routes.HTTPVisibilityProtected {
			frontend.writeProtectedRetryPage(writer)
		} else {
			frontend.writeRouteError(writer, request, match.Route, frontend.unreadyFailure(match.Backends))
		}
		return routeSelection{}, false
	}
	return routeSelection{
		matches:            match.Backends,
		route:              route,
		requiredBackend:    requiredBackend,
		hasRequiredBackend: hasRequiredBackend,
	}, true
}

func (frontend *Frontend) unreadyFailure(matches []routes.HTTP) edgeError {
	for _, route := range matches {
		if status, rejected := frontend.streams.RejectedTarget(route.Base); rejected {
			return rejectionFailure(status)
		}
	}
	return edgeErrorNoReadyBackend
}

func acceptRequestMetadata(
	writer http.ResponseWriter,
	request *http.Request,
	snapshot *routes.Snapshot,
	route routes.HTTP,
) (requestMetadata, bool) {
	metadata, err := resolveRequestMetadata(request, snapshot)
	if err != nil {
		http.Error(writer, invalidRequestMetadata, http.StatusBadRequest)
		return requestMetadata{}, false
	}
	request.Header.Set(requestIDHeader, normalizedRequestID(request.Header.Get(requestIDHeader)))
	if route.Policy.RequireTrustedProxy && !metadata.isAuthenticatedOrigin() {
		http.Error(writer, "trusted origin required", http.StatusForbidden)
		return requestMetadata{}, false
	}
	return metadata, true
}

func (frontend *Frontend) answerFromPolicy(
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
	scheme string,
) bool {
	if route.Policy.ForceHTTPS && scheme != web.SchemeHTTPS {
		http.Redirect(writer, request, httpsRedirectURL(request, frontend.httpsPort), http.StatusPermanentRedirect)
		return true
	}
	return frontend.serveRedirect(writer, request, route, scheme) ||
		route.ManagesCORS() && web.HandleCORSPreflight(writer, request, route.Policy)
}

func (frontend *Frontend) authorize(
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
) (*http.Request, func(), bool) {
	decision := frontend.access.Authorize(writer, request, route)
	if decision.Responded {
		return nil, nil, false
	}
	if !decision.Authorized {
		frontend.logger.Debug(
			"protected access denied",
			"reason", decision.DenialReason,
			"backend_id", route.BackendID,
		)
		frontend.denyProtectedAccess(writer, request, route.Policy, decision.DenialReason)
		return nil, nil, false
	}
	if decision.SessionID == uuid.Nil {
		return request, func() {}, true
	}
	ctx, cancel := context.WithCancelCause(request.Context())
	requestID, allowed := frontend.access.Sessions().Begin(decision.SessionID, decision.AbsoluteExpiresAt, func() {
		cancel(access.ErrSessionEnded)
	})
	if !allowed {
		cancel(nil)
		access.ExpireCookie(writer, route.BackendID)
		frontend.denyProtectedAccess(writer, request, route.Policy, access.DenialReasonSessionInvalid)
		return nil, nil, false
	}
	return request.WithContext(ctx), func() {
		frontend.access.Sessions().End(decision.SessionID, requestID)
		cancel(nil)
	}, true
}

func (frontend *Frontend) denyProtectedAccess(
	writer http.ResponseWriter,
	request *http.Request,
	policy routes.HTTPPolicy,
	reason access.DenialReason,
) {
	web.ApplyCORSHeaders(writer.Header(), request, policy)
	switch reason {
	case access.DenialReasonWebSocketOrigin, access.DenialReasonCrossOrigin:
		writeEdgeError(writer, edgeErrorOriginRejected)
	default:
		frontend.writeServiceError(writer, request, edgeErrorProtectedAccessRequired, privateAddressExplanation())
	}
}

func isSafeIncomingPath(value string) bool {
	if !strings.HasPrefix(value, pathSeparator) || strings.Contains(value, windowsPathSegment) {
		return false
	}
	for segment := range strings.SplitSeq(value, pathSeparator) {
		if segment == currentDirectory || segment == parentDirectory {
			return false
		}
	}
	return true
}

func isSpeedtest(request *http.Request) bool {
	return strings.HasPrefix(request.URL.Path, speedtestPath+pathSeparator)
}
