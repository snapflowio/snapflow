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

	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const (
	maintenanceContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
	maintenanceErrorCode             = "service_in_maintenance"
	maintenanceRetryAfterSeconds     = 300
)

const maintenancePage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Down for maintenance</title><style>
:root{color-scheme:dark}body{font:16px system-ui,sans-serif;background:#0a0a0a;color:#fff;margin:0;min-height:100vh;display:grid;place-items:center}
main{max-width:38rem;margin:1rem;padding:clamp(1.25rem,6vw,2.5rem);overflow-wrap:anywhere;border:1px solid #333;border-radius:12px;background:#171717}h1{margin-top:0}p{line-height:1.6;color:#ddd}
</style></head><body><main><h1>Down for maintenance</h1><p>This site is being worked on and will be back soon.</p></main></body></html>`

func (frontend *Frontend) serveMaintenancePage(
	writer http.ResponseWriter,
	request *http.Request,
	page routes.MaintenancePage,
) {
	if !frontend.admitUnrouted(writer, request) {
		return
	}
	if page.Stopped {
		frontend.writeServiceError(writer, request, edgeErrorServiceStopped, serviceStoppedExplanation())
		return
	}
	var body string
	if page.HTMLDigest != "" {
		body = frontend.maintenance.HTML(request.Context(), page.ServiceID, page.HTMLDigest)
	}
	if body == "" {
		body = maintenancePage
		writer.Header().Set(web.ContentSecurityPolicy, maintenanceContentSecurityPolicy)
	}
	writer.Header().Set(web.CacheControl, web.NoStore)
	writer.Header().Set(web.CloudflareCacheControl, web.NoStore)
	writer.Header().Set(web.ContentType, htmlContentType)
	writer.Header().Set(web.ContentTypeOptions, noSniffContentTypeOptions)
	writer.Header().Set(retryAfterHeader, strconv.Itoa(maintenanceRetryAfterSeconds))
	writer.Header().Set(edgeErrorHeader, maintenanceErrorCode)
	writer.WriteHeader(http.StatusServiceUnavailable)
	if request.Method == http.MethodHead {
		return
	}
	if _, err := io.WriteString(writer, body); err != nil {
		frontend.logger.Debug("write maintenance page", "error", err)
	}
}
