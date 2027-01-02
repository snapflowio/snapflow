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

//go:build linux

package services

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/guest"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/guest/init/components"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"

	"github.com/snapflowio/microvm-go/internal/guest/control"
)

type Services struct {
	Ctx        context.Context
	cancel     context.CancelCauseFunc
	failures   chan error
	control    *guestcontrol.Service
	logs       *guestcontrol.Service
	Components *components.Running
	relays     *components.Relays
}

func Start(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot, store *guestconfig.Store, children *process.Reaper, pod guestcontrol.PodController, logs, machineLogs guestcontrol.LogReader) (*Services, error) {
	phaseStarted := time.Now()
	controlService, err := guestcontrol.StartService(platform, store, report.NewControlLogger(), pod, machineLogs)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseControl, err)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancelCause(context.Background())
	logService, err := guestcontrol.StartLogService(ctx, logs, guest.LogSocketPath)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, controlService.Close())
	}
	services := &Services{Ctx: ctx, cancel: cancel, failures: make(chan error, 1), control: controlService, logs: logService}
	services.Watch(controlService.Errors())
	services.Watch(logService.Errors())
	phaseStarted = time.Now()
	services.Components, err = components.Start(cfg, children)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseComponents, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, logService.Close(), controlService.Close())
	}
	phaseStarted = time.Now()
	services.relays, err = components.StartRelays(platform, cfg)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseRelays, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, services.Components.Stop(), logService.Close(), controlService.Close())
	}
	services.Watch(services.relays.Errors())
	if err := services.Components.WaitForLifecycleSockets(services.Ctx); err != nil {
		return nil, services.Shutdown(err)
	}
	return services, nil
}

func (services *Services) Watch(failures <-chan error) {
	go func() {
		select {
		case err := <-failures:
			services.failures <- err
			services.cancel(err)
		case <-services.Ctx.Done():
		}
	}()
}

func (services *Services) PrepareWorkload(
	bootStarted time.Time,
	cfg *guestconfig.Boot,
	store *guestconfig.Store,
) (PreparedWorkload, error) {
	var prepared PreparedWorkload
	if cfg.DeferredWorkload {
		initialization, err := waitForWorkloadInitialization(services.Ctx)
		if err != nil {
			return PreparedWorkload{}, fmt.Errorf("wait for workload initialization: %w", err)
		}
		applyDeferredWorkloadConfiguration(cfg, initialization.request, store.Snapshot())
		prepared.Initialization = &initialization
		prepared.SecretEnv = initialization.request.SecretEnv
	} else {
		secretEnv, err := waitForSecretEnvironment(services.Ctx, cfg)
		if err != nil {
			return PreparedWorkload{}, err
		}
		prepared.SecretEnv = secretEnv
	}
	if len(cfg.Pod.Containers) == 0 {
		return PreparedWorkload{}, errors.New("the pod has no containers")
	}
	phaseStarted := time.Now()
	err := services.Components.DeliverWorkload(services.Ctx, cfg.Pod.Containers[0], prepared.SecretEnv)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseComponentInput, err)
	if err != nil {
		return PreparedWorkload{}, err
	}
	return prepared, nil
}

func (services *Services) Shutdown(cause error) error {
	services.cancel(cause)
	return errors.Join(cause, services.relays.Close(), services.Components.Stop(), services.logs.Close(), services.control.Close())
}

func (services *Services) Close(runErr error) error {
	services.cancel(nil)
	relayShutdownErr := services.relays.Close()
	componentShutdownErr := services.Components.Stop()
	shutdownErr := errors.Join(services.logs.Close(), services.control.Close())
	select {
	case err := <-services.failures:
		runErr = errors.Join(runErr, err)
	default:
	}
	return errors.Join(runErr, relayShutdownErr, componentShutdownErr, shutdownErr)
}

func applyDeferredWorkloadConfiguration(
	cfg *guestconfig.Boot,
	initialization protocol.InitializeWorkloadRequest,
	restoredGuest guestconfig.Config,
) {
	cfg.Pod = initialization.Pod
	cfg.GuestInit = restoredGuest
	cfg.GuestInit.InstanceID = initialization.InstanceID
	cfg.GuestInit.GenerationID = initialization.GenerationID
}
