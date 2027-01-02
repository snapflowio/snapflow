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
	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
	"github.com/snapflowio/snapflow/internal/ui/console/update"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const updateDecisionRequest = "ask the control plane whether this machine may update now"

var ErrDevelopmentMaintenance = errors.New("the development profile is updated with Moon tasks")

type UpdateCheck struct {
	Channel          updates.Channel        `json:"channel"`
	AvailableVersion string                 `json:"availableVersion"`
	InstalledVersion string                 `json:"installedVersion,omitempty"`
	UpdateAvailable  bool                   `json:"updateAvailable"`
	FailedBefore     bool                   `json:"failedBefore"`
	Release          updates.ChannelRelease `json:"-"`
}

type MaintenanceConfig struct {
	Profile           deployment.Profile
	Release           updates.ChannelRelease
	Service           *ServiceManager
	ReleaseFilesInUse update.ReleaseFilesInUse
	Log               io.Writer
	Progress          update.Progress
	Version           string
}

func UpdateDecision(ctx context.Context, profileName deployment.Profile, version, available string) (*apiclient.MachineUpdateDecision, error) {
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
	client, err := control.NewForIdentity(identity, nil, version)
	if err != nil {
		return nil, fmt.Errorf("configure machine control-plane client: %w", err)
	}
	machineID, err := uuid.Parse(identity.MachineID)
	if err != nil {
		return nil, fmt.Errorf("parse machine ID: %w", err)
	}
	response, err := client.GetMachineUpdateDecisionWithResponse(
		ctx, &apiclient.GetMachineUpdateDecisionParams{MachineId: machineID, ReleaseVersion: available},
	)
	decision, err := apierror.Decode(updateDecisionRequest, response, err, (*apiclient.GetMachineUpdateDecisionResult).GetJSON200)
	if err != nil {
		return nil, control.CheckRemoved(err)
	}
	return decision, nil
}

func CheckUpdate(ctx context.Context, profileName deployment.Profile, requested updates.Channel) (UpdateCheck, error) {
	profile, err := maintenanceProfile(profileName)
	if err != nil {
		return UpdateCheck{}, err
	}
	channel, err := install.SelectChannel(profile, requested)
	if err != nil {
		return UpdateCheck{}, err
	}
	current, err := install.InspectState(profile)
	if err != nil {
		return UpdateCheck{}, fmt.Errorf("inspect the installed release: %w", err)
	}
	check := UpdateCheck{Channel: channel, UpdateAvailable: true}
	if current.Active != nil {
		check.InstalledVersion = current.Active.Version
		latest, err := install.LatestVersion(ctx, profile, channel)
		if err != nil {
			return UpdateCheck{}, fmt.Errorf("check the release channel: %w", err)
		}
		if updates.CompareVersions(latest, check.InstalledVersion) <= 0 {
			check.AvailableVersion, check.UpdateAvailable = latest, false
			return check, nil
		}
	}
	selected, err := install.Resolve(ctx, profile, channel)
	if err != nil {
		return UpdateCheck{}, fmt.Errorf("check the signed release channel: %w", err)
	}
	check.AvailableVersion, check.Release = selected.Version, selected
	check.FailedBefore = current.Rejects(selected.SHA256)
	if current.Active != nil {
		check.UpdateAvailable = updates.CompareVersions(check.AvailableVersion, check.InstalledVersion) > 0
	}
	return check, nil
}

func ResumeStoppedService(ctx context.Context, cfg MaintenanceConfig) error {
	options, err := cfg.updateConfig()
	if err != nil {
		return err
	}
	return install.UnlessUpdating(options.Profile, func() error {
		service, err := cfg.Service.Status(ctx)
		if err != nil || !service.Enabled {
			return err
		}
		status, err := install.InspectUpdateStatus(options.Profile)
		if err != nil {
			return err
		}
		if status.Unproven() {
			return update.FinishInterrupted(ctx, options)
		}
		if service.Active {
			return nil
		}
		if err := cfg.Service.Start(ctx); err != nil {
			return fmt.Errorf("start the stopped Snapflow service: %w", err)
		}
		return nil
	})
}

func ApplyUpdate(ctx context.Context, cfg MaintenanceConfig) (update.Result, error) {
	options, err := cfg.updateConfig()
	if err != nil {
		return update.Result{}, err
	}
	return update.Apply(ctx, options)
}

func (cfg MaintenanceConfig) updateConfig() (update.Config, error) {
	profile, err := maintenanceProfile(cfg.Profile)
	if err != nil {
		return update.Config{}, err
	}
	configuration, err := config.Load(cfg.Profile)
	if err != nil {
		return update.Config{}, fmt.Errorf("load Snapflow configuration: %w", err)
	}
	return update.Config{
		Profile: profile, Release: cfg.Release, StateDirectory: configuration.Machine.StateDirectory,
		WorkloadDataDirectory: configuration.Runtime.DataDirectory, ReleaseFilesInUse: cfg.ReleaseFilesInUse,
		Service: cfg.Service, Stderr: cfg.Log, Progress: cfg.Progress, Version: cfg.Version,
		SystemFiles: func(ctx context.Context) error {
			return SyncActiveSystemFiles(ctx, profile, cfg.Log)
		},
		PrepareEngine: func(ctx context.Context, staged install.ReleaseRecord) error {
			command, err := install.StagedCommand(profile, staged)
			if err != nil {
				return err
			}
			return prepareReleaseEngine(ctx, profile, command)
		},
	}, nil
}

func maintenanceProfile(name deployment.Profile) (config.Profile, error) {
	if name == deployment.Development {
		return config.Profile{}, ErrDevelopmentMaintenance
	}
	return config.RuntimeProfile(name)
}
