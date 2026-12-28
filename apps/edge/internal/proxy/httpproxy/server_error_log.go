// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"context"
	"log"
	"log/slog"
	"strings"
)

const (
	tlsHandshakeErrorPrefix = "http: TLS handshake error"
	closedBeforeDataSuffix  = ": EOF"
)

type serverErrorWriter struct {
	logger *slog.Logger
}

func newServerErrorLog(logger *slog.Logger) *log.Logger {
	return log.New(serverErrorWriter{logger: logger}, "", 0)
}

func (writer serverErrorWriter) Write(line []byte) (int, error) {
	message := strings.TrimSpace(string(line))
	level := slog.LevelWarn
	if strings.HasPrefix(message, tlsHandshakeErrorPrefix) {
		if strings.HasSuffix(message, closedBeforeDataSuffix) {
			return len(line), nil
		}
		level = slog.LevelDebug
	}
	writer.logger.Log(context.Background(), level, message)
	return len(line), nil
}
