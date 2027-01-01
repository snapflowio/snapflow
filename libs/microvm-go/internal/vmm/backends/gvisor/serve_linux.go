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

package gvisor

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	unixNetwork        = "unix"
	infoRoute          = "/info"
	shutdownRoute      = "/shutdown"
	requestReadTimeout = 5 * time.Second
	closeTimeout       = 5 * time.Second
)

type server struct {
	http    *http.Server
	guest   net.Listener
	sandbox *runningSandbox
	logger  *slog.Logger
}

func serve(ctx context.Context, guestSocket string, sandbox *runningSandbox, logger *slog.Logger) (*server, error) {
	apiSocket := os.NewFile(jail.ContainedAPISocketFileDescriptor, "api-socket")
	monitor, err := net.FileListener(apiSocket)
	if err := errors.Join(err, apiSocket.Close()); err != nil {
		return nil, fmt.Errorf("serve the API socket: %w", err)
	}
	guest, err := (&net.ListenConfig{}).Listen(ctx, unixNetwork, guestSocket)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("listen on the guest socket: %w", err), monitor.Close())
	}
	serving := &server{guest: guest, sandbox: sandbox, logger: logger}
	routes := http.NewServeMux()
	routes.HandleFunc(http.MethodGet+" "+infoRoute, serving.info)
	routes.HandleFunc(http.MethodPost+" "+shutdownRoute, serving.shutdown)
	serving.http = &http.Server{Handler: routes, ReadHeaderTimeout: requestReadTimeout}
	go func() {
		if err := serving.http.Serve(monitor); !errors.Is(err, http.ErrServerClosed) {
			logger.Error("the API socket stopped", "error", err)
			sandbox.requestStop()
		}
	}()
	go serving.proxyGuest(ctx)
	return serving, nil
}

func (s *server) proxyGuest(ctx context.Context) {
	if err := vmsocket.ServeProxy(ctx, s.guest, dialGuest, s.logger); err != nil {
		s.logger.Error("the guest socket stopped", "error", err)
		s.sandbox.requestStop()
	}
}

func (s *server) info(writer http.ResponseWriter, _ *http.Request) {
	if _, err := fmt.Fprint(writer, vmm.VMStateRunning); err != nil {
		s.logger.Warn("could not answer an information request", "error", err)
	}
}

func (s *server) shutdown(writer http.ResponseWriter, _ *http.Request) {
	writer.WriteHeader(http.StatusNoContent)
	s.sandbox.requestStop()
}

func (s *server) close(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), closeTimeout)
	defer cancel()
	return errors.Join(s.http.Shutdown(ctx), s.guest.Close())
}
