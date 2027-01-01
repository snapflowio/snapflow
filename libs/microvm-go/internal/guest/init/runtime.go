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

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const workdirMode = 0o755

func Run(platform guestconfig.Platform) error {
	bootStarted := time.Now()
	logging.Log("boot starting")
	cfg, injectedFile, err := readBootConfiguration(bootStarted, platform)
	if err != nil {
		return err
	}
	if err := becomeReachable(bootStarted, platform, cfg); err != nil {
		return err
	}
	switch cfg.InitMode {
	case guestconfig.InitModeImageExport:
		return runImageExport(bootStarted, platform, cfg)
	case guestconfig.InitModeFilesystemMaintenance:
		return runFilesystemMaintenance(bootStarted, platform, cfg)
	}
	cfg.InjectedFile = injectedFile
	gpu, err := prepareBase(bootStarted, platform, cfg)
	if err != nil {
		return err
	}
	if err := raiseOpenFileLimit(); err != nil {
		return err
	}
	children := startChildReaper()
	logs := logging.NewRing(cfg.InternalBuilder())
	machineLogs := logging.NewMachineReader(logs)
	pod := newPodSupervisor(platform, children, logs, podIdentity{hostname: cfg.Hostname, machineID: cfg.MachineID}, gpu)
	configurationStore, err := guestconfig.OpenStore(guestconfig.DefaultPath)
	if err != nil {
		return fmt.Errorf("open guest init configuration: %w", err)
	}
	services, err := startGuestServices(bootStarted, platform, cfg, configurationStore, children, pod, logs, machineLogs)
	if err != nil {
		return err
	}
	services.watch(gpu.Errors())
	prepared, err := services.prepareWorkload(bootStarted, cfg, configurationStore)
	if err != nil {
		return services.shutdown(err)
	}
	outcome, runErr := runPod(services, cfg, prepared, pod, bootStarted)
	switch {
	case runErr != nil:
	case outcome.stopRequested:
		logging.Log("workload stopped on request; waiting for the machine to halt the instance")
		runErr = waitForShutdown(services.ctx)
	case pod.startAcknowledged() && !cfg.InternalBuilder():
		machineLogs.AwaitDelivery(services.ctx)
	}
	if err := services.close(runErr); err != nil {
		return err
	}
	Poweroff(platform)
	return nil
}

func readBootConfiguration(bootStarted time.Time, platform guestconfig.Platform) (*guestconfig.Boot, []byte, error) {
	if err := runBootPhase(bootStarted, bootPhaseEssentialMounts, mountEssentials); err != nil {
		return nil, nil, err
	}
	phaseStarted := time.Now()
	cfg, injectedFile, err := readConfig(platform)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseConfiguration, err)
	if err != nil {
		return nil, nil, err
	}
	return cfg, injectedFile, nil
}

func becomeReachable(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	if err := runBootPhase(bootStarted, bootPhaseNetwork, func() error { return configureNetwork(platform, cfg) }); err != nil {
		return guest.NewFailure(guest.FailureNetworkConfiguration, "guest network could not be configured", err)
	}
	return announceReadiness()
}

func prepareBase(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) (*guestGPU, error) {
	if err := runBootPhase(bootStarted, bootPhaseBundles, func() error { return mountPlatformBundles(context.Background(), platform, cfg) }); err != nil {
		return nil, err
	}
	var gpu *guestGPU
	if cfg.GPUConnection != "" {
		if err := runBootPhase(bootStarted, bootPhaseGPU, func() (err error) {
			gpu, err = prepareGPU(context.Background(), platform, cfg.GPUConnection)
			return err
		}); err != nil {
			return nil, guest.NewFailure(guest.FailureGPU, fmt.Sprintf("the GPU could not be prepared: %v", err), err)
		}
	}
	if err := runBootPhase(bootStarted, bootPhaseCgroups, func() error { return setupCgroups(platform) }); err != nil {
		return nil, fmt.Errorf("configure cgroups: %w", err)
	}
	if err := runBootPhase(bootStarted, bootPhaseRootFilesystem, func() error { return mountPodOverlay(platform, 0) }); err != nil {
		return nil, err
	}
	if err := runBootPhase(bootStarted, bootPhaseVolumes, func() error { return mountConfiguredVolumes(platform, cfg) }); err != nil {
		return nil, err
	}
	if err := guestcontrol.ApplyIdentity(cfg.Hostname, cfg.MachineID); err != nil {
		return nil, fmt.Errorf("apply instance identity: %w", err)
	}
	return gpu, writeGuestInitConfig(cfg)
}

type guestServices struct {
	ctx        context.Context
	cancel     context.CancelCauseFunc
	failures   chan error
	control    *guestcontrol.Service
	logs       *guestcontrol.Service
	components *runningPlatformComponents
	relays     *platformServiceRelays
}

func startGuestServices(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot, store *guestconfig.Store, children *childReaper, pod guestcontrol.PodController, logs, machineLogs guestcontrol.LogReader) (*guestServices, error) {
	phaseStarted := time.Now()
	controlService, err := guestcontrol.StartService(platform, store, newControlLogger(), pod, machineLogs)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseControl, err)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancelCause(context.Background())
	logService, err := guestcontrol.StartLogService(ctx, logs, guest.LogSocketPath)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, controlService.Close())
	}
	services := &guestServices{ctx: ctx, cancel: cancel, failures: make(chan error, 1), control: controlService, logs: logService}
	services.watch(controlService.Errors())
	services.watch(logService.Errors())
	phaseStarted = time.Now()
	services.components, err = startPlatformComponents(cfg, children)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseComponents, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, logService.Close(), controlService.Close())
	}
	phaseStarted = time.Now()
	services.relays, err = startPlatformServiceRelays(platform, cfg)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseRelays, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, services.components.Stop(), logService.Close(), controlService.Close())
	}
	services.watch(services.relays.Errors())
	if err := services.components.WaitForLifecycleSockets(services.ctx); err != nil {
		return nil, services.shutdown(err)
	}
	return services, nil
}

func (services *guestServices) watch(failures <-chan error) {
	go func() {
		select {
		case err := <-failures:
			services.failures <- err
			services.cancel(err)
		case <-services.ctx.Done():
		}
	}()
}

func (services *guestServices) prepareWorkload(
	bootStarted time.Time,
	cfg *guestconfig.Boot,
	store *guestconfig.Store,
) (preparedWorkload, error) {
	var prepared preparedWorkload
	if cfg.DeferredWorkload {
		initialization, err := waitForWorkloadInitialization(services.ctx)
		if err != nil {
			return preparedWorkload{}, fmt.Errorf("wait for workload initialization: %w", err)
		}
		applyDeferredWorkloadConfiguration(cfg, initialization.request, store.Snapshot())
		prepared.initialization = &initialization
		prepared.secretEnv = initialization.request.SecretEnv
	} else {
		secretEnv, err := waitForSecretEnvironment(services.ctx, cfg)
		if err != nil {
			return preparedWorkload{}, err
		}
		prepared.secretEnv = secretEnv
	}
	if len(cfg.Pod.Containers) == 0 {
		return preparedWorkload{}, errors.New("the pod has no containers")
	}
	phaseStarted := time.Now()
	err := services.components.DeliverWorkload(services.ctx, cfg.Pod.Containers[0], prepared.secretEnv)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseComponentInput, err)
	if err != nil {
		return preparedWorkload{}, err
	}
	return prepared, nil
}

func (services *guestServices) shutdown(cause error) error {
	services.cancel(cause)
	return errors.Join(cause, services.relays.Close(), services.components.Stop(), services.logs.Close(), services.control.Close())
}

func (services *guestServices) close(runErr error) error {
	services.cancel(nil)
	relayShutdownErr := services.relays.Close()
	componentShutdownErr := services.components.Stop()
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
	initialization guestcontrol.InitializeWorkloadRequest,
	restoredGuest guestconfig.Config,
) {
	cfg.Pod = initialization.Pod
	cfg.GuestInit = restoredGuest
	cfg.GuestInit.InstanceID = initialization.InstanceID
	cfg.GuestInit.GenerationID = initialization.GenerationID
}

func waitForShutdown(ctx context.Context) error {
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGTERM, syscall.SIGHUP, syscall.SIGQUIT, syscall.SIGINT)
	defer signal.Stop(sigCh)
	select {
	case <-sigCh:
		return nil
	case <-ctx.Done():
		return context.Cause(ctx)
	}
}

func Poweroff(platform guestconfig.Platform) {
	syscall.Sync()
	if platform.HostProvided {
		os.Exit(0)
	}
	if err := syscall.Reboot(syscall.LINUX_REBOOT_CMD_POWER_OFF); err != nil {
		logging.Log("poweroff failed: %v", err)
	}
	os.Exit(1)
}
