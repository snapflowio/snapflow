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

package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/reexec"
)

const (
	exitFailure = 1
	exitUsage   = 2
)

const (
	outcomeOK          = "ok"
	outcomeFailed      = "failed"
	outcomeUnsupported = "unsupported"
)

var errUsage = errors.New("usage: microvmctl <doctor|run|ls|stop|destroy|smoke|bundles> [flags] [instance ID | bundle files]")

type command func(ctx context.Context, arguments []string) error

func main() {
	reexec.Init()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := dispatch(ctx, os.Args[1:])
	stop()
	if err == nil {
		return
	}
	if _, writeErr := fmt.Fprintln(os.Stderr, "microvmctl:", err); writeErr != nil {
		os.Exit(exitFailure)
	}
	if errors.Is(err, errUsage) || errors.Is(err, flag.ErrHelp) {
		os.Exit(exitUsage)
	}
	os.Exit(exitFailure)
}

func dispatch(ctx context.Context, arguments []string) error {
	commands := map[string]command{
		"doctor": doctor,
		"run":    run,
		"ls":     list,
		"stop": instanceCommand("stop", func(ctx context.Context, instances engine.Instances, id string) error {
			return instances.Stop(ctx, id, microvm.StopRequest{})
		}),
		"destroy": instanceCommand("destroy", func(ctx context.Context, instances engine.Instances, id string) error {
			return instances.Destroy(ctx, id)
		}),
		"smoke":   smoke,
		"bundles": bundles,
	}
	if len(arguments) == 0 {
		return errUsage
	}
	selected, found := commands[arguments[0]]
	if !found {
		return fmt.Errorf("%w: unknown command %q", errUsage, arguments[0])
	}
	return selected(ctx, arguments[1:])
}
