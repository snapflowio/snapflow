// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"bytes"
	"errors"
	"io"
	"log/slog"
	"os"
	"sync"
	"time"
)

const backgroundOutputGrace = time.Second

type capturedOutput struct {
	mu        sync.Mutex
	combined  bytes.Buffer
	stdout    bytes.Buffer
	stderr    bytes.Buffer
	truncated bool
	detached  bool
	copies    sync.WaitGroup
}

type streamWriter struct {
	output *capturedOutput
	stream *bytes.Buffer
}

func (o *capturedOutput) capture(stream *bytes.Buffer) (*os.File, error) {
	reader, writer, err := os.Pipe()
	if err != nil {
		return nil, err
	}
	o.copies.Go(func() {
		copied, copyErr := io.Copy(streamWriter{output: o, stream: stream}, reader)
		if err := errors.Join(copyErr, reader.Close()); err != nil {
			slog.Debug("Command output stream closed", "bytesCopied", copied, "error", err)
		}
	})
	return writer, nil
}

func (o *capturedOutput) detach() {
	drained := make(chan struct{})
	go func() {
		o.copies.Wait()
		close(drained)
	}()
	grace := time.NewTimer(backgroundOutputGrace)
	defer grace.Stop()
	select {
	case <-drained:
	case <-grace.C:
	}
	o.mu.Lock()
	defer o.mu.Unlock()
	o.detached = true
}

func (w streamWriter) Write(data []byte) (int, error) {
	w.output.mu.Lock()
	defer w.output.mu.Unlock()
	if w.output.detached {
		return len(data), nil
	}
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
