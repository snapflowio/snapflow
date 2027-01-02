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

package controlclient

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

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

func (c *Client) StreamLogs(ctx context.Context, epoch string, from uint64) (*LogStream, error) {
	query := url.Values{guest.LogsFromParameter: {strconv.FormatUint(from, 10)}}
	if epoch != "" {
		query.Set(guest.LogsEpochParameter, epoch)
	}
	response, err := c.openStream(ctx, guest.ProtocolPath(protocol.LogsStreamRoute)+"?"+query.Encode())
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
	if !errors.As(err, &problem) || problem.Code != protocol.GuestSessionInvalidCode {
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

type LogStream struct {
	body  io.ReadCloser
	lines *bufio.Scanner
	epoch string
}

func newLogStream(response *http.Response) *LogStream {
	lines := bufio.NewScanner(response.Body)
	lines.Buffer(nil, guestcontrol.MaximumEncodedLogRecordBytes)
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
