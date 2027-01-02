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

package protocol

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sync"

	"github.com/snapflowio/microvm-go"
)

type frameKind byte

const (
	FrameRequest frameKind = iota + 1
	FrameInput
	FrameInputEnd
	FrameOutput
	FrameErrorOutput
	FrameResult
)

const (
	frameHeaderBytes      = 5
	MaxFrameDataBytes     = 64 * 1024
	maxFrameDocumentBytes = 8 << 20
)

type frameWriter struct {
	mu     sync.Mutex
	sink   io.Writer
	flush  func() error
	buffer []byte
}

func NewFrameWriter(sink io.Writer, flush func() error) *frameWriter {
	return &frameWriter{sink: sink, flush: flush, buffer: make([]byte, 0, frameHeaderBytes+MaxFrameDataBytes)}
}

func (w *frameWriter) Write(kind frameKind, payload []byte) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.buffer = append(w.buffer[:0], byte(kind))
	w.buffer = binary.BigEndian.AppendUint32(w.buffer, uint32(len(payload)))
	w.buffer = append(w.buffer, payload...)
	if _, err := w.sink.Write(w.buffer); err != nil {
		return fmt.Errorf("write stream frame: %w", err)
	}
	if err := w.flush(); err != nil {
		return fmt.Errorf("flush stream frame: %w", err)
	}
	return nil
}

func (w *frameWriter) Document(kind frameKind, value any) error {
	payload, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode stream frame: %w", err)
	}
	if len(payload) > maxFrameDocumentBytes {
		return fmt.Errorf("stream document exceeds %d bytes", maxFrameDocumentBytes)
	}
	return w.Write(kind, payload)
}

func (w *frameWriter) Data(kind frameKind) io.Writer {
	return frameDataWriter{frames: w, kind: kind}
}

type frameDataWriter struct {
	frames *frameWriter
	kind   frameKind
}

func (w frameDataWriter) Write(content []byte) (int, error) {
	written := 0
	for len(content) > 0 {
		chunk := content[:min(len(content), MaxFrameDataBytes)]
		if err := w.frames.Write(w.kind, chunk); err != nil {
			return written, err
		}
		written += len(chunk)
		content = content[len(chunk):]
	}
	return written, nil
}

type FrameReader struct {
	source io.Reader
	buffer []byte
}

func NewFrameReader(source io.Reader) *FrameReader {
	return &FrameReader{source: source, buffer: make([]byte, MaxFrameDataBytes)}
}

func (r *FrameReader) Next() (frameKind, []byte, error) {
	var header [frameHeaderBytes]byte
	if _, err := io.ReadFull(r.source, header[:]); err != nil {
		if errors.Is(err, io.EOF) {
			err = io.ErrUnexpectedEOF
		}
		return 0, nil, fmt.Errorf("read stream frame: %w", err)
	}
	kind := frameKind(header[0])
	size := int(binary.BigEndian.Uint32(header[1:]))
	if size > kind.maximumBytes() {
		return 0, nil, fmt.Errorf("stream frame %d of %d bytes is not allowed", kind, size)
	}
	payload := r.buffer
	if size > len(payload) {
		payload = make([]byte, size)
	}
	payload = payload[:size]
	if _, err := io.ReadFull(r.source, payload); err != nil {
		return 0, nil, fmt.Errorf("read stream frame: %w", err)
	}
	return kind, payload, nil
}

func (kind frameKind) maximumBytes() int {
	switch kind {
	case FrameRequest:
		return maxFrameDocumentBytes
	case FrameInput, FrameOutput, FrameErrorOutput, FrameResult:
		return MaxFrameDataBytes
	case FrameInputEnd:
		return 0
	default:
		return -1
	}
}

type FrameInputReader struct {
	Frames  *FrameReader
	pending []byte
	ended   bool
}

func (r *FrameInputReader) Read(destination []byte) (int, error) {
	for len(r.pending) == 0 {
		if r.ended {
			return 0, io.EOF
		}
		kind, payload, err := r.Frames.Next()
		if err != nil {
			return 0, err
		}
		switch kind {
		case FrameInput:
			r.pending = payload
		case FrameInputEnd:
			r.ended = true
			if _, err := io.Copy(io.Discard, r.Frames.source); err != nil {
				return 0, fmt.Errorf("finish stream input: %w", err)
			}
		case FrameRequest, FrameOutput, FrameErrorOutput, FrameResult:
			return 0, fmt.Errorf("unexpected stream frame %d", kind)
		default:
			return 0, fmt.Errorf("unknown stream frame %d", kind)
		}
	}
	count := copy(destination, r.pending)
	r.pending = r.pending[count:]
	return count, nil
}

type ExecRequest struct {
	microvm.ExecRequest
	StreamCipher
	Gzip   bool `json:"gzip,omitempty"`
	Gunzip bool `json:"gunzip,omitempty"`
}

type VolumeRequest struct {
	microvm.VolumeArchive
	StreamCipher
}

const StreamContentType = "application/vnd.snapflow.stream"

type StreamResult struct {
	microvm.ExecResult
	Problem *Problem `json:"problem,omitempty"`
}
