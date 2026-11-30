// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"errors"
	"fmt"
	"io"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
	"github.com/snapflowio/snapflow/internal/ui/console/update"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const updateDecisionRequest = "ask the control plane whether this machine may update now"

var ErrDevelopmentMaintenance = errors.New("the development profile is updated with Moon tasks")

type UpdateCheck struct {
	Channel          updates.Channel `json:"channel"`
	AvailableVersion string          `json:"availableVersion"`
	InstalledVersion string          `json:"installedVersion,omitempty"`
	UpdateAvailable  bool            `json:"updateAvailable"`
}

type MaintenanceConfig struct {
	Profile           config.ProfileName
	Channel           updates.Channel
	Service           *ServiceManager
	ReleaseFilesInUse update.ReleaseFilesInUse
	Log               io.Writer
}

func UpdateDecision(ctx context.Context, profileName config.ProfileName) (*apiclient.MachineUpdateDecision, error) {
	if _, err := maintenanceProfile(profileName); err != nil {
		return nil, err
	}
	configuration, err := config.Load(profileName)
	if err != nil {
		return nil, fmt.Errorf("load Snapflow configuration: %w", err)
	}
	identity, err := state.LoadIdentity(ctx, configuration.Machine.StateDirectory)
	if err != nil {
		return nil, err
	}
	client, err := control.NewForIdentity(identity)
	if err != nil {
		return nil, fmt.Errorf("configure machine control-plane client: %w", err)
	}
	machineID, err := uuid.Parse(identity.MachineID)
	if err != nil {
		return nil, fmt.Errorf("parse machine ID: %w", err)
	}
	requestContext, cancel := context.WithTimeout(ctx, statusRequestTimeout)
	defer cancel()
	response, err := client.GetMachineUpdateDecisionWithResponse(
		requestContext, &apiclient.GetMachineUpdateDecisionParams{MachineId: machineID},
	)
	decision, err := apierror.Decode(updateDecisionRequest, response, err, (*apiclient.GetMachineUpdateDecisionResult).GetJSON200)
	if err != nil {
		return nil, control.CheckRemoved(err)
	}
	return decision, nil
}

func CheckUpdate(ctx context.Context, profileName config.ProfileName, requested updates.Channel) (UpdateCheck, error) {
	profile, err := maintenanceProfile(profileName)
	if err != nil {
		return UpdateCheck{}, err
	}
	channel, err := install.SelectChannel(profile, requested)
	if err != nil {
		return UpdateCheck{}, err
	}
	source, err := profile.UpdateConfig(nil)
	if err != nil {
		return UpdateCheck{}, err
	}
	client, err := updates.NewClient(source)
	if err != nil {
		return UpdateCheck{}, fmt.Errorf("open the signed release channel: %w", err)
	}
	selected, err := client.Resolve(ctx, updates.ProductRuntime, channel)
	if err != nil {
		return UpdateCheck{}, fmt.Errorf("check the signed release channel: %w", err)
	}
	check := UpdateCheck{Channel: channel, AvailableVersion: selected.Version, UpdateAvailable: true}
	current, err := install.InspectState(profile)
	if err != nil {
		return UpdateCheck{}, fmt.Errorf("inspect the installed release: %w", err)
	}
	if current.Active != nil {
		check.InstalledVersion = current.Active.Version
		check.UpdateAvailable = updates.CompareVersions(check.AvailableVersion, check.InstalledVersion) > 0
	}
	return check, nil
}

func ApplyUpdate(ctx context.Context, cfg MaintenanceConfig) (update.Result, error) {
	options, err := cfg.updateConfig()
	if err != nil {
		return update.Result{}, err
	}
	return update.Apply(ctx, options)
}

func (cfg MaintenanceConfig) updateConfig() (update.Config, error) {
	if cfg.Service == nil || cfg.Log == nil {
		return update.Config{}, errors.New("the Snapflow service manager and log output are required")
	}
	profile, err := maintenanceProfile(cfg.Profile)
	if err != nil {
		return update.Config{}, err
	}
	configuration, err := config.Load(cfg.Profile)
	if err != nil {
		return update.Config{}, fmt.Errorf("load Snapflow configuration: %w", err)
	}
	return update.Config{
		Profile: profile, Channel: cfg.Channel, StateDirectory: configuration.Machine.StateDirectory,
		WorkloadDataDirectory: configuration.Runtime.DataDirectory, ReleaseFilesInUse: cfg.ReleaseFilesInUse,
		Service: cfg.Service, Stderr: cfg.Log,
		SystemFiles: func(ctx context.Context) error {
			return SyncActiveSystemFiles(ctx, profile, cfg.Service.commands, cfg.Log)
		},
	}, nil
}

func maintenanceProfile(name config.ProfileName) (config.Profile, error) {
	if name == config.Development {
		return config.Profile{}, ErrDevelopmentMaintenance
	}
	return config.RuntimeProfile(name)
}
