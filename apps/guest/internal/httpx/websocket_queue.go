// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpx

import (
	"log/slog"
	"sync"
)

type queuedFrame struct {
	messageType MessageType
	payload     []byte
	end         *closeRequest
}

type closeRequest struct {
	code   CloseCode
	reason string
}

type WebSocketQueue struct {
	socket *WebSocket
	logger *slog.Logger
	frames chan queuedFrame
	done   chan struct{}
	once   sync.Once
}

func NewWebSocketQueue(socket *WebSocket, capacity int, logger *slog.Logger) *WebSocketQueue {
	queue := &WebSocketQueue{
		socket: socket,
		logger: logger,
		frames: make(chan queuedFrame, capacity),
		done:   make(chan struct{}),
	}
	go queue.writeFrames()
	return queue
}

func (q *WebSocketQueue) Done() <-chan struct{} {
	return q.done
}

func (q *WebSocketQueue) Send(messageType MessageType, payload []byte) {
	q.enqueue(queuedFrame{messageType: messageType, payload: payload})
}

func (q *WebSocketQueue) Finish(code CloseCode, reason string) {
	q.enqueue(queuedFrame{end: &closeRequest{code: code, reason: reason}})
}

func (q *WebSocketQueue) Close() {
	q.end(q.socket.CloseNow)
}

func (q *WebSocketQueue) enqueue(frame queuedFrame) {
	select {
	case q.frames <- frame:
	case <-q.done:
	}
}

func (q *WebSocketQueue) writeFrames() {
	for {
		select {
		case <-q.done:
			return
		case frame := <-q.frames:
			if frame.end != nil {
				q.end(func() error { return q.socket.Close(frame.end.code, frame.end.reason) })
				return
			}
			if err := q.socket.Write(frame.messageType, frame.payload); err != nil {
				q.logger.Debug("Failed to write to the WebSocket client", "error", err)
				q.Close()
				return
			}
		}
	}
}

func (q *WebSocketQueue) end(closeSocket func() error) {
	q.once.Do(func() {
		close(q.done)
		if err := closeSocket(); err != nil {
			q.logger.Debug("Failed to close the WebSocket client", "error", err)
		}
	})
}
