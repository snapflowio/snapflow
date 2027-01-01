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
	"fmt"

	"github.com/snapflowio/microvm-go"
)

func smoke(ctx context.Context, arguments []string) (returnErr error) {
	var instance instanceFlags
	flags := newFlagSet("smoke")
	instance.register(flags)
	if err := flags.Parse(arguments); err != nil {
		return errors.Join(errUsage, err)
	}
	if err := instance.validate(); err != nil {
		return err
	}
	current, err := openSession(ctx, instance.sessionFlags)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, current.close(ctx)) }()
	id, err := timed("create", func() (string, error) { return current.create(ctx, instance) })
	if err != nil {
		return err
	}
	instances := current.engine.Instances()
	start := func() error { return instances.Start(ctx, id, microvm.StartRequest{}) }
	features := current.engine.Features()
	phases := []struct {
		name      string
		supported bool
		run       func() error
	}{
		{"start", true, start},
		{"stop", true, func() error { return instances.Stop(ctx, id, microvm.StopRequest{}) }},
		{"restart", true, start},
		{"pause", features.Pause, func() error { return instances.Pause(ctx, id) }},
		{"resume", features.Pause, func() error { return instances.Resume(ctx, id) }},
		{"standby", features.Snapshot, func() error { return instances.Standby(ctx, id) }},
		{"restore", features.Restore, start},
		{"fork", features.Fork, func() error {
			_, err := current.fork(ctx, id)
			return err
		}},
	}
	for _, phase := range phases {
		if !phase.supported {
			if _, err := fmt.Printf("%-*s %s\n", phaseColumnWidth, phase.name, outcomeUnsupported); err != nil {
				return err
			}
			continue
		}
		if err := timedStep(phase.name, phase.run); err != nil {
			return err
		}
	}
	return nil
}
