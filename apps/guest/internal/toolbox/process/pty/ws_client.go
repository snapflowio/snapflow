// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package pty

import "github.com/snapflowio/guest/internal/httpx"

func (cl *wsClient) writeMessage(messageType int, data []byte) error {
	cl.writeMu.Lock()
	defer cl.writeMu.Unlock()
	return cl.conn.WriteMessage(messageType, data)
}

func (cl *wsClient) close() {
	cl.closeOnce.Do(func() {
		close(cl.done)
		if err := cl.conn.Close(); err != nil {
			cl.logger.Debug("failed to close WebSocket client", "error", err)
		}
	})
}

func (cl *wsClient) closeWith(code int, reason string) {
	cl.closeOnce.Do(func() {
		close(cl.done)
		if err := httpx.CloseWebSocket(cl.conn, code, reason); err != nil {
			cl.logger.Debug("failed to close WebSocket client", "clientId", cl.id, "code", code, "error", err)
		}
	})
}

func (cl *wsClient) closeAsync(code int, reason string) {
	if cl.closing.CompareAndSwap(false, true) {
		go cl.closeWith(code, reason)
	}
}
