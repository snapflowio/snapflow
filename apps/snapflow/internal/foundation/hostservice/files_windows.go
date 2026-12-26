// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
	"golang.org/x/sys/windows/svc/eventlog"
	"golang.org/x/sys/windows/svc/mgr"
)

const (
	restartDelay          = 5 * time.Second
	recoveryAttempts      = 3
	recoveryResetSeconds  = 24 * 60 * 60
	eventLevels           = eventlog.Error | eventlog.Warning | eventlog.Info
	eventSourceKey        = `SYSTEM\CurrentControlSet\Services\EventLog\Application\` + ServiceUnit
	eventSourceName       = "event source " + ServiceUnit
	serviceName           = "service " + ServiceUnit
	updateTaskDescription = "scheduled task " + UpdateTimerUnit
)

func ApplyKernelSettings(context.Context, io.Writer, io.Writer) error { return nil }

func InstallFiles(ctx context.Context, installation Installation, stdout, stderr io.Writer) error {
	if err := installEventSource(); err != nil {
		return err
	}
	if err := withManager(func(manager *mgr.Mgr) error { return installService(manager, installation.Command) }); err != nil {
		return err
	}
	if err := installUpdateTask(ctx, installation.Command, stdout, stderr); err != nil {
		return err
	}
	if err := addToPath(filepath.Dir(installation.Command)); err != nil {
		return err
	}
	return installUninstallEntry(installation)
}

func RemoveFiles(ctx context.Context, installation Installation) ([]string, error) {
	steps := []struct {
		name   string
		remove func() (bool, error)
	}{
		{updateTaskDescription, func() (bool, error) { return removeUpdateTask(ctx) }},
		{serviceName, removeService},
		{eventSourceName, removeEventSource},
		{pathEntryDescription, func() (bool, error) { return removeFromPath(filepath.Dir(installation.Command)) }},
		{uninstallEntryDescription, removeUninstallEntry},
	}
	removed := []string{}
	for _, step := range steps {
		present, err := step.remove()
		if err != nil {
			return removed, fmt.Errorf("remove %s: %w", step.name, err)
		}
		if present {
			removed = append(removed, step.name)
		}
	}
	return removed, nil
}

func installEventSource() error {
	present, err := eventSourcePresent()
	if err != nil || present {
		return err
	}
	if err := eventlog.InstallAsEventCreate(ServiceUnit, eventLevels); err != nil {
		return fmt.Errorf("register the Snapflow event source: %w", err)
	}
	return nil
}

func removeEventSource() (bool, error) {
	present, err := eventSourcePresent()
	if err != nil || !present {
		return false, err
	}
	return true, eventlog.Remove(ServiceUnit)
}

func eventSourcePresent() (bool, error) {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, eventSourceKey, registry.QUERY_VALUE)
	if errors.Is(err, registry.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("inspect the Snapflow event source: %w", err)
	}
	return true, key.Close()
}

func installService(manager *mgr.Mgr, command string) (resultErr error) {
	arguments := []string{daemonCommand, profileFlag, productionProfile}
	service, err := manager.OpenService(ServiceUnit)
	if errors.Is(err, windows.ERROR_SERVICE_DOES_NOT_EXIST) {
		service, err = manager.CreateService(ServiceUnit, command, mgr.Config{
			StartType: mgr.StartDisabled, DisplayName: ServiceUnit, Description: serviceDescription,
		}, arguments...)
	}
	if err != nil {
		return fmt.Errorf("install the %s service: %w", ServiceUnit, err)
	}
	defer func() { resultErr = errors.Join(resultErr, service.Close()) }()
	configuration, err := service.Config()
	if err != nil {
		return fmt.Errorf("read the configuration of %s: %w", ServiceUnit, err)
	}
	configuration.BinaryPathName = windows.ComposeCommandLine(append([]string{command}, arguments...))
	if err := service.UpdateConfig(configuration); err != nil {
		return fmt.Errorf("update the %s service: %w", ServiceUnit, err)
	}
	return configureRecovery(service)
}

func configureRecovery(service *mgr.Service) error {
	actions := make([]mgr.RecoveryAction, recoveryAttempts)
	for index := range actions {
		actions[index] = mgr.RecoveryAction{Type: mgr.ServiceRestart, Delay: restartDelay}
	}
	if err := service.SetRecoveryActions(actions, recoveryResetSeconds); err != nil {
		return fmt.Errorf("set the recovery of %s: %w", ServiceUnit, err)
	}
	if err := service.SetRecoveryActionsOnNonCrashFailures(true); err != nil {
		return fmt.Errorf("set the failure recovery of %s: %w", ServiceUnit, err)
	}
	timeout := milliseconds(stopTimeout)
	if err := windows.ChangeServiceConfig2(
		service.Handle, windows.SERVICE_CONFIG_PRESHUTDOWN_INFO, (*byte)(unsafe.Pointer(&timeout)),
	); err != nil {
		return fmt.Errorf("set the shutdown time of %s: %w", ServiceUnit, err)
	}
	return nil
}

func removeService() (present bool, resultErr error) {
	resultErr = withManager(func(manager *mgr.Mgr) (closeErr error) {
		service, err := manager.OpenService(ServiceUnit)
		if errors.Is(err, windows.ERROR_SERVICE_DOES_NOT_EXIST) {
			return nil
		}
		if err != nil {
			return err
		}
		defer func() { closeErr = errors.Join(closeErr, service.Close()) }()
		present = true
		return service.Delete()
	})
	return present, resultErr
}
