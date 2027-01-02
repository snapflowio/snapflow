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
	"net/http"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const (
	guestLivenessInterval  = time.Second
	guestReadinessBackstop = 5 * time.Minute
)

type guestLiveness interface {
	Ready(ctx context.Context) error
}

func (v *VM) WaitForServices(ctx context.Context, process vmm.Process, liveness guestLiveness) error {
	services := healthCheckedServices(v.spec.GuestServices)
	if len(services) == 0 {
		return nil
	}
	if err := retryWhileGuestLives(ctx, process, liveness, func(readinessCtx context.Context) error {
		return probeGuestServices(readinessCtx, v.spec, services)
	}); err != nil {
		return v.WithGuestConsole(ctx, fmt.Errorf("wait for guest service readiness: %w", err))
	}
	return nil
}

func retryWhileGuestLives(ctx context.Context, process vmm.Process, liveness guestLiveness, probe func(context.Context) error) error {
	backstopCtx, cancel := context.WithTimeout(ctx, guestReadinessBackstop)
	defer cancel()
	readinessCtx, watchdog := stallwatch.Watch(backstopCtx, guestReadinessTimeout)
	defer watchdog.Stop()

	checkedAt := time.Now()
	err := process.RetryWhileRunning(readinessCtx, func() error {
		probeErr := probe(readinessCtx)
		if probeErr == nil || time.Since(checkedAt) < guestLivenessInterval {
			return probeErr
		}
		checkedAt = time.Now()
		if livenessErr := liveness.Ready(readinessCtx); livenessErr != nil {
			return errors.Join(probeErr, livenessErr)
		}
		watchdog.Progress()
		return probeErr
	}, retryableGuestError)
	return watchdog.Err(err)
}

func healthCheckedServices(services []guest.Service) []guest.Service {
	result := make([]guest.Service, 0, len(services))
	for _, service := range services {
		if service.HealthPath != "" {
			result = append(result, service)
		}
	}
	return result
}

func probeGuestServices(ctx context.Context, spec vmspec.Spec, services []guest.Service) error {
	for _, service := range services {
		if err := probeGuestService(ctx, spec, service); err != nil {
			return fmt.Errorf("probe guest service %q: %w", service.Name, err)
		}
	}
	return nil
}

func probeGuestService(ctx context.Context, spec vmspec.Spec, service guest.Service) error {
	client := &http.Client{Transport: vmsocket.HTTPTransport(vmsocket.VSockEndpoint(spec.VsockSocket, int(service.Port)))}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+service.Name+".guest.internal"+service.HealthPath, nil)
	if err != nil {
		return fmt.Errorf("create health request: %w", err)
	}
	if service.AuthHeader != "" {
		token := spec.GuestServiceTokens[service.Name]
		if token == "" {
			return fmt.Errorf("guest service credential is unavailable")
		}
		request.Header.Set(service.AuthHeader, service.AuthorizationValue(token))
	}
	response, err := client.Do(request)
	if err != nil {
		return fmt.Errorf("send health request: %w", err)
	}
	closeErr := response.Body.Close()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return errors.Join(fmt.Errorf("health request returned %s", response.Status), closeErr)
	}
	if closeErr != nil {
		return fmt.Errorf("close health response: %w", closeErr)
	}
	return nil
}
