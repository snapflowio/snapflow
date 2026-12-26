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

package transport

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"

	"github.com/snapflowio/tunnel-go/protocol"
)

type incomingStreams struct {
	start  sync.Once
	opened chan openedStream
	ended  chan struct{}
	err    error
}

type openedStream struct {
	stream carrierStream
	frame  json.RawMessage
}

func acceptFramedStream[T streamOpenFrame](
	ctx context.Context,
	session *Session,
) (Stream, T, error) {
	incoming := session.startIncomingStreams() //nolint:contextcheck // the stream acceptor lives as long as the carrier and derives from carrier.context
	for {
		var open T
		select {
		case <-ctx.Done():
			return nil, open, fmt.Errorf("accept tunnel stream: %w", ctx.Err())
		case <-incoming.ended:
			return nil, open, incoming.err
		case opened := <-incoming.opened:
			if err := decodeOpenFrame(opened.frame, &open); err != nil {
				discardIncomingStream(opened.stream, err)
				continue
			}
			return session.receive.track(opened.stream), open, nil
		}
	}
}

func decodeOpenFrame[T streamOpenFrame](frame json.RawMessage, open *T) error {
	if err := json.Unmarshal(frame, open); err != nil {
		return fmt.Errorf("decode tunnel stream open frame: %w", err)
	}
	return (*open).Validate()
}

func (session *Session) startIncomingStreams() *incomingStreams {
	incoming := &session.incoming
	incoming.start.Do(func() {
		incoming.opened = make(chan openedStream)
		incoming.ended = make(chan struct{})
		go session.acceptIncomingStreams(session.carrier.context(), incoming)
	})
	return incoming
}

func (session *Session) acceptIncomingStreams(ctx context.Context, incoming *incomingStreams) {
	defer close(incoming.ended)
	for {
		stream, err := session.carrier.acceptStream(ctx)
		if err != nil {
			incoming.err = fmt.Errorf("accept tunnel stream: %w", err)
			return
		}
		go readOpenFrame(ctx, stream, incoming.opened)
	}
}

func readOpenFrame(ctx context.Context, stream carrierStream, opened chan<- openedStream) {
	var frame json.RawMessage
	err := exchangeFrames(ctx, stream, handshakeTimeout, func() error {
		return protocol.ReadFrame(stream, &frame)
	})
	if err != nil {
		discardIncomingStream(stream, err)
		return
	}
	select {
	case opened <- openedStream{stream: stream, frame: frame}:
	case <-ctx.Done():
		discardIncomingStream(stream, ctx.Err())
	}
}

func discardIncomingStream(stream carrierStream, cause error) {
	slog.Debug("discard incoming tunnel stream", "error", errors.Join(cause, stream.abort()))
}
