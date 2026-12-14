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

package guestcontrol

import (
	"context"
	"fmt"
	"net/http"

	"github.com/snapflowio/microvm-go/guest"
)

func (c *Client) StopWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	if err := request.Validate(); err != nil {
		return guest.Termination{}, fmt.Errorf("validate workload stop: %w", err)
	}
	var termination guest.Termination
	if err := c.exchange(ctx, c.lifecycleHTTP, http.MethodPost, guest.ProtocolPath(WorkloadStopRoute), request, &termination); err != nil {
		return guest.Termination{}, err
	}
	return termination, nil
}

func (c *Client) KillWorkload(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(WorkloadKillRoute), nil)
}

func (c *Client) SaveWorkload(ctx context.Context, phase guest.SavePhase) error {
	request := guest.WorkloadSaveRequest{Phase: phase}
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate workload save: %w", err)
	}
	return c.exchange(ctx, c.lifecycleHTTP, http.MethodPost, guest.ProtocolPath(WorkloadSaveRoute), request, nil)
}

func (c *Client) WorkloadReadiness(ctx context.Context) (guest.WorkloadReadinessStatus, error) {
	var status guest.WorkloadReadinessStatus
	if err := c.exchange(ctx, c.http, http.MethodGet, guest.ProtocolPath(WorkloadReadinessRoute), nil, &status); err != nil {
		return guest.WorkloadReadinessStatus{}, err
	}
	return status, nil
}
