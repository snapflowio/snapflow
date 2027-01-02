// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package guestcontrol

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const (
	logCursorBits                = 64
	MaximumEncodedLogRecordBytes = 2 * guest.MaximumLogRecordBytes
)

type LogReader interface {
	ReadLogs(ctx context.Context, from uint64, follow bool, emit func([]guest.LogRecord) error) error
}

type logHandler struct {
	reader LogReader
}

func (h logHandler) serve(c *echo.Context) error {
	if h.reader == nil {
		return workloadControlUnavailable(c)
	}
	from, err := parseLogCursor(c.QueryParam(guest.LogsFromParameter))
	if err != nil {
		return writeProblem(c, http.StatusBadRequest, "LOG_CURSOR_INVALID", "Log cursor is invalid", false, nil)
	}
	epoch, err := readGuestBootID()
	if err != nil {
		return internalError(err)
	}
	if requested := c.QueryParam(guest.LogsEpochParameter); requested != "" && requested != epoch {
		from = 0
	}
	follow := c.QueryParam(guest.LogsFollowParameter) != guest.LogsFollowDisabled
	return h.stream(c, epoch, from, follow)
}

func (h logHandler) stream(c *echo.Context, epoch string, from uint64, follow bool) error {
	response := c.Response()
	response.Header().Set(protocol.ContentTypeHeader, guest.LogsContentType)
	response.Header().Set(guest.LogsEpochHeader, epoch)
	response.WriteHeader(http.StatusOK)
	controller := http.NewResponseController(response)
	if err := controller.Flush(); err != nil {
		return fmt.Errorf("flush log stream headers: %w", err)
	}
	encoder := json.NewEncoder(response)
	return h.reader.ReadLogs(c.Request().Context(), from, follow, func(records []guest.LogRecord) error {
		for _, record := range records {
			if err := encoder.Encode(record); err != nil {
				return fmt.Errorf("write log record: %w", err)
			}
		}
		return controller.Flush()
	})
}

func parseLogCursor(value string) (uint64, error) {
	if value == "" {
		return 0, nil
	}
	return strconv.ParseUint(value, 10, logCursorBits)
}
