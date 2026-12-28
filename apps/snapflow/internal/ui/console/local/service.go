// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"fmt"
	"io"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

type ServiceManager struct{}

type ServiceStatus struct {
	Active        bool   `json:"active"`
	Enabled       bool   `json:"enabled"`
	ActiveState   string `json:"activeState"`
	SubState      string `json:"subState"`
	UnitFileState string `json:"unitFileState"`
}

func NewServiceManager(profile deployment.Profile) (*ServiceManager, error) {
	if profile != deployment.Production {
		return nil, fmt.Errorf("system service does not support Snapflow profile %q", profile)
	}
	return &ServiceManager{}, nil
}

func (manager *ServiceManager) InstallSystemFiles(ctx context.Context, profile config.Profile, log io.Writer) error {
	return SyncActiveSystemFiles(ctx, profile, log)
}

func (manager *ServiceManager) EnableAndStart(ctx context.Context) error {
	return manager.enableNow(ctx, hostservice.ServiceUnit)
}

func (manager *ServiceManager) Start(ctx context.Context) error {
	return hostservice.Start(ctx, hostservice.ServiceUnit)
}

func (manager *ServiceManager) EnableUpdates(ctx context.Context) error {
	return manager.enableNow(ctx, hostservice.UpdateTimerUnit)
}

func (manager *ServiceManager) Stop(ctx context.Context) error {
	return hostservice.Stop(ctx, hostservice.ServiceUnit)
}

func (manager *ServiceManager) Disable(ctx context.Context) error {
	for _, unit := range []string{hostservice.UpdateTimerUnit, hostservice.ServiceUnit} {
		if err := hostservice.Disable(ctx, unit); err != nil {
			return err
		}
		if err := hostservice.Stop(ctx, unit); err != nil {
			return err
		}
	}
	for _, unit := range hostservice.WorkloadUnits() {
		if err := hostservice.Stop(ctx, unit); err != nil {
			return err
		}
	}
	return nil
}

func (manager *ServiceManager) enableNow(ctx context.Context, unit string) error {
	if err := hostservice.Enable(ctx, unit); err != nil {
		return err
	}
	return hostservice.Start(ctx, unit)
}

func (manager *ServiceManager) Status(ctx context.Context) (ServiceStatus, error) {
	state, err := hostservice.State(ctx, hostservice.ServiceUnit)
	if err != nil {
		return ServiceStatus{}, fmt.Errorf("read the Snapflow service state: %w", err)
	}
	return ServiceStatus{
		Active: state.Active(), Enabled: state.UnitFileState == hostservice.EnabledUnitFileState,
		ActiveState: state.ActiveState, SubState: state.SubState, UnitFileState: state.UnitFileState,
	}, nil
}

func (manager *ServiceManager) RecentErrors(ctx context.Context, limit int) ([]string, error) {
	entries, err := hostservice.RecentErrors(ctx, limit)
	if err != nil {
		return nil, fmt.Errorf("read Snapflow service errors: %w", err)
	}
	return entries, nil
}
