// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package contract

const (
	Host             = "127.0.0.1"
	Port             = 8080
	HealthRoute      = "/health"
	MetricsRoute     = "/metrics"
	MachineInfoRoute = "/machine-info"

	UpdateSocketName   = "update.sock"
	UpdatePrepareRoute = "/update/prepare"
	UpdateDrainRoute   = "/update/drain"
	UpdateStatusRoute  = "/update/status"

	GPURoute     = "/gpu"
	GPUCardRoute = "/gpu/card"

	UnixNetwork          = "unix"
	ContentTypeHeader    = "Content-Type"
	ContentTypeJSON      = "application/json"
	ContentTypeJSONLines = "application/x-ndjson"
)

type FailureResponse struct {
	Message string `json:"message"`
}

type PrepareUpdateRequest struct {
	GuestReference  string `json:"guestReference"`
	ControlProtocol int    `json:"controlProtocol"`
}

type GuestDownload struct {
	Number          int   `json:"number"`
	Count           int   `json:"count"`
	DownloadedBytes int64 `json:"downloadedBytes"`
	TotalBytes      int64 `json:"totalBytes"`
}

type PrepareUpdateEvent struct {
	Download *GuestDownload `json:"download,omitempty"`
	Prepared bool           `json:"prepared,omitempty"`
	Failure  string         `json:"failure,omitempty"`
}

type DrainedJobsResponse struct {
	Drained bool `json:"drained"`
}

type HealthResponse struct {
	Status  string `json:"status"`
	Version string `json:"version"`
}
