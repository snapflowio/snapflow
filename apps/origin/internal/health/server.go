// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package health

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"

	"github.com/snapflowio/common-go/pkg/httpserver"
)

const (
	livenessPath  = "/healthz"
	readinessPath = "/readyz"
	tcpNetwork    = "tcp"
)

type Connections interface {
	ConnectedEdges() int32
}

type Server struct {
	address     string
	connections Connections
}

func New(address string, connections Connections) (*Server, error) {
	if address == "" || connections == nil {
		return nil, errors.New("health server requires an address and a connection source")
	}
	return &Server{address: address, connections: connections}, nil
}

func (server *Server) Run(ctx context.Context) error {
	mux := http.NewServeMux()
	mux.HandleFunc(livenessPath, func(writer http.ResponseWriter, _ *http.Request) {
		writer.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc(readinessPath, func(writer http.ResponseWriter, _ *http.Request) {
		if server.connections.ConnectedEdges() == 0 {
			writer.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		writer.WriteHeader(http.StatusOK)
	})
	var listenConfig net.ListenConfig
	listener, err := listenConfig.Listen(ctx, tcpNetwork, server.address)
	if err != nil {
		return fmt.Errorf("listen for health checks: %w", err)
	}
	return httpserver.Serve(ctx, &http.Server{Handler: mux}, listener)
}
