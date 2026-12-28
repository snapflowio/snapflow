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

package nethost

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"

	"github.com/snapflowio/microvm-go/internal/network/usernet"
)

const (
	hostName            = "snapflow-net"
	hostFailureExitCode = 1
)

type response struct {
	Error string
}

func Init() {
	if len(os.Args) == 0 || os.Args[0] != hostName {
		return
	}
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	if err := host(context.Background(), logger); err != nil {
		logger.Error("the network process stopped with an error", "error", err)
		os.Exit(hostFailureExitCode)
	}
	os.Exit(0)
}

func host(ctx context.Context, logger *slog.Logger) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	requests := json.NewDecoder(os.Stdin)
	var sockets usernet.Sockets
	if err := requests.Decode(&sockets); err != nil {
		return fmt.Errorf("read the network request: %w", err)
	}
	router := usernet.NewRouter(usernet.RouterConfig{ResolverSocket: sockets.Resolver, Echo: echo, Logger: logger})
	server, err := router.Listen(ctx, sockets)
	if err := answer(err); err != nil {
		return err
	}
	go func() {
		defer cancel()
		if _, err := io.Copy(io.Discard, os.Stdin); err != nil {
			logger.Debug("the network process lost its parent", "error", err)
		}
	}()
	return server.Serve(ctx)
}

func answer(failure error) error {
	var result response
	if failure != nil {
		result.Error = failure.Error()
	}
	if err := json.NewEncoder(os.Stdout).Encode(result); err != nil {
		return errors.Join(failure, fmt.Errorf("answer the network request: %w", err))
	}
	return failure
}
