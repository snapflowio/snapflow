// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package registry

import (
	"net/http"
	"regexp"

	"github.com/distribution/reference"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

var repositoryPathPattern = regexp.MustCompile("^" + registryAPIPrefix + "/(.+)/(?:blobs|manifests)/")

func gateWrites(gate *registrystore.WriteGate, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !mutatesStorage(r.Method) {
			next.ServeHTTP(w, r)
			return
		}
		leave := gate.Enter(writtenRepository(r.URL.Path))
		answer := &statusRecorder{ResponseWriter: w}
		defer func() { leave(!answer.refused()) }()
		next.ServeHTTP(answer, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (recorder *statusRecorder) WriteHeader(status int) {
	if recorder.status == 0 {
		recorder.status = status
	}
	recorder.ResponseWriter.WriteHeader(status)
}

func (recorder *statusRecorder) Unwrap() http.ResponseWriter { return recorder.ResponseWriter }

func (recorder *statusRecorder) refused() bool {
	return recorder.status >= http.StatusMultipleChoices && recorder.status < http.StatusInternalServerError
}

func writtenRepository(path string) string {
	match := repositoryPathPattern.FindStringSubmatch(path)
	if match == nil {
		return ""
	}
	if _, err := reference.WithName(match[1]); err != nil {
		return ""
	}
	return match[1]
}

func mutatesStorage(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodPatch:
		return false
	default:
		return true
	}
}
