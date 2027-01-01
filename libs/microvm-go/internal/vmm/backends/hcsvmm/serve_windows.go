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

//go:build windows

package hcsvmm

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	unixNetwork         = "unix"
	infoRoute           = "/info"
	shutdownRoute       = "/shutdown"
	cpuUsageRoute       = "/cpu-usage"
	requestReadTimeout  = 5 * time.Second
	closeRequestTimeout = 30 * time.Second
	decimalBase         = 10
)

type server struct {
	machine  *hcs.Machine
	http     *http.Server
	guest    net.Listener
	logger   *slog.Logger
	stopping atomic.Bool
}

func serve(ctx context.Context, machine *hcs.Machine, accepted request, logger *slog.Logger) (*server, error) {
	listen := net.ListenConfig{}
	monitor, err := listen.Listen(ctx, unixNetwork, accepted.MonitorSocket)
	if err != nil {
		return nil, fmt.Errorf("listen on the monitor socket: %w", err)
	}
	guest, err := listen.Listen(ctx, unixNetwork, accepted.GuestSocket)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("listen on the guest socket: %w", err), monitor.Close())
	}
	serving := &server{machine: machine, logger: logger, guest: guest}
	routes := http.NewServeMux()
	routes.HandleFunc(http.MethodGet+" "+infoRoute, serving.info)
	routes.HandleFunc(http.MethodPost+" "+shutdownRoute, serving.shutdown)
	routes.HandleFunc(http.MethodGet+" "+cpuUsageRoute, serving.cpuUsage)
	serving.http = &http.Server{Handler: routes, ReadHeaderTimeout: requestReadTimeout}
	go func() {
		if err := serving.http.Serve(monitor); !errors.Is(err, http.ErrServerClosed) {
			logger.Error("the monitor socket stopped", "error", err)
		}
	}()
	go serving.proxyGuest(ctx)
	return serving, nil
}

func (s *server) proxyGuest(ctx context.Context) {
	if err := vmsocket.ServeProxy(ctx, s.guest, s.machine.Dial, s.logger); err != nil {
		s.logger.Error("the guest socket stopped", "error", err)
	}
}

func (s *server) info(writer http.ResponseWriter, _ *http.Request) {
	if _, err := fmt.Fprint(writer, vmm.VMStateRunning); err != nil {
		s.logger.Warn("could not answer an information request", "error", err)
	}
}

func (s *server) shutdown(writer http.ResponseWriter, incoming *http.Request) {
	if err := s.stop(incoming.Context()); err != nil {
		http.Error(writer, err.Error(), http.StatusInternalServerError)
		return
	}
	writer.WriteHeader(http.StatusNoContent)
}

func (s *server) cpuUsage(writer http.ResponseWriter, incoming *http.Request) {
	used, err := s.machine.ProcessorTime(incoming.Context())
	if err != nil {
		http.Error(writer, err.Error(), http.StatusInternalServerError)
		return
	}
	if _, err := fmt.Fprint(writer, strconv.FormatInt(used.Microseconds(), decimalBase)); err != nil {
		s.logger.Warn("could not answer a CPU usage request", "error", err)
	}
}

func (s *server) stop(ctx context.Context) error {
	s.stopping.Store(true)
	if _, err := s.machine.Stop(context.WithoutCancel(ctx)); err != nil {
		return err
	}
	return s.machine.Close(ctx)
}

func (s *server) stopOnRequest(ctx context.Context, requests <-chan error) {
	select {
	case err := <-requests:
		if err != nil {
			s.logger.Error("stop requests are no longer received", "error", err)
			return
		}
		if err := s.stop(ctx); err != nil {
			s.logger.Error("could not stop the microVM on request", "error", err)
		}
	case <-s.machine.Exited():
	}
}

func (s *server) stopRequested() bool {
	return s.stopping.Load()
}

func (s *server) close(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), closeRequestTimeout)
	defer cancel()
	return errors.Join(s.http.Shutdown(ctx), s.guest.Close())
}
