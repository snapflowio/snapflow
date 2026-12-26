// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"net/http"
	"net/http/httptrace"
	"net/textproto"

	"github.com/snapflowio/edge/internal/access"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const noIndexRobotsTag = "noindex"

func applyResponsePolicy(header http.Header, request *http.Request, route routes.HTTP) {
	header.Set(web.CloudflareCacheControl, web.NoStore)
	if route.ManagesCORS() {
		web.ApplyCORSResponse(header, request, route.Policy)
	}
	confineGuestCookies(header, route.Policy)
	if route.Policy.NoIndex {
		header.Set(web.RobotsTag, noIndexRobotsTag)
	}
}

func confineGuestCookies(header http.Header, policy routes.HTTPPolicy) {
	web.ConfineUpstreamCookies(header, policy.AllowCookieDomain, access.CookiePrefix, previewWarningCookieName)
}

func withInformationalHeaderFilter(request *http.Request, route routes.HTTP) *http.Request {
	trace := &httptrace.ClientTrace{
		Got1xxResponse: func(code int, header textproto.MIMEHeader) error {
			if code == http.StatusSwitchingProtocols {
				return nil
			}
			if route.ManagesCORS() {
				web.StripAccessControlHeaders(http.Header(header))
			}
			confineGuestCookies(http.Header(header), route.Policy)
			return nil
		},
	}
	return request.WithContext(httptrace.WithClientTrace(request.Context(), trace))
}

func selectTokenProtocol(response *http.Response, tokenProtocol string) {
	if tokenProtocol != "" && response.StatusCode == http.StatusSwitchingProtocols &&
		response.Header.Get(access.WebSocketProtocolHeader) == "" {
		response.Header.Set(access.WebSocketProtocolHeader, tokenProtocol)
	}
}
