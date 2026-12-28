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
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/mgr"
)

const (
	statePollInterval = 250 * time.Millisecond
	inactiveUnitState = "inactive"
)

func Reload(context.Context) error {
	return nil
}

func Enable(ctx context.Context, units ...string) error {
	return configure(ctx, mgr.StartAutomatic, units)
}

func Disable(ctx context.Context, units ...string) error {
	return configure(ctx, mgr.StartDisabled, units)
}

func configure(ctx context.Context, startType uint32, units []string) error {
	for _, unit := range units {
		if unit == UpdateTimerUnit {
			if err := switchUpdateTask(ctx, startType != mgr.StartDisabled); err != nil {
				return err
			}
			continue
		}
		if err := withService(unit, func(service *mgr.Service) error {
			return setStartType(service, startType)
		}); err != nil {
			return err
		}
	}
	return nil
}

func Start(ctx context.Context, unit string) error {
	if unit == UpdateTimerUnit {
		return nil
	}
	return withService(unit, func(service *mgr.Service) error {
		if err := service.Start(); err != nil && !errors.Is(err, windows.ERROR_SERVICE_ALREADY_RUNNING) {
			return fmt.Errorf("start %s: %w", unit, err)
		}
		return awaitState(ctx, service, svc.Running)
	})
}

func Stop(ctx context.Context, unit string) error {
	if unit == UpdateTimerUnit {
		return nil
	}
	return withService(unit, func(service *mgr.Service) error {
		if err := awaitStopAccepted(ctx, service); err != nil {
			return err
		}
		return awaitState(ctx, service, svc.Stopped)
	})
}

func QueueStop(_ context.Context, units ...string) error {
	for _, unit := range units {
		if unit == UpdateTimerUnit {
			continue
		}
		if err := withService(unit, func(service *mgr.Service) error {
			_, err := requestStop(service)
			return err
		}); err != nil {
			return err
		}
	}
	return nil
}

func State(_ context.Context, unit string) (UnitState, error) {
	var state UnitState
	err := withService(unit, func(service *mgr.Service) error {
		status, err := service.Query()
		if err != nil {
			return fmt.Errorf("query %s: %w", unit, err)
		}
		configuration, err := service.Config()
		if err != nil {
			return fmt.Errorf("read the configuration of %s: %w", unit, err)
		}
		state = UnitState{ActiveState: inactiveUnitState, SubState: stateName(status.State), UnitFileState: EnabledUnitFileState}
		if status.State == svc.Running {
			state.ActiveState = activeUnitState
		}
		if configuration.StartType != mgr.StartAutomatic {
			state.UnitFileState = DisabledUnitFileState
		}
		return nil
	})
	return state, err
}

func stateName(state svc.State) string {
	switch state {
	case svc.Stopped:
		return "stopped"
	case svc.StartPending:
		return "starting"
	case svc.StopPending:
		return "stopping"
	case svc.Running:
		return "running"
	case svc.ContinuePending:
		return "continuing"
	case svc.PausePending:
		return "pausing"
	case svc.Paused:
		return "paused"
	default:
		return "unknown"
	}
}

func requestStop(service *mgr.Service) (accepted bool, err error) {
	_, stopErr := service.Control(svc.Stop)
	if stopErr == nil || errors.Is(stopErr, windows.ERROR_SERVICE_NOT_ACTIVE) {
		return true, nil
	}
	if errors.Is(stopErr, windows.ERROR_SERVICE_CANNOT_ACCEPT_CTRL) {
		status, err := service.Query()
		if err != nil {
			return false, fmt.Errorf("query %s: %w", service.Name, err)
		}
		switch status.State {
		case svc.StopPending, svc.Stopped:
			return true, nil
		case svc.StartPending, svc.Running:
			return false, nil
		default:
		}
	}
	return false, fmt.Errorf("stop %s: %w", service.Name, stopErr)
}

func awaitStopAccepted(ctx context.Context, service *mgr.Service) error {
	ticker := time.NewTicker(statePollInterval)
	defer ticker.Stop()
	for {
		accepted, err := requestStop(service)
		if err != nil || accepted {
			return err
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("stop %s: %w", service.Name, ctx.Err())
		case <-ticker.C:
		}
	}
}

func setStartType(service *mgr.Service, startType uint32) error {
	configuration, err := service.Config()
	if err != nil {
		return fmt.Errorf("read the configuration of %s: %w", service.Name, err)
	}
	configuration.StartType = startType
	configuration.DelayedAutoStart = startType == mgr.StartAutomatic
	if err := service.UpdateConfig(configuration); err != nil {
		return fmt.Errorf("set the start type of %s: %w", service.Name, err)
	}
	return nil
}

func awaitState(ctx context.Context, service *mgr.Service, wanted svc.State) error {
	ticker := time.NewTicker(statePollInterval)
	defer ticker.Stop()
	for {
		status, err := service.Query()
		if err != nil {
			return fmt.Errorf("query %s: %w", service.Name, err)
		}
		if status.State == wanted {
			return nil
		}
		if status.State == svc.Stopped {
			return fmt.Errorf("%s stopped with exit code %d", service.Name, exitStatus(status))
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("wait for %s: %w", service.Name, ctx.Err())
		case <-ticker.C:
		}
	}
}

func exitStatus(status svc.Status) uint32 {
	if status.Win32ExitCode == uint32(windows.ERROR_SERVICE_SPECIFIC_ERROR) {
		return status.ServiceSpecificExitCode
	}
	return status.Win32ExitCode
}

func withManager(use func(*mgr.Mgr) error) (resultErr error) {
	manager, err := mgr.Connect()
	if err != nil {
		return fmt.Errorf("connect to the Windows service manager: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, manager.Disconnect()) }()
	return use(manager)
}

func withService(name string, use func(*mgr.Service) error) error {
	return withManager(func(manager *mgr.Mgr) (resultErr error) {
		service, err := manager.OpenService(name)
		if err != nil {
			return fmt.Errorf("open the %s service: %w", name, err)
		}
		defer func() { resultErr = errors.Join(resultErr, service.Close()) }()
		return use(service)
	})
}
