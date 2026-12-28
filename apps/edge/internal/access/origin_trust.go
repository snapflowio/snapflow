// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package access

import (
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/web"
)

const (
	hostLabelSeparator = "."
	ownerIDSeparator   = "-"
	originSeparator    = "://"
)

const (
	toolboxExposureName  = "toolbox"
	logsExposureName     = "logs"
	terminalExposureName = "terminal"
	desktopExposureName  = "desktop"
	sshExposureName      = "ssh"
)

func isSystemExposure(name string) bool {
	switch name {
	case toolboxExposureName, logsExposureName, terminalExposureName, desktopExposureName, sshExposureName:
		return true
	default:
		return false
	}
}

func trustedOrigin(request *http.Request, route routes.HTTP) func(*url.URL) bool {
	return func(origin *url.URL) bool {
		if slices.Contains(route.Policy.AllowedOrigins, origin.Scheme+originSeparator+origin.Host) {
			return true
		}
		return origin.Scheme == web.SchemeHTTPS &&
			!isSystemExposure(route.ExposureName) &&
			sameExposureOwnerHost(origin.Hostname(), routes.NormalizeHost(request.Host), route.ExposureOwnerID())
	}
}

func sameExposureOwnerHost(originHost, requestHost string, ownerID uuid.UUID) bool {
	if ownerID == uuid.Nil {
		return false
	}
	originLabel, originParent, originFound := strings.Cut(strings.ToLower(originHost), hostLabelSeparator)
	requestLabel, requestParent, requestFound := strings.Cut(strings.ToLower(requestHost), hostLabelSeparator)
	suffix := ownerIDSeparator + ownerID.String()
	return originFound && requestFound && originParent == requestParent &&
		strings.HasSuffix(originLabel, suffix) && strings.HasSuffix(requestLabel, suffix)
}
