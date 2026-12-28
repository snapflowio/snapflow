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

	"github.com/snapflowio/edge/internal/routes"
)

const maximumRedirectSteps = 1 << 20

func redirectMatchLimit(original string, redirects []routes.HTTPRedirect) int {
	totalCost := 0
	for _, redirect := range redirects {
		totalCost += redirect.Cost
	}
	return maximumRedirectSteps / (len(original) * totalCost)
}

func redirectTarget(request *http.Request, scheme string, redirects []routes.HTTPRedirect) (string, bool, error) {
	original := scheme + "://" + request.Host + request.URL.RequestURI()
	matchLimit := redirectMatchLimit(original, redirects)
	if matchLimit == 0 {
		return "", false, nil
	}
	for _, redirect := range redirects {
		target := redirect.Replace(original, matchLimit)
		if target == original {
			continue
		}
		location, err := url.Parse(target)
		if err != nil {
			return "", false, fmt.Errorf("parse redirect target: %w", err)
		}
		return location.String(), redirect.Permanent, nil
	}
	return "", false, nil
}

func redirectStatus(method string, permanent bool) int {
	preservesMethod := method != http.MethodGet
	switch {
	case permanent && preservesMethod:
		return http.StatusPermanentRedirect
	case permanent:
		return http.StatusMovedPermanently
	case preservesMethod:
		return http.StatusTemporaryRedirect
	default:
		return http.StatusFound
	}
}

func (frontend *Frontend) serveRedirect(
	writer http.ResponseWriter,
	request *http.Request,
	route routes.HTTP,
	scheme string,
) bool {
	if len(route.Policy.Redirects) == 0 {
		return false
	}
	target, permanent, err := redirectTarget(request, scheme, route.Policy.Redirects)
	if err != nil {
		frontend.logger.Debug("edge HTTP redirect failed", "backend_id", route.BackendID, "error", err)
		writeEdgeError(writer, edgeErrorRedirectInvalid)
		return true
	}
	if target == "" {
		return false
	}
	writer.Header().Set(locationHeader, target)
	writer.WriteHeader(redirectStatus(request.Method, permanent))
	return true
}
