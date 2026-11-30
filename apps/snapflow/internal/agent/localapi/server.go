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
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
)

const (
	listenNetwork       = "tcp"
	shutdownTimeout     = 5 * time.Second
	serverComponentName = "server"
)

type Config struct {
	Port    int
	Version string
}

type Dependencies struct {
	ConnectionToken string
	Metrics         metricsCollector
	Registry        prometheus.Gatherer
	Runtime         runtimeHealth
}

type Server struct {
	logger          *slog.Logger
	cfg             Config
	connectionToken string
	registry        prometheus.Gatherer
	handlers        *handlers
	httpServer      *http.Server
	mu              sync.Mutex
	listener        net.Listener
}

func New(cfg Config, deps Dependencies, opts ...Option) (*Server, error) {
	if deps.ConnectionToken == "" || deps.Metrics == nil || deps.Runtime == nil || deps.Registry == nil || cfg.Version == "" {
		return nil, errors.New("the Snapflow API connection token, metrics, registry, runtime, and version are required")
	}
	logger := newOptions(opts).logger.With(slog.String("component", serverComponentName))
	return &Server{
		logger:          logger,
		cfg:             cfg,
		connectionToken: deps.ConnectionToken,
		registry:        deps.Registry,
		handlers:        &handlers{logger: logger, metrics: deps.Metrics, runtime: deps.Runtime, version: cfg.Version},
	}, nil
}

func (server *Server) Prepare(ctx context.Context) error {
	server.mu.Lock()
	defer server.mu.Unlock()
	if server.httpServer != nil {
		return errors.New("the Snapflow API server is already prepared")
	}
	httpServer := &http.Server{
		Addr:    net.JoinHostPort(contract.Host, strconv.Itoa(server.cfg.Port)),
		Handler: server.routes(),
	}
	httpserver.ApplyTimeouts(httpServer)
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
	httpServer.BaseContext = func(net.Listener) context.Context { return ctx }
	served := make(chan error, 1)
	go func() { served <- serve(httpServer, listener) }()
	select {
	case err := <-served:
		return err
	case <-ctx.Done():
	}
	shutdownContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
	defer cancel()
	return errors.Join(httpServer.Shutdown(shutdownContext), <-served)
}

func serve(httpServer *http.Server, listener net.Listener) error {
	if err := httpServer.Serve(listener); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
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
