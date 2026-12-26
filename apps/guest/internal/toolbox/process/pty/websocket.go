// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package pty

import (
	"bytes"
	"encoding/json"
	"io"
	"maps"
	"slices"

	"github.com/google/uuid"
	"github.com/snapflowio/guest/internal/httpx"
)

type controlMessage struct {
	Type   string `json:"type"`
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
}

type exitNotice struct {
	ExitCode   int     `json:"exitCode"`
	ExitReason *string `json:"exitReason,omitempty"`
}

func (s *Session) attachWebSocket(socket *httpx.WebSocket) {
	connected, err := json.Marshal(controlMessage{Type: controlMessageType, Status: connectedStatus})
	if err != nil {
		s.logger.Error("failed to serialize PTY connection message", "error", err)
		return
	}
	id := uuid.NewString()
	client := httpx.NewWebSocketQueue(socket, clientSendCapacity, s.logger.With("clientId", id))
	client.Send(httpx.TextMessage, connected)

	s.clientsMu.Lock()
	if len(s.history) > 0 {
		client.Send(httpx.BinaryMessage, bytes.Clone(s.history))
	}
	s.clients[id] = client
	count, exitCode := len(s.clients), s.exitCode
	s.clientsMu.Unlock()
	s.logger.Debug("Client attached to PTY session", "clientId", id, "sessionId", s.info.ID, "clientCount", count)
	if exitCode != nil {
		s.finishClient(client, *exitCode)
	}

	s.readInput(id, socket)
	client.Close()

	s.clientsMu.Lock()
	delete(s.clients, id)
	remaining := len(s.clients)
	s.clientsMu.Unlock()
	s.logger.Debug("Client detached from PTY session", "clientId", id, "sessionId", s.info.ID, "clientCount", remaining)
}

func (s *Session) readInput(clientID string, socket *httpx.WebSocket) {
	input := clientInput{session: s, clientID: clientID}
	buffer := make([]byte, readBufferSize)
	err := socket.ReadStream(func(_ httpx.MessageType, message io.Reader) error {
		_, err := io.CopyBuffer(input, message, buffer)
		return err
	})
	if !httpx.ClosedByClient(err) {
		s.logger.Debug("ws read error", "clientId", clientID, "error", err)
	}
}

type clientInput struct {
	session  *Session
	clientID string
}

func (c clientInput) Write(data []byte) (int, error) {
	if err := c.session.sendToPTY(bytes.Clone(data)); err != nil {
		c.session.logger.Debug("Ignored input for an ended PTY session", "clientId", c.clientID, "error", err)
	}
	return len(data), nil
}

func (s *Session) record(output []byte) []*httpx.WebSocketQueue {
	s.clientsMu.Lock()
	defer s.clientsMu.Unlock()
	s.history = append(s.history, output...)
	if excess := len(s.history) - historyLimit; excess > 0 {
		s.history = slices.Delete(s.history, 0, excess)
	}
	return slices.Collect(maps.Values(s.clients))
}

func (s *Session) broadcast(output []byte) {
	for _, client := range s.record(output) {
		client.Send(httpx.BinaryMessage, output)
	}
}

func (s *Session) finishClients(exitCode int) {
	s.clientsMu.Lock()
	s.exitCode = &exitCode
	clients := slices.Collect(maps.Values(s.clients))
	s.clientsMu.Unlock()
	for _, client := range clients {
		s.finishClient(client, exitCode)
	}
}

func (s *Session) finishClient(client *httpx.WebSocketQueue, exitCode int) {
	code := httpx.CloseNormal
	notice := exitNotice{ExitCode: exitCode}
	if exitCode != 0 {
		code = httpx.CloseInternalError
		reason := exitReason(exitCode)
		notice.ExitReason = &reason
	}
	encoded, err := json.Marshal(notice)
	if err != nil {
		s.logger.Error("failed to serialize PTY close message", "error", err)
		client.Close()
		return
	}
	client.Finish(code, string(encoded))
}
