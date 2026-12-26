// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package terminal

import (
	"context"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"

	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/guest/internal/credentials"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/shell"
	"github.com/snapflowio/guest/internal/unixsocket"
	"github.com/snapflowio/tunnel-go/canonicaljson"
)

const (
	terminalType    = "xterm-256color"
	websocketRoute  = "/ws"
	staticRoute     = "/"
	staticDirectory = "static"

	inputCopyBufferSize = 32 << 10
)

type windowSize struct {
	Rows uint16 `json:"rows"`
	Cols uint16 `json:"cols"`
}

type Config struct {
	SocketPath    string
	AuthHeader    string
	AuthTokenFile string
}

type Dependencies struct {
	Logger *slog.Logger
}

type Server struct {
	cfg    Config
	logger *slog.Logger
}

func New(cfg Config, deps Dependencies) *Server {
	return &Server{cfg: cfg, logger: deps.Logger.With(slog.String("component", "terminal"))}
}

func (s *Server) Run(ctx context.Context) error {
	if _, err := credentials.ReadFile(s.cfg.AuthTokenFile); err != nil {
		return fmt.Errorf("read terminal service credential: %w", err)
	}
	handler, err := s.handler()
	if err != nil {
		return err
	}
	listener, err := unixsocket.Listen(ctx, s.cfg.SocketPath)
	if err != nil {
		return fmt.Errorf("listen for the terminal: %w", err)
	}
	s.logger.Info("Starting terminal server", "socket", s.cfg.SocketPath)
	return httpserver.Serve(ctx, &http.Server{Handler: handler}, listener)
}

func (s *Server) handler() (http.Handler, error) {
	staticFS, err := fs.Sub(static, staticDirectory)
	if err != nil {
		return nil, fmt.Errorf("load terminal frontend: %w", err)
	}
	mux := http.NewServeMux()
	mux.Handle(staticRoute, http.FileServer(http.FS(staticFS)))
	mux.HandleFunc(websocketRoute, s.handleWebSocket)
	return credentials.RequireHeader(s.cfg.AuthHeader, s.cfg.AuthTokenFile, mux), nil
}

func (s *Server) handleWebSocket(writer http.ResponseWriter, request *http.Request) {
	conn, err := httpx.UpgradeWebSocket(writer, request, httpx.WebSocketOptions{})
	if err != nil {
		s.logger.Error("Failed to upgrade terminal WebSocket connection", "error", err)
		return
	}
	defer func() {
		if err := conn.CloseNow(); err != nil {
			s.logger.Debug("Failed to close terminal WebSocket connection", "error", err)
		}
	}()

	ctx, cancel := context.WithCancel(request.Context())
	defer cancel()
	sizes := make(chan shell.TTYSize)
	input, inputWriter := io.Pipe()
	defer func() {
		if err := input.Close(); err != nil {
			s.logger.Debug("Failed to close terminal input", "error", err)
		}
	}()
	go s.pumpInput(ctx, cancel, conn, inputWriter, sizes)

	output := &textWriter{conn: conn, decoder: shell.NewUTF8Decoder()}
	user, err := guestenv.RequestedContainer(request).DefaultUser()
	if err != nil {
		s.logger.Error("Failed to resolve the container user", "error", err)
		if bytesWritten, writeErr := io.WriteString(output, err.Error()); writeErr != nil {
			s.logger.Debug("Failed to report the terminal error", "bytesWritten", bytesWritten, "error", writeErr)
		}
		return
	}
	exitCode, err := shell.SpawnTTY(ctx, shell.SpawnTTYOptions{
		Dir:    guestenv.WorkDir(user),
		StdIn:  input,
		StdOut: output,
		Term:   terminalType,
		SizeCh: sizes,
		User:   user,
	})
	if err != nil {
		s.logger.Error("Terminal PTY failed", "exitCode", exitCode, "error", err)
		return
	}
	s.logger.Debug("Terminal shell exited", "exitCode", exitCode)
}

func (s *Server) pumpInput(ctx context.Context, cancel context.CancelFunc, conn *httpx.WebSocket, input *io.PipeWriter, sizes chan<- shell.TTYSize) {
	defer cancel()
	defer close(sizes)
	buffer := make([]byte, inputCopyBufferSize)
	err := conn.ReadStream(func(messageType httpx.MessageType, message io.Reader) error {
		if messageType == httpx.BinaryMessage {
			_, err := io.CopyBuffer(input, message, buffer)
			return err
		}
		payload, err := io.ReadAll(message)
		if err != nil {
			return err
		}
		size, isResize := parseResize(payload)
		if !isResize {
			_, err := input.Write(payload)
			return err
		}
		select {
		case sizes <- size:
			return nil
		case <-ctx.Done():
			return ctx.Err()
		}
	})
	if !httpx.ClosedByClient(err) {
		s.logger.Debug("Terminal input ended", "error", err)
	}
}

func parseResize(payload []byte) (shell.TTYSize, bool) {
	var size windowSize
	if err := canonicaljson.DecodeStrict(payload, &size); err != nil || size.Rows == 0 || size.Cols == 0 {
		return shell.TTYSize{}, false
	}
	return shell.TTYSize{Height: size.Rows, Width: size.Cols}, true
}

type textWriter struct {
	conn    *httpx.WebSocket
	decoder *shell.UTF8Decoder
}

func (w *textWriter) Write(payload []byte) (int, error) {
	if err := w.conn.Write(httpx.TextMessage, []byte(w.decoder.Write(payload))); err != nil {
		return 0, err
	}
	return len(payload), nil
}
