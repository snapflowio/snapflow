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
	"encoding/json"
	"errors"
	"os"

	"github.com/snapflowio/microvm-go"
)

func run(ctx context.Context, arguments []string) (returnErr error) {
	var instance instanceFlags
	flags := newFlagSet("run")
	instance.register(flags)
	withFork := flags.Bool("fork", false, "also fork the running instance")
	withStandby := flags.Bool("standby", false, "put the instance on standby and restore it before waiting")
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
	id, err := current.create(ctx, instance)
	if err != nil {
		return err
	}
	instances := current.engine.Instances()
	if err := instances.Start(ctx, id, microvm.StartRequest{}); err != nil {
		return err
	}
	if *withStandby {
		if err := instances.Standby(ctx, id); err != nil {
			return err
		}
		if err := instances.Start(ctx, id, microvm.StartRequest{}); err != nil {
			return err
		}
	}
	if *withFork {
		if _, err := current.fork(ctx, id); err != nil {
			return err
		}
	}
	observation, err := instances.Observe(ctx, id)
	if err != nil {
		return err
	}
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(observation); err != nil {
		return err
	}
	<-ctx.Done()
	return nil
}
