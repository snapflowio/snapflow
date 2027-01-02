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

package vm

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const secretInjectionTimeout = 30 * time.Second

func (v *VM) InjectSecrets(ctx context.Context, process vmm.Process, values map[string]string, client *controlclient.Client) error {
	if !v.spec.RequiresSecretEnv {
		if len(values) > 0 {
			return errors.New("instance does not declare a secret environment")
		}
		return nil
	}
	if len(values) == 0 {
		return errors.New("instance requires secret environment values")
	}
	if err := (protocol.ApplySecretsRequest{Values: values}).Validate(); err != nil {
		return fmt.Errorf("validate instance secret environment: %w", err)
	}
	injectionCtx, cancel := context.WithTimeout(ctx, secretInjectionTimeout)
	defer cancel()
	if err := process.RetryWhileRunning(
		injectionCtx,
		func() error { return client.ApplySecrets(injectionCtx, values) },
		retryableGuestError,
	); err != nil {
		return fmt.Errorf("inject instance secret environment: %w", err)
	}
	return nil
}
