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
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	logCursorBits                = 64
	maximumEncodedLogRecordBytes = 2 * guest.MaximumLogRecordBytes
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
	response.Header().Set(contentTypeHeader, guest.LogsContentType)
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

type LogStream struct {
	body  io.ReadCloser
	lines *bufio.Scanner
	epoch string
}

func newLogStream(response *http.Response) *LogStream {
	lines := bufio.NewScanner(response.Body)
	lines.Buffer(nil, maximumEncodedLogRecordBytes)
	return &LogStream{body: response.Body, lines: lines, epoch: response.Header.Get(guest.LogsEpochHeader)}
}

func (s *LogStream) Epoch() string {
	return s.epoch
}

func (s *LogStream) Next() (guest.LogRecord, error) {
	if !s.lines.Scan() {
		if err := s.lines.Err(); err != nil {
			return guest.LogRecord{}, fmt.Errorf("read log record: %w", err)
		}
		return guest.LogRecord{}, io.EOF
	}
	var record guest.LogRecord
	if err := json.Unmarshal(s.lines.Bytes(), &record); err != nil {
		return guest.LogRecord{}, fmt.Errorf("decode log record: %w", err)
	}
	if err := record.Validate(); err != nil {
		return guest.LogRecord{}, fmt.Errorf("the guest sent an invalid log record: %w", err)
	}
	record.Time = record.Time.UTC()
	return record, nil
}

func (s *LogStream) Close() error {
	return s.body.Close()
}

func (c *Client) StreamLogs(ctx context.Context, epoch string, from uint64) (*LogStream, error) {
	query := url.Values{guest.LogsFromParameter: {strconv.FormatUint(from, 10)}}
	if epoch != "" {
		query.Set(guest.LogsEpochParameter, epoch)
	}
	response, err := c.openStream(ctx, guest.ProtocolPath(LogsStreamRoute)+"?"+query.Encode())
	if err != nil {
		return nil, err
	}
	return newLogStream(response), nil
}

func (c *Client) openStream(ctx context.Context, path string) (*http.Response, error) {
	session, err := c.ensureSession(ctx)
	if err != nil {
		return nil, err
	}
	response, err := c.getStream(ctx, path, session.GuestSessionID)
	var problem *guest.ControlProblem
	if !errors.As(err, &problem) || problem.Code != GuestSessionInvalidCode {
		return response, err
	}
	c.dropSession(session.GuestSessionID)
	if session, err = c.ensureSession(ctx); err != nil {
		return nil, err
	}
	return c.getStream(ctx, path, session.GuestSessionID)
}

func (c *Client) getStream(ctx context.Context, path, guestSessionID string) (*http.Response, error) {
	request, err := c.newRequest(ctx, http.MethodGet, path, nil, guestSessionID)
	if err != nil {
		return nil, err
	}
	response, err := c.lifecycleHTTP.Do(request)
	if err != nil {
		return nil, fmt.Errorf("send instance control request %s: %w", path, err)
	}
	if response.StatusCode == http.StatusOK {
		return response, nil
	}
	data, err := readControlResponse(response, path)
	if err != nil {
		return nil, err
	}
	return nil, controlProblem(data, path, response.StatusCode)
}
