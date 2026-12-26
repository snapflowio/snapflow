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
	"golang.org/x/sync/errgroup"
)

const (
	listenNetwork       = "tcp"
	serverComponentName = "server"
)

type Dependencies struct {
	ConnectionToken string
	UpdateSocket    string
	Metrics         metricsCollector
	Registry        prometheus.Gatherer
	Runtime         runtimeHealth
	Updates         machineUpdates
	Guests          guestPreparer
	Jobs            jobDrainer
	GPUs            machineGPUs
}

type endpoint struct {
	server   *http.Server
	listener net.Listener
}

type Server struct {
	connectionToken string
	updateSocket    string
	registry        prometheus.Gatherer
	handlers        *handlers
	mu              sync.Mutex
	prepared        bool
	endpoints       []endpoint
}

func New(version string, deps Dependencies) *Server {
	logger := slog.Default().With(slog.String("component", serverComponentName))
	return &Server{
		connectionToken: deps.ConnectionToken,
		updateSocket:    deps.UpdateSocket,
		registry:        deps.Registry,
		handlers: &handlers{
			logger: logger, metrics: deps.Metrics, runtime: deps.Runtime, updates: deps.Updates, guests: deps.Guests,
			jobs: deps.Jobs, gpus: deps.GPUs, version: version,
		},
	}
}

func (server *Server) Prepare(ctx context.Context) error {
	server.mu.Lock()
	defer server.mu.Unlock()
	if server.prepared {
		return errors.New("the Snapflow API server is already prepared")
	}
	address := net.JoinHostPort(contract.Host, strconv.Itoa(contract.Port))
	listener, err := (&net.ListenConfig{}).Listen(ctx, listenNetwork, address)
	if err != nil {
		return fmt.Errorf("listen on Snapflow API address %s: %w", address, err)
	}
	updateListener, err := listenUpdateSocket(ctx, server.updateSocket)
	if err != nil {
		return errors.Join(err, listener.Close())
	}
	server.prepared = true
	server.endpoints = []endpoint{
		{server: &http.Server{Addr: address, Handler: server.routes()}, listener: listener},
		{server: &http.Server{Handler: server.handlers.updateRoutes()}, listener: updateListener},
	}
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
	endpoints := server.endpoints
	server.endpoints = nil
	server.mu.Unlock()
	if len(endpoints) == 0 {
		return errors.New("the Snapflow API server is not prepared")
	}
	group, groupContext := errgroup.WithContext(ctx)
	for _, served := range endpoints {
		group.Go(func() error { return httpserver.Serve(groupContext, served.server, served.listener) })
	}
	return group.Wait()
}

func (server *Server) Close() error {
	server.mu.Lock()
	endpoints := server.endpoints
	server.endpoints = nil
	server.mu.Unlock()
	var closeErr error
	for _, served := range endpoints {
		if err := served.listener.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
			closeErr = errors.Join(closeErr, fmt.Errorf("close Snapflow API listener: %w", err))
		}
	}
	return closeErr
}
