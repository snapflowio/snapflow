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

	"github.com/klauspost/compress/gzip"
	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const (
	streamFailedCode        = "STREAM_FAILED"
	maxProblemMessageLength = 4096
)

type streamRequest interface {
	Validate() error
}

type podStreams struct {
	stdin  io.Reader
	stdout io.Writer
	stderr io.Writer
}

func (s *Server) execContainer(c *echo.Context) error {
	var request protocol.ExecRequest
	return s.servePodStream(c, &request, func(ctx context.Context, streams podStreams) (microvm.ExecResult, error) {
		return s.runExec(ctx, request, streams)
	})
}

func (s *Server) runExec(ctx context.Context, request protocol.ExecRequest, streams podStreams) (microvm.ExecResult, error) {
	input, err := request.Decrypt(streams.stdin)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	if request.Gunzip {
		decompressed, err := gzip.NewReader(bufio.NewReader(input))
		if err != nil {
			return microvm.ExecResult{}, invalidArchive(err)
		}
		input = decompressed
	}
	output, err := request.Encrypt(streams.stdout)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	if !request.Gzip {
		result, err := s.pod.ExecContainer(ctx, request.ExecRequest, input, output, streams.stderr)
		return result, errors.Join(err, output.Close())
	}
	compressed, err := gzip.NewWriterLevel(output, gzip.BestSpeed)
	if err != nil {
		return microvm.ExecResult{}, fmt.Errorf("create output compressor: %w", err)
	}
	result, err := s.pod.ExecContainer(ctx, request.ExecRequest, input, compressed, streams.stderr)
	return result, errors.Join(err, compressed.Close(), output.Close())
}

func (s *Server) archiveVolume(c *echo.Context) error {
	var request protocol.VolumeRequest
	return s.servePodStream(c, &request, func(ctx context.Context, streams podStreams) (microvm.ExecResult, error) {
		if _, err := io.Copy(io.Discard, streams.stdin); err != nil {
			return microvm.ExecResult{}, fmt.Errorf("finish the archive request: %w", err)
		}
		output, err := request.Encrypt(streams.stdout)
		if err != nil {
			return microvm.ExecResult{}, err
		}
		compressed, err := gzip.NewWriterLevel(output, gzip.BestSpeed)
		if err != nil {
			return microvm.ExecResult{}, fmt.Errorf("create archive compressor: %w", err)
		}
		return microvm.ExecResult{}, errors.Join(s.pod.ArchiveVolume(ctx, request.VolumeArchive, compressed), compressed.Close(), output.Close())
	})
}

func (s *Server) extractVolume(c *echo.Context) error {
	var request protocol.VolumeRequest
	return s.servePodStream(c, &request, func(ctx context.Context, streams podStreams) (microvm.ExecResult, error) {
		input, err := request.Decrypt(streams.stdin)
		if err != nil {
			return microvm.ExecResult{}, err
		}
		decompressed, err := gzip.NewReader(bufio.NewReader(input))
		if err != nil {
			return microvm.ExecResult{}, invalidArchive(err)
		}
		return microvm.ExecResult{}, s.pod.ExtractVolume(ctx, request.Path, decompressed)
	})
}

func invalidArchive(err error) error {
	return protocol.Undecodable("The input is not a gzip stream", err)
}

func (s *Server) servePodStream(
	c *echo.Context,
	request streamRequest,
	operation func(ctx context.Context, streams podStreams) (microvm.ExecResult, error),
) error {
	if s.pod == nil {
		return workloadControlUnavailable(c)
	}
	frames := protocol.NewFrameReader(bufio.NewReaderSize(c.Request().Body, protocol.MaxFrameDataBytes))
	if err := readStreamRequest(frames, request); err != nil {
		return writeProblem(c, http.StatusBadRequest, protocol.StreamInvalidCode, "Stream request is invalid", false, nil)
	}
	response := c.Response()
	controller := http.NewResponseController(response)
	if err := controller.EnableFullDuplex(); err != nil {
		return internalError(fmt.Errorf("enable a full duplex stream: %w", err))
	}
	response.Header().Set(protocol.ContentTypeHeader, protocol.StreamContentType)
	response.WriteHeader(http.StatusOK)
	if err := controller.Flush(); err != nil {
		return fmt.Errorf("flush stream headers: %w", err)
	}
	output := protocol.NewFrameWriter(response, controller.Flush)
	result, err := operation(c.Request().Context(), podStreams{
		stdin:  &protocol.FrameInputReader{Frames: frames},
		stdout: output.Data(protocol.FrameOutput),
		stderr: output.Data(protocol.FrameErrorOutput),
	})
	return output.Document(protocol.FrameResult, protocol.StreamResult{ExecResult: result, Problem: streamProblem(err)})
}

func readStreamRequest(frames *protocol.FrameReader, request streamRequest) error {
	kind, payload, err := frames.Next()
	if err != nil {
		return err
	}
	if kind != protocol.FrameRequest {
		return errors.New("stream must start with its request")
	}
	if err := json.Unmarshal(payload, request); err != nil {
		return fmt.Errorf("decode stream request: %w", err)
	}
	return request.Validate()
}

func streamProblem(err error) *protocol.Problem {
	if err == nil {
		return nil
	}
	var problem *guest.ControlProblem
	if errors.As(err, &problem) {
		return &protocol.Problem{Code: problem.Code, Message: boundedMessage(problem.Message), Retryable: problem.Retryable, Details: problem.Details}
	}
	return &protocol.Problem{Code: streamFailedCode, Message: boundedMessage(err.Error())}
}

func boundedMessage(message string) string {
	return message[:min(len(message), maxProblemMessageLength)]
}
