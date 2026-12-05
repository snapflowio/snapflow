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
	"net"
	"net/http"
	"strconv"

	"github.com/gorilla/websocket"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/guest/internal/credentials"
	"github.com/snapflowio/guest/internal/httpx"
	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/guest/internal/shell"
	"github.com/snapflowio/tunnel-go/canonicaljson"
)

const (
	listenNetwork   = "tcp"
	shellDirectory  = "/"
	terminalType    = "xterm-256color"
	websocketRoute  = "/ws"
	staticRoute     = "/"
	staticDirectory = "static"
)

type windowSize struct {
	Rows uint16 `json:"rows"`
	Cols uint16 `json:"cols"`
}

type Config struct {
	BindAddress   string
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
	address := net.JoinHostPort(s.cfg.BindAddress, strconv.Itoa(guestspec.TerminalPort))
	listener, err := new(net.ListenConfig).Listen(ctx, listenNetwork, address)
	if err != nil {
		return fmt.Errorf("listen on terminal address %s: %w", address, err)
	}
	s.logger.Info("Starting terminal server", "address", address)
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
	conn, err := httpx.UpgradeWebSocket(writer, request)
	if err != nil {
		s.logger.Error("Failed to upgrade terminal WebSocket connection", "error", err)
		return
	}
	defer func() {
		if err := conn.Close(); err != nil {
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

	user, err := sandbox.DefaultUser()
	if err != nil {
		s.logger.Error("Failed to resolve the sandbox user", "error", err)
		return
	}
	exitCode, err := shell.SpawnTTY(ctx, shell.SpawnTTYOptions{
		Dir:    sandbox.WorkDir(shellDirectory),
		StdIn:  input,
		StdOut: &textWriter{conn: conn, decoder: NewUTF8Decoder()},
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

func (s *Server) pumpInput(ctx context.Context, cancel context.CancelFunc, conn *websocket.Conn, input *io.PipeWriter, sizes chan<- shell.TTYSize) {
	defer cancel()
	defer close(sizes)
	for {
		messageType, payload, err := conn.ReadMessage()
		if err != nil {
			return
		}
		if size, isResize := parseResize(messageType, payload); isResize {
			select {
			case sizes <- size:
			case <-ctx.Done():
				return
			}
			continue
		}
		if _, err := input.Write(payload); err != nil {
			return
		}
	}
}

func parseResize(messageType int, payload []byte) (shell.TTYSize, bool) {
	if messageType != websocket.TextMessage {
		return shell.TTYSize{}, false
	}
	var size windowSize
	if err := canonicaljson.DecodeStrict(payload, &size); err != nil || size.Rows == 0 || size.Cols == 0 {
		return shell.TTYSize{}, false
	}
	return shell.TTYSize{Height: size.Rows, Width: size.Cols}, true
}

type textWriter struct {
	conn    *websocket.Conn
	decoder *UTF8Decoder
}

func (w *textWriter) Write(payload []byte) (int, error) {
	if err := w.conn.WriteMessage(websocket.TextMessage, []byte(w.decoder.Write(payload))); err != nil {
		return 0, err
	}
	return len(payload), nil
}
