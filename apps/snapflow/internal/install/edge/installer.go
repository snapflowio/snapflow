// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package edge

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path"
	"time"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

type Installer struct {
	profile config.Profile
}

type Status struct {
	Channel updates.Channel
	Version string
	Service hostservice.UnitState
}

func NewInstaller(profile config.Profile) *Installer {
	return &Installer{profile: profile}
}

func (installer *Installer) Install(ctx context.Context, settings Settings) error {
	if err := settings.Validate(); err != nil {
		return err
	}
	client, err := installer.client()
	if err != nil {
		return err
	}
	selected, err := client.Resolve(ctx, updates.ProductEdge, settings.Channel)
	if err != nil {
		return err
	}
	record, err := stage(ctx, client, settings.Channel, selected)
	if err != nil {
		return err
	}
	if err := releases().Activate(record.Digest); err != nil {
		return err
	}
	if err := writeSystemFiles(settings); err != nil {
		return err
	}
	if err := hostservice.Reload(ctx); err != nil {
		return fmt.Errorf("reload systemd: %w", err)
	}
	if err := hostservice.Enable(ctx, ServiceUnit, UpdateTimerUnit); err != nil {
		return fmt.Errorf("enable the edge units: %w", err)
	}
	if err := installer.restart(ctx); err != nil {
		return err
	}
	if err := hostservice.Start(ctx, UpdateTimerUnit); err != nil {
		return fmt.Errorf("start the edge update timer: %w", err)
	}
	if !waitHealthy(ctx) {
		return errors.New("the edge did not become ready; check journalctl -u " + ServiceUnit)
	}
	if err := writeState(installedRelease{Active: record}); err != nil {
		return err
	}
	return releases().Prune(nil, record.Digest)
}

func (installer *Installer) Update(ctx context.Context) (bool, error) {
	current, err := readState()
	if err != nil {
		return false, err
	}
	active := current.Active
	client, err := installer.client()
	if err != nil {
		return false, err
	}
	latest, err := client.LatestVersion(ctx, active.Channel)
	if err != nil {
		return false, err
	}
	if updates.CompareVersions(latest, active.Version) <= 0 {
		return false, nil
	}
	selected, err := client.Resolve(ctx, updates.ProductEdge, active.Channel)
	if err != nil {
		return false, err
	}
	if updates.CompareVersions(selected.Version, active.Version) <= 0 {
		return false, nil
	}
	if current.Rejected != nil && current.Rejected.Digest == selected.SHA256 {
		slog.InfoContext(ctx, "Skipping an edge release that failed its health check", "version", selected.Version)
		return false, nil
	}
	record, err := stage(ctx, client, active.Channel, selected)
	if err != nil {
		return false, err
	}
	if err := releases().Activate(record.Digest); err != nil {
		return false, err
	}
	if err := installer.restart(ctx); err != nil || !waitHealthy(ctx) {
		rolledBack := installedRelease{Active: active, Previous: current.Previous, Rejected: current.Rejected}
		if ctx.Err() == nil {
			rolledBack.Rejected = &record
		}
		return false, errors.Join(
			fmt.Errorf("edge %s did not come up healthy; rolled back to %s", selected.Version, active.Version),
			err,
			ctx.Err(),
			installer.rollback(context.WithoutCancel(ctx), active.Digest),
			writeState(rolledBack),
		)
	}
	if err := writeState(installedRelease{Active: record, Previous: &active}); err != nil {
		return false, err
	}
	return true, releases().Prune(nil, record.Digest, active.Digest)
}

func (installer *Installer) Status(ctx context.Context) (Status, error) {
	current, err := readState()
	if err != nil {
		return Status{}, err
	}
	service, err := hostservice.State(ctx, ServiceUnit)
	if err != nil {
		return Status{}, fmt.Errorf("read the edge service state: %w", err)
	}
	return Status{Channel: current.Active.Channel, Version: current.Active.Version, Service: service}, nil
}

func (installer *Installer) client() (*updates.Client, error) {
	source, err := installer.profile.UpdateConfig(nil)
	if err != nil {
		return nil, err
	}
	source.StateRoot = releaseStateRoot
	return updates.NewClient(source)
}

func (installer *Installer) restart(ctx context.Context) error {
	if err := hostservice.Stop(ctx, ServiceUnit); err != nil {
		return fmt.Errorf("stop the edge: %w", err)
	}
	if err := hostservice.Start(ctx, ServiceUnit); err != nil {
		return fmt.Errorf("start the edge: %w", err)
	}
	return nil
}

func (installer *Installer) rollback(ctx context.Context, identity string) error {
	if err := releases().Activate(identity); err != nil {
		return err
	}
	return installer.restart(ctx)
}

func waitHealthy(ctx context.Context) bool {
	deadline := time.Now().Add(healthTimeout)
	for time.Now().Before(deadline) && serviceRunning(ctx) {
		if healthy(ctx) {
			return true
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(healthPollInterval):
		}
	}
	return false
}

func serviceRunning(ctx context.Context) bool {
	state, err := hostservice.State(ctx, ServiceUnit)
	if err != nil {
		slog.WarnContext(ctx, "Could not read the edge service state while waiting for it to come up", "error", err)
		return true
	}
	return state.Active()
}

func writeSystemFiles(settings Settings) error {
	if err := os.MkdirAll(path.Dir(environmentFile), privateDirectory); err != nil {
		return fmt.Errorf("create the edge configuration directory: %w", err)
	}
	if err := atomicfile.WriteFile(environmentFile, []byte(settings.environment()), secretMode); err != nil {
		return fmt.Errorf("write the edge environment: %w", err)
	}
	for _, unit := range units() {
		content, err := unitFiles.ReadFile(path.Join("files", unit))
		if err != nil {
			return fmt.Errorf("read the %s unit: %w", unit, err)
		}
		if err := atomicfile.WriteFile(path.Join(unitDirectory, unit), content, unitMode); err != nil {
			return fmt.Errorf("install the %s unit: %w", unit, err)
		}
	}
	return nil
}
