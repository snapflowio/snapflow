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

	"github.com/snapflowio/microvm-go/engine"
)

type instanceAction func(ctx context.Context, instances engine.Instances, id string) error

func instanceCommand(name string, action instanceAction) command {
	return func(ctx context.Context, arguments []string) (returnErr error) {
		var target sessionFlags
		flags := newFlagSet(name)
		target.register(flags)
		if err := flags.Parse(arguments); err != nil {
			return errors.Join(errUsage, err)
		}
		if flags.NArg() != 1 {
			return fmt.Errorf("%w: %s takes exactly one instance ID", errUsage, name)
		}
		current, err := openSession(ctx, target)
		if err != nil {
			return err
		}
		defer func() { returnErr = errors.Join(returnErr, current.close(ctx)) }()
		return action(ctx, current.engine.Instances(), flags.Arg(0))
	}
}
