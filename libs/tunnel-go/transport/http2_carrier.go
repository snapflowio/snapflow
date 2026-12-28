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
	"crypto/tls"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"net"
	"sync"
	"sync/atomic"
	"time"

	"github.com/libp2p/go-yamux/v5"
	"github.com/quic-go/quic-go"
	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/streamio"
)

const (
	http2DatagramStreamKind    = "datagrams"
	http2DatagramLengthBytes   = 2
	http2MaximumAcceptBacklog  = 4_096
	http2MaximumMessageBytes   = 64 << 10
	http2ServerIncomingStreams = 2
	http2LocalAddress          = http2Address("local")
	http2RemoteAddress         = http2Address("remote")
	http2AddressNetwork        = "http2"
)

var (
	errHTTP2DatagramFrameSize = errors.New("HTTP/2 datagram frame is too large")
	errHTTP2StreamKind        = errors.New("unexpected HTTP/2 stream kind")
)

type http2StreamHeader struct {
	Kind string `json:"kind"`
}

type http2Carrier struct {
	mux            *yamux.Session
	pipe           *meteredPipe
	sessionContext context.Context
	cancel         context.CancelFunc
	client         bool
	datagramOnce   sync.Once
	datagram       Stream
	datagramErr    error
	closeOnce      sync.Once
	closeErr       error
	tls            tls.ConnectionState
}

type http2Stream struct {
	*yamux.Stream
}

func (stream http2Stream) CloseWrite() error {
	err := stream.Stream.CloseWrite()
	if reset, ok := errors.AsType[*yamux.StreamError](err); ok && reset.Remote {
		return nil
	}
	return err
}

func (stream http2Stream) Close() error {
	return errors.Join(stream.CloseWrite(), stream.Reset())
}

func (stream http2Stream) abort() error {
	return stream.Reset()
}

type meteredPipe struct {
	io.ReadWriteCloser
	bytesRead    atomic.Uint64
	bytesWritten atomic.Uint64
}

type multiplexedPipe struct {
	*meteredPipe
}

type writeDeadliner interface {
	SetWriteDeadline(time.Time) error
}

type http2Address string

func (address http2Address) Network() string { return http2AddressNetwork }

func (address http2Address) String() string { return string(address) }

func (pipe *multiplexedPipe) LocalAddr() net.Addr { return http2LocalAddress }

func (pipe *multiplexedPipe) RemoteAddr() net.Addr { return http2RemoteAddress }

func (pipe *multiplexedPipe) SetDeadline(deadline time.Time) error {
	return pipe.SetWriteDeadline(deadline)
}

func (pipe *multiplexedPipe) SetReadDeadline(time.Time) error { return nil }

func (pipe *multiplexedPipe) SetWriteDeadline(deadline time.Time) error {
	if deadliner, ok := pipe.ReadWriteCloser.(writeDeadliner); ok {
		return deadliner.SetWriteDeadline(deadline)
	}
	return nil
}

func (pipe *meteredPipe) Read(payload []byte) (int, error) {
	read, err := pipe.ReadWriteCloser.Read(payload)
	pipe.bytesRead.Add(uint64(read))
	return read, err
}

func (pipe *meteredPipe) Write(payload []byte) (int, error) {
	written, err := pipe.ReadWriteCloser.Write(payload)
	pipe.bytesWritten.Add(uint64(written))
	return written, err
}

func newHTTP2Carrier(
	parent context.Context,
	pipe io.ReadWriteCloser,
	client bool,
	config Config,
	tlsState tls.ConnectionState,
) (*http2Carrier, error) {
	if pipe == nil {
		return nil, errors.New("HTTP/2 tunnel pipe is required")
	}
	metered := &meteredPipe{ReadWriteCloser: pipe}
	multiplexed := &multiplexedPipe{meteredPipe: metered}
	yamuxConfig := newYamuxConfig(client, config)
	var (
		session *yamux.Session
		err     error
	)
	if client {
		session, err = yamux.Client(multiplexed, yamuxConfig, nil)
	} else {
		session, err = yamux.Server(multiplexed, yamuxConfig, nil)
	}
	if err != nil {
		return nil, errors.Join(err, pipe.Close())
	}
	ctx, cancel := context.WithCancel(parent)
	result := &http2Carrier{
		mux: session, pipe: metered, sessionContext: ctx, cancel: cancel,
		client: client, tls: tlsState,
	}
	go func() {
		select {
		case <-ctx.Done():
		case <-session.CloseChan():
			cancel()
		}
	}()
	return result, nil
}

func newYamuxConfig(client bool, config Config) *yamux.Config {
	yamuxConfig := yamux.DefaultConfig()
	yamuxConfig.AcceptBacklog = int(min(config.MaxIncomingStreams, http2MaximumAcceptBacklog))
	yamuxConfig.EnableKeepAlive = true
	yamuxConfig.KeepAliveInterval = keepAlivePeriod
	yamuxConfig.MeasureRTTInterval = keepAlivePeriod
	yamuxConfig.ConnectionWriteTimeout = handshakeTimeout
	yamuxConfig.LogOutput = io.Discard
	yamuxConfig.InitialStreamWindowSize = initialStreamReceiveWindow
	yamuxConfig.MaxStreamWindowSize = maxStreamReceiveWindow
	yamuxConfig.MaxMessageSize = http2MaximumMessageBytes
	yamuxConfig.MaxIncomingStreams = http2ServerIncomingStreams
	if client {
		yamuxConfig.MaxIncomingStreams = uint32(min(config.MaxIncomingStreams, int64(math.MaxUint32)))
	}
	return yamuxConfig
}

func (carrier *http2Carrier) openStream(ctx context.Context) (carrierStream, error) {
	stream, err := carrier.mux.OpenStream(ctx)
	if err != nil {
		return nil, fmt.Errorf("open HTTP/2 tunnel stream: %w", err)
	}
	return http2Stream{Stream: stream}, nil
}

func (carrier *http2Carrier) acceptStream(ctx context.Context) (carrierStream, error) {
	type result struct {
		stream *yamux.Stream
		err    error
	}
	results := make(chan result, 1)
	go func() {
		stream, err := carrier.mux.AcceptStream()
		results <- result{stream: stream, err: err}
	}()
	select {
	case <-ctx.Done():
		return nil, errors.Join(ctx.Err(), carrier.shutdown())
	case accepted := <-results:
		if accepted.err != nil {
			return nil, fmt.Errorf("accept HTTP/2 tunnel stream: %w", accepted.err)
		}
		return http2Stream{Stream: accepted.stream}, nil
	}
}

func (carrier *http2Carrier) sendDatagram(frame []byte) error {
	if len(frame) > math.MaxUint16 {
		return errHTTP2DatagramFrameSize
	}
	stream, err := carrier.datagramStream()
	if err != nil {
		return err
	}
	message := make([]byte, 0, http2DatagramLengthBytes+len(frame))
	message = binary.BigEndian.AppendUint16(message, uint16(len(frame)))
	message = append(message, frame...)
	if err := streamio.WriteAll(stream, message); err != nil {
		return errors.Join(fmt.Errorf("write HTTP/2 datagram: %w", err), carrier.shutdown())
	}
	return nil
}

func (carrier *http2Carrier) receiveDatagram(ctx context.Context) ([]byte, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	stream, err := carrier.datagramStream()
	if err != nil {
		return nil, err
	}
	var size [http2DatagramLengthBytes]byte
	if _, err := io.ReadFull(stream, size[:]); err != nil {
		return nil, fmt.Errorf("read HTTP/2 datagram size: %w", err)
	}
	frameSize := int(binary.BigEndian.Uint16(size[:]))
	if frameSize < 1 || frameSize > maxDatagramFrameBytes {
		return nil, fmt.Errorf("HTTP/2 datagram frame has invalid size %d", frameSize)
	}
	frame := make([]byte, frameSize)
	if _, err := io.ReadFull(stream, frame); err != nil {
		return nil, fmt.Errorf("read HTTP/2 datagram: %w", err)
	}
	return frame, nil
}

func (carrier *http2Carrier) datagramStream() (Stream, error) {
	carrier.datagramOnce.Do(func() {
		stream, err := carrier.establishDatagramStream()
		if err != nil {
			err = errors.Join(err, carrier.shutdown())
			stream = nil
		}
		carrier.datagram, carrier.datagramErr = stream, err
	})
	return carrier.datagram, carrier.datagramErr
}

func (carrier *http2Carrier) establishDatagramStream() (Stream, error) {
	header := http2StreamHeader{Kind: http2DatagramStreamKind}
	if carrier.client {
		stream, err := carrier.openStream(carrier.sessionContext)
		if err != nil {
			return nil, err
		}
		return stream, exchangeFrames(carrier.sessionContext, stream, handshakeTimeout, func() error {
			return protocol.WriteFrame(stream, header)
		})
	}
	stream, err := carrier.acceptStream(carrier.sessionContext)
	if err != nil {
		return nil, err
	}
	return stream, exchangeFrames(carrier.sessionContext, stream, handshakeTimeout, func() error {
		var received http2StreamHeader
		if err := protocol.ReadFrame(stream, &received); err != nil {
			return err
		}
		if received != header {
			return errHTTP2StreamKind
		}
		return nil
	})
}

func (carrier *http2Carrier) close(quic.ApplicationErrorCode, string) error {
	return carrier.shutdown()
}

func (carrier *http2Carrier) shutdown() error {
	carrier.closeOnce.Do(func() {
		carrier.cancel()
		carrier.closeErr = errors.Join(carrier.mux.Close(), carrier.pipe.Close())
	})
	return carrier.closeErr
}

func (carrier *http2Carrier) context() context.Context {
	return carrier.sessionContext
}

func (carrier *http2Carrier) metrics() Metrics {
	rtt := carrier.mux.RTT()
	return Metrics{
		MinimumRTT:    rtt,
		LatestRTT:     rtt,
		SmoothedRTT:   rtt,
		BytesSent:     carrier.pipe.bytesWritten.Load(),
		BytesReceived: carrier.pipe.bytesRead.Load(),
	}
}

func (carrier *http2Carrier) tlsState() tls.ConnectionState {
	return carrier.tls
}
