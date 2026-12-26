// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const (
	serviceErrorContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors *"
	plainTextContentType              = "text/plain; charset=utf-8"
	serviceErrorText                  = "%s\n\n%s\n%s\n"
)

const serviceErrorPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>%[1]s</title><style>
:root{color-scheme:dark}body{font:16px system-ui,sans-serif;background:#0a0a0a;color:#fff;margin:0;min-height:100vh;display:grid;place-items:center}
main{max-width:38rem;margin:1rem;padding:clamp(1.25rem,6vw,2.5rem);overflow-wrap:anywhere;border:1px solid #333;border-radius:12px;background:#171717}h1{margin-top:0}p{line-height:1.6;color:#ddd}
</style></head><body><main><h1>%[1]s</h1><p>%[2]s</p><p>%[3]s</p></main></body></html>`

type serviceErrorExplanation struct {
	title string
	cause string
	check string
}

func hostNotRunningExplanation() serviceErrorExplanation {
	return serviceErrorExplanation{
		title: "Nothing is running here right now",
		cause: "No running app uses this address.",
		check: "If this is your app, check that it is deployed and started, that its machine is online, and that this domain is added to it.",
	}
}

func serviceStoppedExplanation() serviceErrorExplanation {
	return serviceErrorExplanation{
		title: "The app at this path is not running",
		cause: "This path belongs to an app that is stopped or not deployed.",
		check: "If this is your app, check that it is deployed and started, and that its machine is online.",
	}
}

func privateAddressExplanation() serviceErrorExplanation {
	return serviceErrorExplanation{
		title: "This address is private",
		cause: "You need a link to open it. Each link works once and ends after a minute, so this link may be used or expired.",
		check: "Ask the person who shared it for a new link, or open it again from your Snapflow dashboard.",
	}
}

func explainServiceError(failure edgeError, port uint16) (serviceErrorExplanation, bool) {
	switch failure {
	case edgeErrorTargetUnavailable:
		return serviceErrorExplanation{
			title: "The app is not accepting connections",
			cause: fmt.Sprintf("Snapflow could not connect to this app on port %d.", port),
			check: fmt.Sprintf("Check that the app is running and listens on 0.0.0.0:%d, not on localhost or another port.", port),
		}, true
	case edgeErrorTargetCapacity:
		return serviceErrorExplanation{
			title: "The app has too many open connections",
			cause: fmt.Sprintf("The machine of this app cannot open another connection to port %d right now.", port),
			check: "Try again in a moment. If it keeps happening, add replicas.",
		}, true
	case edgeErrorNoReadyBackend:
		return serviceErrorExplanation{
			title: "The app is not running right now",
			cause: fmt.Sprintf("No replica of this app can be reached on port %d.", port),
			check: fmt.Sprintf("Check that the app is deployed and started, that its machine is online, and that the app listens on 0.0.0.0:%d.", port),
		}, true
	case edgeErrorUpstreamUnavailable:
		return serviceErrorExplanation{
			title: "The app did not answer",
			cause: fmt.Sprintf("The connection to this app on port %d ended before it sent a valid response.", port),
			check: fmt.Sprintf("Check the app logs for a crash or a timeout, and that the app speaks HTTP on 0.0.0.0:%d.", port),
		}, true
	default:
		return serviceErrorExplanation{}, false
	}
}

func (frontend *Frontend) writeRouteError(
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
	failure edgeError,
) {
	explanation, explained := explainServiceError(failure, route.TargetPort)
	if route.ServiceID == uuid.Nil || !explained {
		writeEdgeError(writer, failure)
		return
	}
	frontend.writeServiceError(writer, request, failure, explanation)
}

func (frontend *Frontend) writeServiceError(
	writer http.ResponseWriter,
	request *http.Request,
	failure edgeError,
	explanation serviceErrorExplanation,
) {
	contentType, format := plainTextContentType, serviceErrorText
	if strings.Contains(strings.ToLower(request.Header.Get(web.Accept)), htmlMediaType) {
		contentType, format = htmlContentType, serviceErrorPage
		writer.Header().Set(web.ContentSecurityPolicy, serviceErrorContentSecurityPolicy)
	}
	descriptor := failure.descriptor()
	descriptor.setHeaders(writer.Header())
	writer.Header().Set(web.CacheControl, web.NoStore)
	writer.Header().Set(web.CloudflareCacheControl, web.NoStore)
	writer.Header().Set(web.ContentType, contentType)
	writer.Header().Set(web.ContentTypeOptions, noSniffContentTypeOptions)
	writer.WriteHeader(descriptor.statusCode)
	if request.Method == http.MethodHead {
		return
	}
	if _, err := fmt.Fprintf(writer, format, explanation.title, explanation.cause, explanation.check); err != nil {
		frontend.logger.Debug("write service error response", "error", err)
	}
}
