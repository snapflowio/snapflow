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

package controlclient

import (
	"context"
	"fmt"
	"net/http"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

func (c *Client) StopWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	if err := request.Validate(); err != nil {
		return guest.Termination{}, fmt.Errorf("validate workload stop: %w", err)
	}
	var termination guest.Termination
	if err := c.exchange(ctx, c.lifecycleHTTP, http.MethodPost, guest.ProtocolPath(protocol.WorkloadStopRoute), request, &termination); err != nil {
		return guest.Termination{}, err
	}
	accepted, err := guestlog.AcceptTermination(termination)
	if err != nil {
		return guest.Termination{}, fmt.Errorf("the guest reported an invalid workload termination: %w", err)
	}
	return accepted, nil
}

func (c *Client) KillWorkload(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(protocol.WorkloadKillRoute), nil)
}

func (c *Client) SaveWorkload(ctx context.Context, phase guest.SavePhase) error {
	request := guest.WorkloadSaveRequest{Phase: phase}
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate workload save: %w", err)
	}
	return c.exchange(ctx, c.lifecycleHTTP, http.MethodPost, guest.ProtocolPath(protocol.WorkloadSaveRoute), request, nil)
}

func (c *Client) PodStatus(ctx context.Context, containers []string) (guest.PodStatus, error) {
	var status guest.PodStatus
	if err := c.exchange(ctx, c.http, http.MethodGet, guest.ProtocolPath(protocol.PodStatusRoute), nil, &status); err != nil {
		return guest.PodStatus{}, err
	}
	if err := acceptPodStatus(&status, containers); err != nil {
		return guest.PodStatus{}, fmt.Errorf("the guest reported an invalid pod status: %w", err)
	}
	return status, nil
}

func acceptPodStatus(status *guest.PodStatus, containers []string) error {
	if err := status.Validate(containers); err != nil {
		return err
	}
	for index := range status.Containers {
		container := &status.Containers[index]
		if container.Termination == nil {
			continue
		}
		termination, err := guestlog.AcceptTermination(*container.Termination)
		if err != nil {
			return fmt.Errorf("container %q: %w", container.Name, err)
		}
		container.Termination = &termination
	}
	return nil
}

func (c *Client) PodStats(ctx context.Context, containers []string) (guest.PodStats, error) {
	var stats guest.PodStats
	if err := c.exchange(ctx, c.http, http.MethodGet, guest.ProtocolPath(protocol.PodStatsRoute), nil, &stats); err != nil {
		return guest.PodStats{}, err
	}
	if err := stats.Validate(containers); err != nil {
		return guest.PodStats{}, fmt.Errorf("the guest reported invalid pod stats: %w", err)
	}
	return stats, nil
}

func (c *Client) RestartContainer(ctx context.Context, name string) error {
	request := guest.ContainerRestartRequest{Container: name}
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate container restart: %w", err)
	}
	return c.exchange(ctx, c.lifecycleHTTP, http.MethodPost, guest.ProtocolPath(protocol.ContainerRestartRoute), request, nil)
}
