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
	"fmt"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	guestcontrol "github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/components"
	"github.com/snapflowio/microvm-go/internal/guest/init/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/pod"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
	"github.com/snapflowio/microvm-go/internal/guest/init/services"
)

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
	device, err := prepareBase(bootStarted, platform, cfg)
	if err != nil {
		return err
	}
	if err := process.RaiseOpenFileLimit(); err != nil {
		return err
	}
	children := process.StartReaper()
	logs := logging.NewRing(cfg.InternalBuilder())
	machineLogs := logging.NewMachineReader(logs)
	supervisor := pod.NewSupervisor(platform, children, logs, pod.Identity{Hostname: cfg.Hostname, MachineID: cfg.MachineID}, device)
	configurationStore, err := guestconfig.OpenStore(guestconfig.DefaultPath)
	if err != nil {
		return fmt.Errorf("open guest init configuration: %w", err)
	}
	services, err := services.Start(bootStarted, platform, cfg, configurationStore, children, supervisor, logs, machineLogs)
	if err != nil {
		return err
	}
	services.Watch(device.Errors())
	prepared, err := services.PrepareWorkload(bootStarted, cfg, configurationStore)
	if err != nil {
		return services.Shutdown(err)
	}
	outcome, runErr := pod.Run(services, cfg, prepared, supervisor, bootStarted)
	switch {
	case runErr != nil:
	case outcome.StopRequested:
		logging.Log("workload stopped on request; waiting for the machine to halt the instance")
		runErr = waitForShutdown(services.Ctx)
	case supervisor.StartAcknowledged() && !cfg.InternalBuilder():
		machineLogs.AwaitDelivery(services.Ctx)
	}
	if err := services.Close(runErr); err != nil {
		return err
	}
	Poweroff(platform)
	return nil
}

func readBootConfiguration(bootStarted time.Time, platform guestconfig.Platform) (*guestconfig.Boot, []byte, error) {
	if err := report.RunBootPhase(bootStarted, report.BootPhaseEssentialMounts, mounts.MountEssentials); err != nil {
		return nil, nil, err
	}
	phaseStarted := time.Now()
	cfg, injectedFile, err := readConfig(platform)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseConfiguration, err)
	if err != nil {
		return nil, nil, err
	}
	return cfg, injectedFile, nil
}

func becomeReachable(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	if err := report.RunBootPhase(bootStarted, report.BootPhaseNetwork, func() error { return network.Configure(platform, cfg) }); err != nil {
		return guest.NewFailure(guest.FailureNetworkConfiguration, "guest network could not be configured", err)
	}
	return announceReadiness()
}

func prepareBase(bootStarted time.Time, platform guestconfig.Platform, cfg *guestconfig.Boot) (*gpu.Device, error) {
	if err := report.RunBootPhase(bootStarted, report.BootPhaseBundles, func() error { return mounts.MountPlatformBundles(context.Background(), platform, cfg) }); err != nil {
		return nil, err
	}
	var device *gpu.Device
	if cfg.GPUConnection != "" {
		if err := report.RunBootPhase(bootStarted, report.BootPhaseGPU, func() (err error) {
			device, err = gpu.Prepare(context.Background(), platform, cfg.GPUConnection)
			return err
		}); err != nil {
			return nil, guest.NewFailure(guest.FailureGPU, fmt.Sprintf("the GPU could not be prepared: %v", err), err)
		}
	}
	if err := report.RunBootPhase(bootStarted, report.BootPhaseCgroups, func() error { return cgroup.Setup(platform) }); err != nil {
		return nil, fmt.Errorf("configure cgroups: %w", err)
	}
	if err := report.RunBootPhase(bootStarted, report.BootPhaseRootFilesystem, func() error { return mounts.MountPodOverlay(platform, 0) }); err != nil {
		return nil, err
	}
	if err := report.RunBootPhase(bootStarted, report.BootPhaseVolumes, func() error { return pod.MountConfiguredVolumes(platform, cfg) }); err != nil {
		return nil, err
	}
	if err := guestcontrol.ApplyIdentity(cfg.Hostname, cfg.MachineID); err != nil {
		return nil, fmt.Errorf("apply instance identity: %w", err)
	}
	return device, components.WriteGuestInitConfig(cfg)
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
