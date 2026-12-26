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

package usernet

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"time"
)

const (
	streamHandshakeTimeout = 10 * time.Second
	streamLineEnd          = '\n'
)

func (r *Router) serveStreams(listener net.Listener) error {
	for {
		connection, err := listener.Accept()
		if errors.Is(err, net.ErrClosed) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("accept a sandbox stream: %w", err)
		}
		go func() {
			if err := r.serveStream(connection); err != nil {
				r.logger.Debug("a sandbox stream ended with an error", "error", err)
			}
		}()
	}
}

func (r *Router) serveStream(connection net.Conn) (returnErr error) {
	defer func() { returnErr = errors.Join(returnErr, closeIgnoringClosed(connection)) }()
	if err := connection.SetReadDeadline(time.Now().Add(streamHandshakeTimeout)); err != nil {
		return fmt.Errorf("limit the stream handshake: %w", err)
	}
	reader := bufio.NewReader(connection)
	var request streamRequest
	if err := readLine(reader, &request); err != nil {
		return err
	}
	if err := connection.SetReadDeadline(time.Time{}); err != nil {
		return fmt.Errorf("release the stream handshake limit: %w", err)
	}
	sandbox, err := r.sandbox(request.Sandbox)
	if err != nil {
		return refuse(connection, err)
	}
	if request.Dial != nil {
		return sandbox.serveDial(connection, reader, *request.Dial)
	}
	if err := writeLine(connection, streamResponse{}); err != nil {
		return err
	}
	if err := sandbox.attach(connection); err != nil {
		return err
	}
	return sandbox.serve(connection, reader)
}

func (s *Sandbox) serveDial(connection net.Conn, reader *bufio.Reader, request dialRequest) error {
	ctx, cancel := context.WithTimeout(s.context, remoteDialTimeout)
	defer cancel()
	guest, err := s.tcp.dialGuest(ctx, request, s.guestAddress())
	if err != nil {
		return refuse(connection, err)
	}
	remote, err := requireHalfCloser(connection)
	if err != nil {
		return errors.Join(err, guest.Close())
	}
	if err := writeLine(connection, streamResponse{}); err != nil {
		return errors.Join(err, guest.Close())
	}
	return relay(s.context, guest, remote, reader)
}

func refuse(connection net.Conn, cause error) error {
	return errors.Join(cause, writeLine(connection, streamResponse{Error: cause.Error()}))
}

func writeLine(connection net.Conn, message any) error {
	encoded, err := json.Marshal(message)
	if err != nil {
		return fmt.Errorf("encode a stream handshake: %w", err)
	}
	if _, err := connection.Write(append(encoded, streamLineEnd)); err != nil {
		return fmt.Errorf("write a stream handshake: %w", err)
	}
	return nil
}

func readLine(reader *bufio.Reader, target any) error {
	line, err := reader.ReadSlice(streamLineEnd)
	if err != nil {
		return fmt.Errorf("read a stream handshake: %w", err)
	}
	if err := json.Unmarshal(line, target); err != nil {
		return fmt.Errorf("decode a stream handshake: %w", err)
	}
	return nil
}
