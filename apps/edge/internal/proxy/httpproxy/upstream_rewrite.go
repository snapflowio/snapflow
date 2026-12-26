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
	"net/url"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const (
	requestIDHeader         = "X-Request-ID"
	platformRequestIDHeader = "X-Snapflow-Request-ID"
	platformHeaderPrefix    = "X-Snapflow-"
	forwardedHeaderPrefix   = "X-Forwarded-"
)

func untrustedForwardingHeaders() []string {
	return []string{
		web.Forwarded,
		web.RealIP,
		web.CloudflareClientIP,
		web.CloudflareClientIPv6,
		web.TrueClientIP,
	}
}

func rewriteUpstreamRequest(
	out *http.Request,
	in *http.Request,
	route routes.HTTP,
	metadata requestMetadata,
) {
	originalHost := in.Host
	out.URL.Scheme = web.SchemeHTTP
	out.URL.Host = route.PublicHost
	out.URL.RawQuery = in.URL.RawQuery
	out.Host = originalHost
	for header := range out.Header {
		canonical := http.CanonicalHeaderKey(header)
		if strings.HasPrefix(canonical, platformHeaderPrefix) || strings.HasPrefix(canonical, forwardedHeaderPrefix) {
			out.Header.Del(header)
		}
	}
	for _, header := range untrustedForwardingHeaders() {
		out.Header.Del(header)
	}
	requestID := normalizedRequestID(in.Header.Get(requestIDHeader))
	out.Header.Set(requestIDHeader, requestID)
	out.Header.Set(platformRequestIDHeader, requestID)
	clientIP := metadata.source.Addr().String()
	if metadata.source.Addr().IsValid() {
		out.Header.Set(
			web.Forwarded,
			fmt.Sprintf(
				"for=%q;proto=%s;host=%q",
				forwardedFor(clientIP),
				metadata.scheme,
				originalHost,
			),
		)
		out.Header.Set(web.ForwardedFor, clientIP)
		out.Header.Set(web.RealIP, clientIP)
	}
	out.Header.Set(web.ForwardedHost, originalHost)
	out.Header.Set(web.ForwardedProto, metadata.scheme)
	out.Header.Set(web.ForwardedPort, forwardedPort(metadata.scheme))
	if route.Policy.StripPath {
		stripPath(out.URL, route.Policy.Path)
		out.Header.Set(web.ForwardedPrefix, route.Policy.Path)
	}
	if prefix := route.Policy.UpstreamPathPrefix; prefix != "" {
		prependPath(out.URL, prefix)
	}
	if len(route.Policy.BasicAuth) > 0 {
		out.Header.Del(web.Authorization)
	}
}

func prependPath(target *url.URL, prefix string) {
	if target.RawPath != "" {
		target.RawPath = (&url.URL{Path: prefix}).EscapedPath() + target.RawPath
	}
	target.Path = prefix + target.Path
}

func normalizedRequestID(value string) string {
	parsed, err := uuid.Parse(strings.TrimSpace(value))
	if err == nil {
		return parsed.String()
	}
	return uuid.NewString()
}

func forwardedFor(value string) string {
	if strings.Contains(value, ":") {
		return "[" + value + "]"
	}
	return value
}

func forwardedPort(scheme string) string {
	if scheme == web.SchemeHTTPS {
		return strconv.Itoa(defaultHTTPSPort)
	}
	return strconv.Itoa(defaultHTTPPort)
}

func stripPath(target *url.URL, prefix string) {
	if strings.HasPrefix(target.RawPath, prefix) {
		target.RawPath = withoutPathPrefix(target.RawPath, prefix)
	} else {
		target.RawPath = ""
	}
	target.Path = withoutPathPrefix(target.Path, prefix)
}

func withoutPathPrefix(path, prefix string) string {
	return pathSeparator + strings.TrimPrefix(strings.TrimPrefix(path, prefix), pathSeparator)
}
