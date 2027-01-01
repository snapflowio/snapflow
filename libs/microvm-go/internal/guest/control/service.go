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

package guestcontrol

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/mdlayher/vsock"
	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	controlReadHeaderTimeout = 10 * time.Second
	controlIdleTimeout       = 60 * time.Second
	controlShutdownTimeout   = 10 * time.Second
	controlMaximumHeaderSize = 64 * 1024
)

type ListenerFactory func() (net.Listener, error)

type Service struct {
	server   *http.Server
	listener net.Listener
	errors   chan error
	done     chan struct{}

	closeOnce sync.Once
	closeErr  error
	closing   atomic.Bool
}

func StartService(store *guestconfig.Store, listen ListenerFactory, logger *slog.Logger, pod PodController, logs LogReader) (*Service, error) {
	if store == nil {
		return nil, fmt.Errorf("guest init configuration store is required")
	}
	if listen == nil {
		return nil, fmt.Errorf("guest init listener factory is required")
	}
	controlServer, err := NewServer(store, logger, pod, logs)
	if err != nil {
		return nil, fmt.Errorf("create instance control server: %w", err)
	}
	listener, err := listen()
	if err != nil {
		return nil, fmt.Errorf("listen for instance control: %w", err)
	}
	return serve(controlServer.Handler(), listener), nil
}

func serve(handler http.Handler, listener net.Listener) *Service {
	service := &Service{
		server: &http.Server{
			Handler:           handler,
			ReadHeaderTimeout: controlReadHeaderTimeout,
			IdleTimeout:       controlIdleTimeout,
			MaxHeaderBytes:    controlMaximumHeaderSize,
		},
		listener: listener,
		errors:   make(chan error, 1),
		done:     make(chan struct{}),
	}
	go service.serve()
	return service
}

func ListenServicePort() (net.Listener, error) {
	return Listen(Port)
}

func Listen(port uint32) (net.Listener, error) {
	listener, err := ListenPort(port)
	if err != nil {
		return nil, err
	}
	if _, provided := listener.(*net.UnixListener); provided {
		return listener, nil
	}
	return machineOnlyListener{Listener: listener}, nil
}

func ListenPort(port uint32) (net.Listener, error) {
	provided, err := guestconfig.HostProvided()
	if err != nil {
		return nil, err
	}
	if provided {
		return (&net.ListenConfig{}).Listen(context.Background(), "unix", guestconfig.ProvidedPortPath(port))
	}
	listener, err := vsock.Listen(port, nil)
	if err != nil {
		return nil, fmt.Errorf("listen on vsock port %d: %w", port, err)
	}
	return listener, nil
}

type machineOnlyListener struct {
	net.Listener
}

func (listener machineOnlyListener) Accept() (net.Conn, error) {
	for {
		conn, err := listener.Listener.Accept()
		if err != nil {
			return nil, err
		}
		if peer, ok := conn.RemoteAddr().(*vsock.Addr); ok && peer.ContextID == vsock.Host {
			return conn, nil
		}
		if err := conn.Close(); err != nil {
			return nil, fmt.Errorf("reject an instance control connection that is not from the machine: %w", err)
		}
	}
}

func (service *Service) Errors() <-chan error {
	return service.errors
}

func (service *Service) Close() error {
	service.closeOnce.Do(func() {
		service.closing.Store(true)
		ctx, cancel := context.WithTimeout(context.Background(), controlShutdownTimeout)
		defer cancel()
		shutdownErr := service.server.Shutdown(ctx)
		var forceCloseErr error
		if shutdownErr != nil {
			forceCloseErr = service.server.Close()
		}
		listenerErr := service.listener.Close()
		<-service.done
		if errors.Is(shutdownErr, http.ErrServerClosed) {
			shutdownErr = nil
		}
		if errors.Is(listenerErr, net.ErrClosed) {
			listenerErr = nil
		}
		if errors.Is(forceCloseErr, http.ErrServerClosed) {
			forceCloseErr = nil
		}
		service.closeErr = errors.Join(shutdownErr, forceCloseErr, listenerErr)
	})
	return service.closeErr
}

func (service *Service) serve() {
	defer close(service.done)
	err := service.server.Serve(service.listener)
	if err == nil || service.closing.Load() && (errors.Is(err, http.ErrServerClosed) || errors.Is(err, net.ErrClosed)) {
		return
	}
	service.errors <- fmt.Errorf("serve instance control API: %w", err)
}
