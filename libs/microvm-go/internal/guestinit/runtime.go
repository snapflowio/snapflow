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
	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
)

const workdirMode = 0o755

func Run() error {
	bootStarted := time.Now()
	Log("boot starting")
	cfg, injectedFile, err := readBootConfiguration(bootStarted)
	if err != nil {
		return err
	}
	switch cfg.InitMode {
	case guestconfig.InitModeImageExport:
		return runImageExport(bootStarted)
	case guestconfig.InitModeFilesystemMaintenance:
		return runFilesystemMaintenance(bootStarted)
	}
	if err := prepareRoot(bootStarted, cfg, injectedFile); err != nil {
		return err
	}
	if err := raiseOpenFileLimit(); err != nil {
		return err
	}
	children := startChildReaper()
	supervisor := newWorkloadSupervisor(children)
	configurationStore, err := guestconfig.OpenStore(guestconfig.DefaultPath)
	if err != nil {
		return fmt.Errorf("open guest init configuration: %w", err)
	}
	services, err := startGuestServices(bootStarted, cfg, configurationStore, children, supervisor)
	if err != nil {
		return err
	}
	prepared, err := services.prepareWorkload(bootStarted, cfg, configurationStore)
	if err != nil {
		return services.shutdown(err)
	}
	outcome, runErr := runSandboxLifecycle(services.ctx, cfg, prepared, supervisor, bootStarted, time.Now())
	if runErr == nil && outcome.stopRequested {
		Log("workload stopped on request; waiting for the machine to halt the instance")
		runErr = waitForShutdown(services.ctx)
	}
	if err := services.close(runErr); err != nil {
		return err
	}
	Poweroff(outcome.exitCode())
	return nil
}

func readBootConfiguration(bootStarted time.Time) (*guestconfig.Boot, []byte, error) {
	if err := runBootPhase(bootStarted, bootPhaseEssentialMounts, mountEssentials); err != nil {
		return nil, nil, err
	}
	phaseStarted := time.Now()
	cfg, injectedFile, err := readConfig()
	logBootMilestone(bootStarted, phaseStarted, bootPhaseConfiguration, err)
	if err != nil {
		return nil, nil, err
	}
	return cfg, injectedFile, nil
}

func prepareRoot(bootStarted time.Time, cfg *guestconfig.Boot, injectedFile []byte) error {
	if err := runBootPhase(bootStarted, bootPhaseRootFilesystem, setupRootfs); err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseNetwork, func() error { return configureNetwork(cfg) }); err != nil {
		return guest.NewFailure(guest.FailureNetworkConfiguration, "guest network could not be configured", err)
	}
	if err := mountGuestFilesystems(bootStarted, cfg); err != nil {
		return err
	}
	if err := installInjectedFile(cfg, injectedFile); err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseRootBindings, bindRootFilesystems); err != nil {
		return err
	}
	return runBootPhase(bootStarted, bootPhaseChroot, func() error { return enterRoot(cfg) })
}

func mountGuestFilesystems(bootStarted time.Time, cfg *guestconfig.Boot) error {
	if err := runBootPhase(bootStarted, bootPhaseManagedHosts, func() error { return configureManagedHosts(cfg) }); err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseBundles, func() error { return mountPlatformBundles(cfg) }); err != nil {
		return err
	}
	if err := runBootPhase(bootStarted, bootPhaseCgroups, setupCgroups); err != nil {
		return fmt.Errorf("configure cgroups: %w", err)
	}
	return runBootPhase(bootStarted, bootPhaseVolumes, func() error { return mountConfiguredVolumes(cfg) })
}

func bindRootFilesystems() error {
	if err := bindHostFilesystems(); err != nil {
		return err
	}
	return bindRootOverlayForQuiescing()
}

func enterRoot(cfg *guestconfig.Boot) error {
	if err := syscall.Chroot(newRoot); err != nil {
		return fmt.Errorf("chroot: %w", err)
	}
	if err := os.Chdir("/"); err != nil {
		return fmt.Errorf("chdir /: %w", err)
	}
	if err := os.MkdirAll(cfg.Workdir, workdirMode); err != nil {
		return fmt.Errorf("create workdir: %w", err)
	}
	if err := guestcontrol.ApplyIdentity(cfg.Hostname, cfg.MachineID); err != nil {
		return fmt.Errorf("apply instance identity: %w", err)
	}
	return writeGuestInitConfig(cfg)
}

type guestServices struct {
	ctx        context.Context
	cancel     context.CancelCauseFunc
	failures   chan error
	control    *guestcontrol.Service
	components *runningPlatformComponents
	relays     *platformServiceRelays
}

func startGuestServices(bootStarted time.Time, cfg *guestconfig.Boot, store *guestconfig.Store, children *childReaper, workload guestcontrol.WorkloadController) (*guestServices, error) {
	phaseStarted := time.Now()
	controlService, err := guestcontrol.StartService(store, guestcontrol.ListenServicePort, newControlLogger(), workload)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseControl, err)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancelCause(context.Background())
	services := &guestServices{ctx: ctx, cancel: cancel, failures: make(chan error, 1), control: controlService}
	services.watch(controlService.Errors())
	phaseStarted = time.Now()
	services.components, err = startPlatformComponents(cfg, children)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseComponents, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, controlService.Close())
	}
	phaseStarted = time.Now()
	services.relays, err = startPlatformServiceRelays(cfg)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseRelays, err)
	if err != nil {
		cancel(err)
		return nil, errors.Join(err, services.components.Stop(), controlService.Close())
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
	if err := ensureWorkloadUser(cfg.OSUser, systemAccountFiles()); err != nil {
		return preparedWorkload{}, fmt.Errorf("provision workload user: %w", err)
	}
	phaseStarted := time.Now()
	err := services.components.DeliverWorkload(services.ctx, cfg, prepared.secretEnv)
	logBootMilestone(bootStarted, phaseStarted, bootPhaseComponentInput, err)
	if err != nil {
		return preparedWorkload{}, err
	}
	return prepared, nil
}

func (services *guestServices) shutdown(cause error) error {
	services.cancel(cause)
	return errors.Join(cause, services.relays.Close(), services.components.Stop(), services.control.Close())
}

func (services *guestServices) close(runErr error) error {
	services.cancel(nil)
	relayShutdownErr := services.relays.Close()
	componentShutdownErr := services.components.Stop()
	shutdownErr := services.control.Close()
	select {
	case err := <-services.failures:
		runErr = errors.Join(runErr, err)
	default:
	}
	return errors.Join(runErr, relayShutdownErr, componentShutdownErr, shutdownErr)
}

func runSandboxLifecycle(
	ctx context.Context,
	cfg *guestconfig.Boot,
	prepared preparedWorkload,
	supervisor *workloadSupervisor,
	bootStarted time.Time,
	phaseStarted time.Time,
) (workloadOutcome, error) {
	workloadEnv := buildWorkloadEnv(cfg, prepared.secretEnv)
	if err := setProcessEnv(environmentWithDefaultHome(workloadEnv, rootHome)); err != nil {
		return workloadOutcome{}, err
	}
	acknowledge := func() error { return acknowledgeWorkloadStarted(cfg) }
	if cfg.DeferredWorkload {
		if prepared.initialization == nil {
			return workloadOutcome{}, errors.New("deferred workload initialization is required")
		}
		digest := prepared.initialization.digest
		acknowledge = func() error {
			if err := acknowledgeWorkloadStarted(cfg); err != nil {
				return err
			}
			return acknowledgeWorkloadInitialization(digest)
		}
	}
	return runConfiguredWorkload(ctx, cfg, workloadEnv, supervisor, bootStarted, phaseStarted, acknowledge)
}

func applyDeferredWorkloadConfiguration(
	cfg *guestconfig.Boot,
	initialization guestcontrol.InitializeWorkloadRequest,
	restoredGuest guestconfig.Config,
) {
	cfg.Env = mergeEnvironment(cfg.Env, initialization.Env)
	cfg.Entrypoint = append([]string(nil), initialization.Entrypoint...)
	cfg.Cmd = nil
	cfg.OSUser = initialization.OSUser
	cfg.GuestInit = restoredGuest
	cfg.GuestInit.InstanceID = initialization.InstanceID
	cfg.GuestInit.GenerationID = initialization.GenerationID
	cfg.Workload = initialization.Workload
	if initialization.StopSignal != "" {
		cfg.StopSignal = initialization.StopSignal
	}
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

func Poweroff(code int) {
	syscall.Sync()
	if err := syscall.Reboot(syscall.LINUX_REBOOT_CMD_POWER_OFF); err != nil {
		Log("poweroff failed: %v", err)
	}
	os.Exit(code)
}
