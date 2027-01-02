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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

var errStreamFinished = errors.New("the guest finished the stream")

func (c *Client) Exec(ctx context.Context, request protocol.ExecRequest, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	if err := request.Validate(); err != nil {
		return microvm.ExecResult{}, fmt.Errorf("validate command: %w", err)
	}
	return c.podStream(ctx, protocol.PodExecRoute, request, streams)
}

func (c *Client) ArchiveVolume(ctx context.Context, request protocol.VolumeRequest, sink io.Writer) error {
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate volume archive: %w", err)
	}
	_, err := c.podStream(ctx, protocol.PodArchiveRoute, request, microvm.ExecStreams{Stdout: sink, Stderr: io.Discard})
	return err
}

func (c *Client) ExtractVolume(ctx context.Context, request protocol.VolumeRequest, source microvm.StreamSource) error {
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate volume archive: %w", err)
	}
	_, err := c.podStream(ctx, protocol.PodExtractRoute, request, microvm.ExecStreams{Stdin: source, Stdout: io.Discard, Stderr: io.Discard})
	return err
}

func (c *Client) podStream(ctx context.Context, route string, request any, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	session, err := c.ensureSession(ctx)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	streamCtx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	reader, writer := io.Pipe()
	sent := make(chan struct{})
	go func() {
		defer close(sent)
		if err := sendStream(streamCtx, writer, request, streams.Stdin); err != nil {
			cancel(err)
		}
	}()
	result, err := c.receiveStream(streamCtx, route, session.GuestSessionID, reader, streams)
	if err != nil && streamCtx.Err() != nil {
		err = fmt.Errorf("%w: %w", context.Cause(streamCtx), err)
	}
	cancel(errStreamFinished)
	closeErr := reader.CloseWithError(errStreamFinished)
	<-sent
	return result, errors.Join(err, closeErr)
}

func sendStream(ctx context.Context, writer *io.PipeWriter, request any, stdin microvm.StreamSource) error {
	frames := protocol.NewFrameWriter(writer, func() error { return nil })
	err := frames.Document(protocol.FrameRequest, request)
	if err == nil && stdin != nil {
		err = stdin(ctx, frames.Data(protocol.FrameInput))
	}
	if err == nil {
		err = frames.Write(protocol.FrameInputEnd, nil)
	}
	if err != nil {
		return errors.Join(err, writer.CloseWithError(err))
	}
	return writer.Close()
}

func (c *Client) receiveStream(
	ctx context.Context,
	route, guestSessionID string,
	body io.Reader,
	streams microvm.ExecStreams,
) (result microvm.ExecResult, returnErr error) {
	path := guest.ProtocolPath(route)
	request, err := c.newRequest(ctx, http.MethodPost, path, nil, guestSessionID)
	if err != nil {
		return microvm.ExecResult{}, err
	}
	request.Body = io.NopCloser(body)
	request.Header.Set(protocol.ContentTypeHeader, protocol.StreamContentType)
	response, err := c.lifecycleHTTP.Do(request)
	if err != nil {
		return microvm.ExecResult{}, fmt.Errorf("send instance control request %s: %w", path, err)
	}
	if response.StatusCode != http.StatusOK {
		data, err := readControlResponse(response, path)
		if err != nil {
			return microvm.ExecResult{}, err
		}
		return microvm.ExecResult{}, controlProblem(data, path, response.StatusCode)
	}
	defer func() {
		if err := response.Body.Close(); err != nil && returnErr == nil {
			returnErr = fmt.Errorf("close instance control response %s: %w", path, err)
		}
	}()
	return readStreamResult(protocol.NewFrameReader(bufio.NewReaderSize(response.Body, protocol.MaxFrameDataBytes)), streams)
}

func readStreamResult(frames *protocol.FrameReader, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	for {
		kind, payload, err := frames.Next()
		if err != nil {
			return microvm.ExecResult{}, err
		}
		switch kind {
		case protocol.FrameOutput:
			_, err = streams.Stdout.Write(payload)
		case protocol.FrameErrorOutput:
			_, err = streams.Stderr.Write(payload)
		case protocol.FrameResult:
			return decodeStreamResult(payload)
		case protocol.FrameRequest, protocol.FrameInput, protocol.FrameInputEnd:
			err = fmt.Errorf("unexpected stream frame %d", kind)
		default:
			err = fmt.Errorf("unknown stream frame %d", kind)
		}
		if err != nil {
			return microvm.ExecResult{}, fmt.Errorf("receive guest output: %w", err)
		}
	}
}

func decodeStreamResult(payload []byte) (microvm.ExecResult, error) {
	var result protocol.StreamResult
	if err := json.Unmarshal(payload, &result); err != nil {
		return microvm.ExecResult{}, fmt.Errorf("decode stream result: %w", err)
	}
	if problem := result.Problem; problem != nil {
		return microvm.ExecResult{}, &guest.ControlProblem{
			Code: problem.Code, Message: problem.Message, Retryable: problem.Retryable,
			Status: http.StatusInternalServerError, Details: problem.Details,
		}
	}
	if result.ExitCode < 0 || result.ExitCode > guest.MaximumWorkloadExitCode {
		return microvm.ExecResult{}, fmt.Errorf("guest reported an invalid exit code %d", result.ExitCode)
	}
	return result.ExecResult, nil
}
