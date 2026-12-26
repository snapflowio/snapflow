// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package usernet

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"time"
)

const controlHeaderTimeout = 10 * time.Second

type Server struct {
	router  *Router
	control net.Listener
	streams net.Listener
}

func (r *Router) Listen(ctx context.Context, sockets Sockets) (*Server, error) {
	var listenConfig net.ListenConfig
	control, err := listenConfig.Listen(ctx, unixNetwork, sockets.Control)
	if err != nil {
		return nil, fmt.Errorf("listen on the network control socket: %w", err)
	}
	streams, err := listenConfig.Listen(ctx, unixNetwork, sockets.Streams)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("listen on the network stream socket: %w", err), control.Close())
	}
	return &Server{router: r, control: control, streams: streams}, nil
}

func (server *Server) Serve(ctx context.Context) error {
	control := &http.Server{Handler: server.router.controlHandler(), ReadHeaderTimeout: controlHeaderTimeout}
	streams, closed := make(chan error, 1), make(chan error, 1)
	go func() { streams <- server.router.serveStreams(server.streams) }() //nolint:contextcheck // sandbox streams live as long as their sandbox network
	stop := context.AfterFunc(ctx, func() { closed <- control.Close() })
	failure := control.Serve(server.control)
	if errors.Is(failure, http.ErrServerClosed) {
		failure = nil
	}
	failure = errors.Join(failure, closeIgnoringClosed(server.streams), <-streams)
	if stop() {
		return failure
	}
	return errors.Join(failure, <-closed)
}
