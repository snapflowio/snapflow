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

package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"

	"github.com/snapflowio/microvm-go/reexec"
)

const (
	exitFailure = 1
	exitUsage   = 2
)

var errUsage = errors.New("usage: hcsctl <preflight|gpus|run|prove> [flags]")

func main() {
	reexec.Init()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	err := dispatch(ctx, os.Args[1:])
	stop()
	if err == nil {
		return
	}
	if _, writeErr := fmt.Fprintln(os.Stderr, "hcsctl:", err); writeErr != nil {
		os.Exit(exitFailure)
	}
	if errors.Is(err, errUsage) || errors.Is(err, flag.ErrHelp) {
		os.Exit(exitUsage)
	}
	os.Exit(exitFailure)
}

func dispatch(ctx context.Context, arguments []string) error {
	if len(arguments) == 0 {
		return errUsage
	}
	switch arguments[0] {
	case "preflight":
		return errors.Join(checkHost(), proveNetworkProcess(ctx))
	case "gpus":
		return listGPUs()
	case "run":
		return run(ctx, arguments[1:])
	case "prove":
		return prove(ctx, arguments[1:])
	default:
		return fmt.Errorf("%w: unknown command %q", errUsage, arguments[0])
	}
}
