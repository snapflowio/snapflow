// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package common

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"os"
	"strconv"
	"sync"
)

const (
	MaxCapturedOutputBytes = 16 << 20
	OutputTruncatedHeader  = "X-Snapflow-Output-Truncated"
)

type capturedOutput struct {
	mu        sync.Mutex
	combined  bytes.Buffer
	stdout    bytes.Buffer
	stderr    bytes.Buffer
	truncated bool
}

type streamWriter struct {
	output *capturedOutput
	stream *bytes.Buffer
}

func (o *capturedOutput) writer(stream *bytes.Buffer) streamWriter {
	return streamWriter{output: o, stream: stream}
}

func (w streamWriter) Write(data []byte) (int, error) {
	w.output.mu.Lock()
	defer w.output.mu.Unlock()
	kept := data
	if room := max(MaxCapturedOutputBytes-w.output.combined.Len(), 0); len(kept) > room {
		kept = kept[:room]
		w.output.truncated = true
	}
	if _, err := w.stream.Write(kept); err != nil {
		return 0, err
	}
	if _, err := w.output.combined.Write(kept); err != nil {
		return 0, err
	}
	return len(data), nil
}

func ReadTail(path string, limit int64) (content []byte, truncated bool, err error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, false, err
	}
	defer func() {
		err = errors.Join(err, file.Close())
	}()
	info, err := file.Stat()
	if err != nil {
		return nil, false, err
	}
	offset := max(info.Size()-limit, 0)
	content, err = io.ReadAll(io.NewSectionReader(file, offset, limit))
	return content, offset > 0, err
}

func MarkTruncated(header http.Header, truncated bool) {
	if truncated {
		header.Set(OutputTruncatedHeader, strconv.FormatBool(truncated))
	}
}
