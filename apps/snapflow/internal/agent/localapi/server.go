// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package localapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"sync"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
)

const (
	listenNetwork       = "tcp"
	serverComponentName = "server"
)

type Dependencies struct {
	ConnectionToken string
	Metrics         metricsCollector
	Registry        prometheus.Gatherer
	Runtime         runtimeHealth
}

type Server struct {
	logger          *slog.Logger
	connectionToken string
	registry        prometheus.Gatherer
	handlers        *handlers
	httpServer      *http.Server
	mu              sync.Mutex
	listener        net.Listener
}

func New(version string, deps Dependencies) *Server {
	logger := slog.Default().With(slog.String("component", serverComponentName))
	return &Server{
		logger:          logger,
		connectionToken: deps.ConnectionToken,
		registry:        deps.Registry,
		handlers:        &handlers{logger: logger, metrics: deps.Metrics, runtime: deps.Runtime, version: version},
	}
}

func (server *Server) Prepare(ctx context.Context) error {
	server.mu.Lock()
	defer server.mu.Unlock()
	if server.httpServer != nil {
		return errors.New("the Snapflow API server is already prepared")
	}
	httpServer := &http.Server{
		Addr:    net.JoinHostPort(contract.Host, strconv.Itoa(contract.Port)),
		Handler: server.routes(),
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, listenNetwork, httpServer.Addr)
	if err != nil {
		return fmt.Errorf("listen on Snapflow API address %s: %w", httpServer.Addr, err)
	}
	server.httpServer = httpServer
	server.listener = listener
	return nil
}

func (server *Server) routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc(http.MethodGet+" "+contract.HealthRoute, server.handlers.health)
	mux.Handle(http.MethodGet+" "+contract.MetricsRoute,
		requireToken(server.connectionToken, promhttp.HandlerFor(server.registry, promhttp.HandlerOpts{})))
	mux.Handle(http.MethodGet+" "+contract.MachineInfoRoute,
		requireToken(server.connectionToken, http.HandlerFunc(server.handlers.machineInfo)))
	return mux
}

func (server *Server) Run(ctx context.Context) error {
	server.mu.Lock()
	httpServer, listener := server.httpServer, server.listener
	server.listener = nil
	server.mu.Unlock()
	if httpServer == nil || listener == nil {
		return errors.New("the Snapflow API server is not prepared")
	}
	return httpserver.Serve(ctx, httpServer, listener)
}

func (server *Server) Close() error {
	server.mu.Lock()
	listener := server.listener
	server.listener = nil
	server.mu.Unlock()
	if listener == nil {
		return nil
	}
	if err := listener.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return fmt.Errorf("close Snapflow API listener: %w", err)
	}
	return nil
}
