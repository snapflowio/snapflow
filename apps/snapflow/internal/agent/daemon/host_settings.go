// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"fmt"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

func (daemon *Daemon) applyHostSettings() error {
	settings, err := state.LoadHostSettings(daemon.cfg.Machine.StateDirectory)
	if err != nil {
		return err
	}
	applyOffer(daemon.cfg, settings)
	if err := daemon.cfg.Validate(); err != nil {
		return fmt.Errorf("the stored host settings are invalid: %w", err)
	}
	if err := daemon.cfg.Settlement.Validate(); err != nil {
		return fmt.Errorf("the stored host settings are invalid: %w", err)
	}
	daemon.setHostSettings(settings)
	return nil
}

func (daemon *Daemon) setHostSettings(settings state.HostSettings) {
	daemon.settingsMu.Lock()
	defer daemon.settingsMu.Unlock()
	daemon.hostSettings = settings
}

func (daemon *Daemon) currentHostSettings() state.HostSettings {
	daemon.settingsMu.Lock()
	defer daemon.settingsMu.Unlock()
	return daemon.hostSettings
}

func applyOffer(cfg *config.Config, settings state.HostSettings) {
	override(&cfg.Runtime.OfferedVCPUs, settings.OfferedVCPUs)
	override(&cfg.Runtime.OfferedMemoryGiB, settings.OfferedMemoryGiB)
	override(&cfg.Runtime.OfferedDiskGiB, settings.OfferedDiskGiB)
	override(&cfg.Settlement.MaxUnclaimedFloat, settings.MaxUnclaimedFloat)
}

func override(target, value *int64) {
	if value != nil {
		*target = *value
	}
}

func offerChanged(applied, wanted state.HostSettings) bool {
	return !sameCount(applied.OfferedVCPUs, wanted.OfferedVCPUs) ||
		!sameCount(applied.OfferedMemoryGiB, wanted.OfferedMemoryGiB) ||
		!sameCount(applied.OfferedDiskGiB, wanted.OfferedDiskGiB) ||
		!sameCount(applied.MaxUnclaimedFloat, wanted.MaxUnclaimedFloat)
}

func sameCount(left, right *int64) bool {
	if left == nil || right == nil {
		return left == right
	}
	return *left == *right
}

type hostSettingsWatcher struct {
	daemon   *Daemon
	settings *control.Section[apiclient.MachineHostSettingsDocument]
}

func (watcher *hostSettingsWatcher) Run(ctx context.Context) error {
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-watcher.settings.Changed():
		}
		if restart := watcher.applyLatest(ctx); restart != nil {
			return restart
		}
	}
}

func (watcher *hostSettingsWatcher) applyLatest(ctx context.Context) error {
	failures := reconnect.DefaultBackoff()
	for {
		restart, err := watcher.apply(ctx, watcher.settings.Latest())
		if restart != nil || err == nil {
			return restart
		}
		watcher.daemon.logger.WarnContext(ctx, "Failed to apply the machine's host settings", "error", err)
		if !reconnect.Wait(ctx, failures.Next()) {
			return nil
		}
	}
}

func (watcher *hostSettingsWatcher) apply(
	ctx context.Context,
	document *apiclient.MachineHostSettingsDocument,
) (restart, err error) {
	daemon := watcher.daemon
	settings, err := control.HostSettingsFromDocument(document)
	if err != nil {
		daemon.logger.ErrorContext(ctx, "Rejected the machine's host settings; keeping the last applied ones", "error", err)
		return nil, nil
	}
	if err := state.SaveHostSettings(daemon.cfg.Machine.StateDirectory, settings); err != nil {
		return nil, err
	}
	if offerChanged(daemon.currentHostSettings(), settings) {
		daemon.logger.InfoContext(ctx, "The host settings changed this machine's offer or float; restarting to apply them")
		return fmt.Errorf("%w: the host settings changed", control.ErrRestartRequired), nil
	}
	daemon.setHostSettings(settings)
	if err := daemon.applyMachineNetwork(ctx); err != nil {
		return nil, err
	}
	return nil, nil
}
