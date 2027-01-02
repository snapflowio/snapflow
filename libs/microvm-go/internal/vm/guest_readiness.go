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

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	guestReadinessTimeout    = 30 * time.Second
	guestLivenessPingTimeout = 2 * time.Second
)

func (v *VM) WaitForGuest(ctx context.Context) error {
	client, err := controlclient.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
	if err != nil {
		return fmt.Errorf("create instance readiness client: %w", err)
	}
	defer client.Close()
	return v.WaitForGuestWith(ctx, v.Process(ctx), client)
}

func (v *VM) WaitForGuestWith(ctx context.Context, process vmm.Process, client *controlclient.Client) error {
	readinessCtx, cancel := context.WithTimeout(ctx, guestReadinessTimeout)
	defer cancel()

	if err := process.RetryWhileRunning(
		readinessCtx,
		func() error { return client.Ready(readinessCtx) },
		retryableGuestError,
	); err != nil {
		return v.WithGuestConsole(ctx, fmt.Errorf("wait for instance guest readiness: %w", err))
	}
	session, err := client.Session(readinessCtx)
	if err != nil {
		return fmt.Errorf("read negotiated guest identity: %w", err)
	}
	if session.InstanceID != v.spec.ID ||
		session.InstanceID != v.spec.Artifact.InstanceID ||
		session.GenerationID != v.spec.GenerationID {
		return fmt.Errorf("negotiated guest identity does not match runtime metadata")
	}
	return nil
}

func (v *VM) PingGuest(ctx context.Context) error {
	client, err := controlclient.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
	if err != nil {
		return fmt.Errorf("create instance liveness client: %w", err)
	}
	defer client.Close()
	pingCtx, cancel := context.WithTimeout(ctx, guestLivenessPingTimeout)
	defer cancel()
	err = client.Ready(pingCtx)
	var problem *guest.ControlProblem
	if err == nil || errors.As(err, &problem) {
		return nil
	}
	return fmt.Errorf("ping the instance guest: %w", err)
}
