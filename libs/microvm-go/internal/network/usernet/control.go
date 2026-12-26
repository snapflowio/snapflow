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
	"encoding/json"
	"errors"
	"net/http"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

const (
	sandboxParameter = "name"
	readyRoute       = "/ready"
	machineRoute     = "/machine"
	sandboxRoute     = "/sandboxes/"
	sandboxPattern   = sandboxRoute + "{" + sandboxParameter + "}"
	resolvedSuffix   = "/resolved"
	readingSuffix    = "/reading"
)

func (r *Router) controlHandler() http.Handler {
	routes := http.NewServeMux()
	routes.HandleFunc(http.MethodGet+" "+readyRoute, func(writer http.ResponseWriter, _ *http.Request) {
		writer.WriteHeader(http.StatusNoContent)
	})
	routes.HandleFunc(http.MethodPut+" "+machineRoute, r.handleMachine)
	routes.HandleFunc(http.MethodPut+" "+sandboxPattern, r.handleConfigure)
	routes.HandleFunc(http.MethodDelete+" "+sandboxPattern, r.handleRemove)
	routes.HandleFunc(http.MethodPost+" "+sandboxPattern+resolvedSuffix, r.handleResolved)
	routes.HandleFunc(http.MethodGet+" "+sandboxPattern+readingSuffix, r.handleReading)
	return routes
}

func (r *Router) handleMachine(writer http.ResponseWriter, request *http.Request) {
	var upload Shape
	if !decode(writer, request, &upload) {
		return
	}
	upload.apply(r.upload)
	writer.WriteHeader(http.StatusNoContent)
}

func (r *Router) handleConfigure(writer http.ResponseWriter, request *http.Request) {
	var configured SandboxRequest
	if !decode(writer, request, &configured) {
		return
	}
	configured.Name = request.PathValue(sandboxParameter)
	conclude(writer, r.configure(context.WithoutCancel(request.Context()), configured))
}

func (r *Router) handleRemove(writer http.ResponseWriter, request *http.Request) {
	conclude(writer, r.remove(request.PathValue(sandboxParameter)))
}

func (r *Router) handleResolved(writer http.ResponseWriter, request *http.Request) {
	var entries []netpolicy.ResolvedAddress
	if !decode(writer, request, &entries) {
		return
	}
	sandbox, err := r.sandbox(request.PathValue(sandboxParameter))
	if err == nil {
		sandbox.allowResolved(entries)
	}
	conclude(writer, err)
}

func (r *Router) handleReading(writer http.ResponseWriter, request *http.Request) {
	sandbox, err := r.sandbox(request.PathValue(sandboxParameter))
	if err != nil {
		conclude(writer, err)
		return
	}
	if err := json.NewEncoder(writer).Encode(sandbox.reading()); err != nil {
		r.logger.Warn("could not answer a network reading", "error", err)
	}
}

func decode(writer http.ResponseWriter, request *http.Request, target any) bool {
	if err := json.NewDecoder(request.Body).Decode(target); err != nil {
		http.Error(writer, err.Error(), http.StatusBadRequest)
		return false
	}
	return true
}

func conclude(writer http.ResponseWriter, err error) {
	switch {
	case err == nil:
		writer.WriteHeader(http.StatusNoContent)
	case errors.Is(err, ErrSandboxUnknown):
		http.Error(writer, err.Error(), http.StatusNotFound)
	default:
		http.Error(writer, err.Error(), http.StatusInternalServerError)
	}
}
