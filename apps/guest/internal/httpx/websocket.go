// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpx

import (
	"bytes"
	"cmp"
	"errors"
	"io"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	controlWriteTimeout = time.Second
	keepAliveInterval   = 30 * time.Second
	defaultReadLimit    = 64 << 10
)

type MessageType int

const (
	TextMessage   MessageType = websocket.TextMessage
	BinaryMessage MessageType = websocket.BinaryMessage
)

type CloseCode int

const (
	CloseNormal          CloseCode = websocket.CloseNormalClosure
	CloseGoingAway       CloseCode = websocket.CloseGoingAway
	CloseProtocolError   CloseCode = websocket.CloseProtocolError
	ClosePolicyViolation CloseCode = websocket.ClosePolicyViolation
	CloseInternalError   CloseCode = websocket.CloseInternalServerErr
	CloseMessageTooBig   CloseCode = websocket.CloseMessageTooBig
)

type WebSocketOptions struct {
	ReadLimit    int64
	WriteTimeout time.Duration
}

type WebSocket struct {
	conn         *websocket.Conn
	readLimit    int64
	writeTimeout time.Duration
	writeMu      sync.Mutex
	closed       chan struct{}
	closeOnce    sync.Once
	closeErr     error
}

func IsWebSocketUpgrade(request *http.Request) bool {
	return websocket.IsWebSocketUpgrade(request)
}

func UpgradeWebSocket(writer http.ResponseWriter, request *http.Request, options WebSocketOptions) (*WebSocket, error) {
	upgrader := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
	conn, err := upgrader.Upgrade(writer, request, nil)
	if err != nil {
		return nil, err
	}
	socket := &WebSocket{
		conn:         conn,
		readLimit:    cmp.Or(options.ReadLimit, defaultReadLimit),
		writeTimeout: options.WriteTimeout,
		closed:       make(chan struct{}),
	}
	go socket.keepAlive()
	return socket, nil
}

func (s *WebSocket) Read() (MessageType, []byte, error) {
	messageType, reader, err := s.conn.NextReader()
	if err != nil {
		return 0, nil, err
	}
	payload, err := s.readBounded(reader)
	return MessageType(messageType), payload, err
}

func (s *WebSocket) ReadStream(handle func(messageType MessageType, message io.Reader) error) error {
	for {
		messageType, reader, err := s.conn.NextReader()
		if err != nil {
			return err
		}
		if MessageType(messageType) != BinaryMessage {
			payload, err := s.readBounded(reader)
			if err != nil {
				return err
			}
			reader = bytes.NewReader(payload)
		}
		if err := handle(MessageType(messageType), reader); err != nil {
			return err
		}
	}
}

func (s *WebSocket) readBounded(reader io.Reader) ([]byte, error) {
	payload, err := io.ReadAll(io.LimitReader(reader, s.readLimit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(payload)) > s.readLimit {
		return nil, errors.Join(websocket.ErrReadLimit, s.writeClose(CloseMessageTooBig, ""))
	}
	return payload, nil
}

func (s *WebSocket) Discard(ignore func(messageType MessageType, payload []byte)) <-chan error {
	ended := make(chan error, 1)
	go func() {
		for {
			messageType, payload, err := s.Read()
			if err != nil {
				ended <- err
				return
			}
			ignore(messageType, payload)
		}
	}()
	return ended
}

func (s *WebSocket) Write(messageType MessageType, payload []byte) error {
	s.writeMu.Lock()
	defer s.writeMu.Unlock()
	if s.writeTimeout > 0 {
		if err := s.conn.SetWriteDeadline(time.Now().Add(s.writeTimeout)); err != nil {
			return err
		}
	}
	return s.conn.WriteMessage(int(messageType), payload)
}

func (s *WebSocket) Close(code CloseCode, reason string) error {
	return errors.Join(s.writeClose(code, reason), s.CloseNow())
}

func (s *WebSocket) writeClose(code CloseCode, reason string) error {
	message := websocket.FormatCloseMessage(int(code), reason)
	err := s.conn.WriteControl(websocket.CloseMessage, message, time.Now().Add(controlWriteTimeout))
	if errors.Is(err, websocket.ErrCloseSent) || errors.Is(err, net.ErrClosed) {
		return nil
	}
	return err
}

func (s *WebSocket) CloseNow() error {
	s.closeOnce.Do(func() {
		close(s.closed)
		s.closeErr = s.conn.Close()
	})
	return s.closeErr
}

func (s *WebSocket) keepAlive() {
	ticker := time.NewTicker(keepAliveInterval)
	defer ticker.Stop()
	for {
		select {
		case <-s.closed:
			return
		case <-ticker.C:
			if err := s.conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(keepAliveInterval)); err != nil && !isTimeout(err) {
				return
			}
		}
	}
}

func isTimeout(err error) bool {
	failure, ok := errors.AsType[net.Error](err)
	return ok && failure.Timeout()
}

func ClosedByClient(err error) bool {
	return websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway)
}
