// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"net/http"
	"time"

	"github.com/google/uuid"
)

type responseRecorder interface {
	RecordResponse(serviceID uuid.UUID, statusCode int)
	RecordServed(serviceID uuid.UUID, statusCode int, latency time.Duration)
}

type observedResponse struct {
	http.ResponseWriter
	startedAt  time.Time
	serviceID  uuid.UUID
	statusCode int
	latency    time.Duration
	served     bool
}

func (response *observedResponse) WriteHeader(statusCode int) {
	if finalStatus(statusCode) && response.statusCode == 0 {
		response.statusCode = statusCode
	}
	response.ResponseWriter.WriteHeader(statusCode)
}

func finalStatus(statusCode int) bool {
	return statusCode >= http.StatusOK
}

func (response *observedResponse) Write(payload []byte) (int, error) {
	if response.statusCode == 0 {
		response.statusCode = http.StatusOK
	}
	return response.ResponseWriter.Write(payload)
}

func (response *observedResponse) Unwrap() http.ResponseWriter {
	return response.ResponseWriter
}

func (response *observedResponse) observeUpstream(statusCode int) {
	response.statusCode = statusCode
	response.latency = time.Since(response.startedAt)
	response.served = true
}

func (response *observedResponse) record(recorder responseRecorder) {
	switch {
	case response.serviceID == uuid.Nil || response.statusCode == 0:
	case response.served:
		recorder.RecordServed(response.serviceID, response.statusCode, response.latency)
	default:
		recorder.RecordResponse(response.serviceID, response.statusCode)
	}
}
