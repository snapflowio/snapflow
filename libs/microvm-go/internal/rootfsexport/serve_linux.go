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

package rootfsexport

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"sync/atomic"
	"time"
)

const (
	serveReadHeaderTimeout = 10 * time.Second
	serveShutdownTimeout   = 30 * time.Second
	exportAlreadyClaimed   = "the root filesystem export was already served"
)

type exportHandler struct {
	root    string
	claimed atomic.Bool
	result  chan error
}

func Serve(listener net.Listener, root string) error {
	handler := &exportHandler{root: root, result: make(chan error, 1)}
	mux := http.NewServeMux()
	mux.Handle(http.MethodGet+" "+Path, handler)
	server := &http.Server{Handler: mux, ReadHeaderTimeout: serveReadHeaderTimeout}
	served := make(chan error, 1)
	go func() {
		served <- server.Serve(listener)
	}()
	select {
	case exportErr := <-handler.result:
		shutdownCtx, cancel := context.WithTimeout(context.Background(), serveShutdownTimeout)
		defer cancel()
		return errors.Join(exportErr, server.Shutdown(shutdownCtx))
	case serveErr := <-served:
		return fmt.Errorf("serve root filesystem export: %w", serveErr)
	}
}

func (handler *exportHandler) ServeHTTP(writer http.ResponseWriter, _ *http.Request) {
	if !handler.claimed.CompareAndSwap(false, true) {
		http.Error(writer, exportAlreadyClaimed, http.StatusConflict)
		return
	}
	contentBytes, err := MeasureArchive(handler.root)
	if err != nil {
		http.Error(writer, err.Error(), http.StatusInternalServerError)
		handler.result <- err
		return
	}
	writer.Header().Set(trailerHeader, StatusTrailer)
	writer.Header().Set(contentTypeHeader, ContentType)
	writer.Header().Set(ContentBytesHeader, strconv.FormatInt(contentBytes, 10))
	writer.WriteHeader(http.StatusOK)
	exportErr := WriteArchive(handler.root, writer)
	status := StatusComplete
	if exportErr != nil {
		status = exportErr.Error()
	}
	writer.Header().Set(StatusTrailer, status)
	handler.result <- exportErr
}
