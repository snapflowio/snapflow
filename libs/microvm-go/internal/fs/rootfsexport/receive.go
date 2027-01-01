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
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/klauspost/compress/zstd"
	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const (
	decoderConcurrency = 1
	decoderMaxMemory   = 64 << 20
	contentSlackBytes  = 1 << 20
	statusTrailerBytes = 4 << 10
)

var (
	ErrArchiveTooLarge = errors.New("root filesystem export exceeded its size limit")
	ErrExportFailed    = errors.New("root filesystem export failed in the guest")
)

type Archive struct {
	CompressedSHA256   [sha256.Size]byte
	UncompressedSHA256 [sha256.Size]byte
	CompressedBytes    int64
}

type DiskBudget func(contentBytes int64) (compressedLimit int64, err error)

func Receive(ctx context.Context, logger *slog.Logger, conn net.Conn, destination io.Writer, budget DiskBudget) (Archive, error) {
	ctx, watchdog := stallwatch.Watch(ctx, stallwatch.Window)
	defer watchdog.Stop()
	stop := context.AfterFunc(ctx, func() {
		if err := conn.SetDeadline(time.Now()); err != nil {
			logger.WarnContext(ctx, "could not interrupt the cancelled root filesystem export", "error", err)
		}
	})
	defer stop()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, (&url.URL{Scheme: "http", Host: requestHost, Path: Path}).String(), nil)
	if err != nil {
		return Archive{}, fmt.Errorf("create root filesystem export request: %w", err)
	}
	if err := request.Write(conn); err != nil {
		return Archive{}, exportError(ctx, fmt.Errorf("send root filesystem export request: %w", err))
	}
	response, err := http.ReadResponse(bufio.NewReader(watchdog.Reader(conn)), request)
	if err != nil {
		return Archive{}, exportError(ctx, fmt.Errorf("read root filesystem export response: %w", err))
	}
	archive, copyErr := receiveBody(response, destination, budget)
	if err := errors.Join(copyErr, response.Body.Close()); err != nil {
		return Archive{}, exportError(ctx, err)
	}
	return archive, nil
}

func receiveBody(response *http.Response, destination io.Writer, budget DiskBudget) (Archive, error) {
	if response.StatusCode != http.StatusOK {
		return Archive{}, rejection(response)
	}
	contentBytes, err := strconv.ParseInt(response.Header.Get(ContentBytesHeader), 10, 64)
	if err != nil || contentBytes <= 0 {
		return Archive{}, fmt.Errorf("%w: the guest did not report the archive size", ErrExportFailed)
	}
	limit, err := budget(contentBytes)
	if err != nil {
		return Archive{}, err
	}
	compressedHash, uncompressedHash := sha256.New(), sha256.New()
	compressed := &io.LimitedReader{R: response.Body, N: limit + 1}
	stream := io.TeeReader(compressed, io.MultiWriter(destination, compressedHash))
	decoder, err := zstd.NewReader(stream, zstd.WithDecoderConcurrency(decoderConcurrency), zstd.WithDecoderMaxMemory(decoderMaxMemory))
	if err != nil {
		return Archive{}, fmt.Errorf("open the root filesystem export stream: %w", err)
	}
	defer decoder.Close()
	contentLimit := contentBytes + contentSlackBytes
	uncompressed, err := io.Copy(uncompressedHash, io.LimitReader(decoder, contentLimit+1))
	if err != nil {
		return Archive{}, fmt.Errorf("receive root filesystem export: %w", err)
	}
	if uncompressed > contentLimit {
		return Archive{}, fmt.Errorf("%w: the archive expands beyond the %d bytes the guest reported", ErrArchiveTooLarge, contentBytes)
	}
	if _, err := io.Copy(io.Discard, stream); err != nil {
		return Archive{}, fmt.Errorf("receive root filesystem export: %w", err)
	}
	received := limit + 1 - compressed.N
	if received > limit {
		return Archive{}, fmt.Errorf("%w of %d bytes", ErrArchiveTooLarge, limit)
	}
	if status := response.Trailer.Get(StatusTrailer); status != StatusComplete {
		return Archive{}, fmt.Errorf("%w: %s", ErrExportFailed, guestlog.Line(status, statusTrailerBytes))
	}
	archive := Archive{CompressedBytes: received}
	compressedHash.Sum(archive.CompressedSHA256[:0])
	uncompressedHash.Sum(archive.UncompressedSHA256[:0])
	return archive, nil
}

func rejection(response *http.Response) error {
	reason, err := io.ReadAll(io.LimitReader(response.Body, statusTrailerBytes))
	if err != nil {
		return fmt.Errorf("%w: guest answered %s: %w", ErrExportFailed, response.Status, err)
	}
	return fmt.Errorf("%w: guest answered %s: %s", ErrExportFailed, response.Status, guestlog.Line(string(reason), statusTrailerBytes))
}

func exportError(ctx context.Context, err error) error {
	if cause := context.Cause(ctx); cause != nil {
		return errors.Join(cause, err)
	}
	return err
}
