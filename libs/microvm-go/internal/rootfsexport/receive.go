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

package rootfsexport

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"time"

	"github.com/snapflowio/microvm-go/internal/stallwatch"
)

var (
	ErrArchiveTooLarge = errors.New("root filesystem export exceeded its size limit")
	ErrExportFailed    = errors.New("root filesystem export failed in the guest")
)

func Receive(ctx context.Context, conn net.Conn, destination io.Writer, limit int64) error {
	ctx, watchdog := stallwatch.Watch(ctx, stallwatch.Window)
	defer watchdog.Stop()
	stop := context.AfterFunc(ctx, func() {
		if err := conn.SetDeadline(time.Now()); err != nil {
			slog.WarnContext(ctx, "could not interrupt the cancelled root filesystem export", "error", err)
		}
	})
	defer stop()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, (&url.URL{Scheme: "http", Host: requestHost, Path: Path}).String(), nil)
	if err != nil {
		return fmt.Errorf("create root filesystem export request: %w", err)
	}
	if err := request.Write(conn); err != nil {
		return exportError(ctx, fmt.Errorf("send root filesystem export request: %w", err))
	}
	response, err := http.ReadResponse(bufio.NewReader(watchdog.Reader(conn)), request)
	if err != nil {
		return exportError(ctx, fmt.Errorf("read root filesystem export response: %w", err))
	}
	copyErr := receiveBody(response, destination, limit)
	if err := errors.Join(copyErr, response.Body.Close()); err != nil {
		return exportError(ctx, err)
	}
	return nil
}

func receiveBody(response *http.Response, destination io.Writer, limit int64) error {
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("%w: guest answered %s", ErrExportFailed, response.Status)
	}
	written, err := io.Copy(destination, io.LimitReader(response.Body, limit+1))
	if err != nil {
		return fmt.Errorf("receive root filesystem export: %w", err)
	}
	if written > limit {
		return fmt.Errorf("%w of %d bytes", ErrArchiveTooLarge, limit)
	}
	if status := response.Trailer.Get(StatusTrailer); status != StatusComplete {
		return fmt.Errorf("%w: %s", ErrExportFailed, status)
	}
	return nil
}

func exportError(ctx context.Context, err error) error {
	if cause := context.Cause(ctx); cause != nil {
		return errors.Join(cause, err)
	}
	return err
}
