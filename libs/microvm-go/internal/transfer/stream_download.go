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

package transfer

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"hash"
	"io"
	"net/http"
	"strconv"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	headerRange        = "Range"
	headerIfMatch      = "If-Match"
	headerContentRange = "Content-Range"
	operationDownload  = "download object"
)

func (s *Streams) Download(ctx context.Context, source microvm.ObjectStreamSource, sink io.Writer) error {
	if err := source.Validate(); err != nil {
		return err
	}
	download := &streamDownload{streams: s, source: source, sink: sink, hash: sha256.New()}
	for !download.complete() {
		before := download.offset
		_, err := Retry(ctx, func() (struct{}, error) { return struct{}{}, download.resume(ctx) })
		if err != nil {
			return fmt.Errorf("%s: %w", operationDownload, err)
		}
		if download.offset == before && !download.complete() {
			return microvm.Errorf(microvm.CodeObjectCorrupt, operationDownload, "the object ended after %d of %d bytes", download.offset, source.SizeBytes)
		}
	}
	return download.verify()
}

type streamDownload struct {
	streams *Streams
	source  microvm.ObjectStreamSource
	sink    io.Writer
	hash    hash.Hash
	offset  int64
	etag    string
}

func (d *streamDownload) complete() bool {
	return d.etag != "" && d.offset >= d.source.SizeBytes
}

type sinkError struct{ error }

func (e sinkError) Unwrap() error { return e.error }

func (d *streamDownload) resume(ctx context.Context) (returnErr error) {
	header := http.Header{}
	if d.offset > 0 {
		header.Set(headerRange, "bytes="+strconv.FormatInt(d.offset, 10)+"-")
		header.Set(headerIfMatch, d.etag)
	}
	response, err := d.streams.do(ctx, http.MethodGet, d.source.URL, nil, header)
	if err != nil {
		return err
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(response.Body, "object response"))
	}()
	if err := d.accept(response); err != nil {
		return err
	}
	count, err := io.Copy(io.MultiWriter(sinkWriter{d.sink}, d.hash), io.LimitReader(response.Body, d.source.SizeBytes-d.offset))
	d.offset += count
	var sinkErr sinkError
	if errors.As(err, &sinkErr) {
		return reconnect.Permanent(sinkErr.error)
	}
	if err != nil && count == 0 {
		return fmt.Errorf("read object: %w", err)
	}
	return ctx.Err()
}

func (d *streamDownload) accept(response *http.Response) error {
	expected := http.StatusOK
	if d.offset > 0 {
		expected = http.StatusPartialContent
	}
	if response.StatusCode != expected {
		return ClassifyStatus(response, fmt.Errorf("object store returned %s", response.Status))
	}
	if d.offset > 0 {
		wanted := fmt.Sprintf("bytes %d-%d/%d", d.offset, d.source.SizeBytes-1, d.source.SizeBytes)
		if response.Header.Get(headerContentRange) != wanted {
			return reconnect.Permanent(errors.New("object store returned a different range"))
		}
		return nil
	}
	if response.ContentLength != d.source.SizeBytes {
		return reconnect.Permanent(microvm.Errorf(
			microvm.CodeObjectCorrupt, operationDownload, "the object has %d bytes, expected %d", response.ContentLength, d.source.SizeBytes,
		))
	}
	if d.etag = response.Header.Get(headerETag); d.etag == "" {
		return reconnect.Permanent(errors.New("object store returned no object identity"))
	}
	return nil
}

func (d *streamDownload) verify() error {
	if d.source.SHA256 == "" || hex.EncodeToString(d.hash.Sum(nil)) == d.source.SHA256 {
		return nil
	}
	return microvm.Errorf(microvm.CodeObjectCorrupt, operationDownload, "the object does not match its recorded checksum")
}

type sinkWriter struct{ io.Writer }

func (w sinkWriter) Write(content []byte) (int, error) {
	count, err := w.Writer.Write(content)
	if err != nil {
		return count, sinkError{err}
	}
	return count, nil
}
