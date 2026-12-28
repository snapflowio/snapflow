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

package fsmaintenance

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

var ErrOperationFailed = errors.New("filesystem maintenance failed in the utility VM")

type Request struct {
	Operation Operation
	Header    http.Header
	Body      io.Reader
}

func Run(ctx context.Context, logger *slog.Logger, conn net.Conn, request Request) (Result, error) {
	ctx, watchdog := stallwatch.Watch(ctx, stallwatch.Window)
	defer watchdog.Stop()
	if request.Body != nil {
		request.Body = watchdog.Reader(request.Body)
	}
	stop := context.AfterFunc(ctx, func() {
		if err := conn.SetDeadline(time.Now()); err != nil {
			logger.WarnContext(ctx, "could not interrupt the cancelled filesystem maintenance", "error", err)
		}
	})
	defer stop()
	outgoing, err := newRequest(ctx, request)
	if err != nil {
		return Result{}, err
	}
	written := make(chan error, 1)
	go func() {
		err := outgoing.Write(conn)
		if err != nil {
			err = errors.Join(err, conn.Close())
		}
		written <- err
	}()
	result, readErr := readResult(conn, outgoing, watchdog)
	closeErr := conn.Close()
	if errors.Is(closeErr, net.ErrClosed) {
		closeErr = nil
	}
	writeErr := <-written
	if readErr != nil {
		return Result{}, maintenanceError(ctx, errors.Join(readErr, writeErr, closeErr))
	}
	if result.Error != "" {
		return result, errors.Join(fmt.Errorf("%w: %s", ErrOperationFailed, describe(result)), writeErr, closeErr)
	}
	if writeErr != nil {
		return Result{}, maintenanceError(ctx, fmt.Errorf("send the filesystem maintenance input: %w", writeErr))
	}
	if closeErr != nil {
		return Result{}, fmt.Errorf("close the filesystem maintenance connection: %w", closeErr)
	}
	return result, nil
}

func newRequest(ctx context.Context, request Request) (*http.Request, error) {
	if !request.Operation.Valid() {
		return nil, fmt.Errorf("unsupported filesystem maintenance operation %q", request.Operation)
	}
	target := (&url.URL{Scheme: "http", Host: requestHost, Path: pathPrefix + string(request.Operation)}).String()
	body := request.Body
	if body == nil {
		body = http.NoBody
	}
	outgoing, err := http.NewRequestWithContext(ctx, http.MethodPost, target, body)
	if err != nil {
		return nil, fmt.Errorf("create filesystem maintenance request: %w", err)
	}
	for name, values := range request.Header {
		for _, value := range values {
			outgoing.Header.Add(name, value)
		}
	}
	return outgoing, nil
}

func readResult(conn net.Conn, outgoing *http.Request, watchdog *stallwatch.Watchdog) (result Result, returnErr error) {
	response, err := http.ReadResponse(bufio.NewReader(conn), outgoing)
	if err != nil {
		return Result{}, fmt.Errorf("read filesystem maintenance response: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, response.Body.Close())
	}()
	body := watchdog.Reader(io.LimitReader(response.Body, maximumResultBytes))
	if response.StatusCode != http.StatusOK {
		detail, readErr := io.ReadAll(body)
		return Result{}, errors.Join(
			fmt.Errorf("%w: guest answered %s: %s", ErrOperationFailed, response.Status, guestlog.Line(strings.TrimSpace(string(detail)), MaximumOutputBytes)),
			readErr,
		)
	}
	if err := json.NewDecoder(body).Decode(&result); err != nil {
		return Result{}, fmt.Errorf("decode filesystem maintenance result: %w", err)
	}
	return result, nil
}

func describe(result Result) string {
	message := guestlog.Line(result.Error, MaximumOutputBytes)
	if output := guestlog.Text(strings.TrimSpace(result.Output), MaximumOutputBytes); output != "" {
		message += ": " + output
	}
	return message
}

func maintenanceError(ctx context.Context, err error) error {
	if cause := context.Cause(ctx); cause != nil {
		return errors.Join(cause, err)
	}
	return err
}
