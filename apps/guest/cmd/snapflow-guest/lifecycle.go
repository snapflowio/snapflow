// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync"

	"github.com/snapflowio/common-go/pkg/httpserver"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/unixsocket"
	"github.com/snapflowio/microvm-go/guest"
)

const maxWorkloadBytes = 4 << 20

type lifecycleServer struct {
	logger     *slog.Logger
	socketPath string
	mu         sync.Mutex
	applied    map[string]struct{}
}

func newLifecycleServer(logger *slog.Logger, socketPath string) *lifecycleServer {
	return &lifecycleServer{
		logger:     logger.With(slog.String("component", "lifecycle")),
		socketPath: socketPath,
		applied:    make(map[string]struct{}),
	}
}

func (s *lifecycleServer) Run(ctx context.Context) error {
	listener, err := unixsocket.Listen(ctx, s.socketPath)
	if err != nil {
		return fmt.Errorf("listen on the lifecycle socket: %w", err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST "+guest.LifecycleOperationPath(guest.LifecycleOperationWorkload), s.applyWorkload)
	if err := httpserver.Serve(ctx, &http.Server{Handler: mux}, listener); err != nil {
		return fmt.Errorf("serve lifecycle socket: %w", err)
	}
	return nil
}

func (s *lifecycleServer) applyWorkload(writer http.ResponseWriter, request *http.Request) {
	var workload guest.Workload
	decoder := json.NewDecoder(http.MaxBytesReader(writer, request.Body, maxWorkloadBytes))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&workload); err != nil {
		http.Error(writer, "workload request is invalid", http.StatusBadRequest)
		return
	}
	if err := validateEnvironment(workload.Env); err != nil {
		http.Error(writer, err.Error(), http.StatusBadRequest)
		return
	}
	if err := s.apply(workload.Env); err != nil {
		s.logger.Error("Failed to apply workload environment", "error", err)
		http.Error(writer, "workload environment could not be applied", http.StatusInternalServerError)
		return
	}
	guestenv.SetContainers(workload.Containers)
	s.logger.Debug("Applied workload", "variables", len(workload.Env), "containers", len(workload.Containers))
	writer.WriteHeader(http.StatusNoContent)
}

func (s *lifecycleServer) apply(env map[string]string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for name := range s.applied {
		if _, kept := env[name]; kept {
			continue
		}
		if err := os.Unsetenv(name); err != nil {
			return fmt.Errorf("unset %s: %w", name, err)
		}
		delete(s.applied, name)
	}
	for name, value := range env {
		if err := os.Setenv(name, value); err != nil {
			return fmt.Errorf("set %s: %w", name, err)
		}
		s.applied[name] = struct{}{}
	}
	return nil
}

func validateEnvironment(env map[string]string) error {
	for name, value := range env {
		if strings.TrimSpace(name) == "" || strings.ContainsAny(name, "=\x00") {
			return fmt.Errorf("environment variable name %q is invalid", name)
		}
		if strings.ContainsRune(value, 0) {
			return fmt.Errorf("environment variable %q contains a NUL byte", name)
		}
	}
	return nil
}
