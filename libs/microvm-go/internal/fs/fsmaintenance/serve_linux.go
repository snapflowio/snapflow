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

//go:build linux

package fsmaintenance

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	serveReadHeaderTimeout = 10 * time.Second
	operationPathValue     = "operation"
	alreadyClaimed         = "the filesystem maintenance operation was already served"
)

type Handler func(operation Operation, request *http.Request) Result

type maintenanceHandler struct {
	platform guestconfig.Platform
	run      Handler
	claimed  atomic.Bool
	result   chan error
}

func Serve(listener net.Listener, platform guestconfig.Platform, run Handler) error {
	handler := &maintenanceHandler{platform: platform, run: run, result: make(chan error, 1)}
	mux := http.NewServeMux()
	mux.Handle(http.MethodPost+" "+operationPattern, handler)
	server := &http.Server{Handler: mux, ReadHeaderTimeout: serveReadHeaderTimeout}
	served := make(chan error, 1)
	go func() {
		served <- server.Serve(listener)
	}()
	select {
	case operationErr := <-handler.result:
		return errors.Join(operationErr, server.Shutdown(context.Background()))
	case serveErr := <-served:
		return fmt.Errorf("serve filesystem maintenance: %w", serveErr)
	}
}

func (handler *maintenanceHandler) ServeHTTP(writer http.ResponseWriter, request *http.Request) {
	if !handler.claimed.CompareAndSwap(false, true) {
		http.Error(writer, alreadyClaimed, http.StatusConflict)
		return
	}
	operation := Operation(request.PathValue(operationPathValue))
	writer.Header().Set(contentTypeHeader, resultContentType)
	result := handler.runWithProgress(operation, writer, request)
	var operationErr error
	if result.Error != "" {
		operationErr = errors.New(result.Error)
	}
	if err := json.NewEncoder(writer).Encode(result); err != nil {
		operationErr = errors.Join(operationErr, fmt.Errorf("write filesystem maintenance result: %w", err))
	}
	handler.result <- operationErr
}

func (handler *maintenanceHandler) runWithProgress(operation Operation, writer http.ResponseWriter, request *http.Request) Result {
	controller := http.NewResponseController(writer)
	duplexErr := controller.EnableFullDuplex()
	writer.WriteHeader(http.StatusOK)
	switch {
	case !operation.Valid():
		return Result{Error: fmt.Sprintf("unsupported filesystem maintenance operation %q", operation)}
	case duplexErr != nil:
		return Result{Error: fmt.Sprintf("stream filesystem maintenance progress: %v", duplexErr)}
	}
	ctx, cancel := context.WithCancelCause(request.Context())
	reported := make(chan error, 1)
	go func() {
		err := reportProgress(ctx, handler.platform, writer, controller.Flush)
		if err != nil {
			cancel(err)
		}
		reported <- err
	}()
	result := handler.run(operation, request.WithContext(ctx))
	cancel(nil)
	if err := <-reported; err != nil {
		return Result{Error: err.Error(), Output: result.Output}
	}
	return result
}
