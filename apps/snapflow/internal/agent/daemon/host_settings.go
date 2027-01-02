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
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/agent/presence"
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
	if daemon.cfg.Runtime.OfferedMemoryGiB == microvm.AllAdmittable {
		if daemon.cfg.Runtime.OfferedMemoryGiB, err = defaultMemoryOfferGiB(); err != nil {
			return err
		}
	}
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

func (daemon *Daemon) gpuOffering(card microvm.GPUCard, hostPresent bool) microvm.GPUOffering {
	settings := daemon.currentHostSettings()
	switch {
	case !settings.RentGPU || slices.Contains(settings.StoppedGPUCards, card.ID):
		return microvm.GPUWithheld
	case card.DrawsScreen && settings.RentGPUWhenIdle && hostPresent:
		return microvm.GPULastChoice
	default:
		return microvm.GPUOffered
	}
}

func (daemon *Daemon) rentsOnlyWhenIdle() bool {
	settings := daemon.currentHostSettings()
	return settings.RentGPU && settings.RentGPUWhenIdle
}

func applyOffer(cfg *config.Config, settings state.HostSettings) {
	override(&cfg.Runtime.OfferedVCPUs, settings.OfferedVCPUs)
	override(&cfg.Runtime.OfferedMemoryGiB, settings.OfferedMemoryGiB)
	override(&cfg.Runtime.OfferedDiskGiB, settings.OfferedDiskGiB)
	override(&cfg.Settlement.MaxUnpostedFloat, settings.MaxUnpostedFloat)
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
		!sameCount(applied.MaxUnpostedFloat, wanted.MaxUnpostedFloat)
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
	policy   apiclient.MachineRuntimePolicy
	presence *presence.Watcher
	hasGPU   bool
}

func (watcher *hostSettingsWatcher) Run(ctx context.Context) error {
	watcher.daemon.reserveGPUs(ctx, watcher.hasGPU)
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
	if document.RuntimePolicy != watcher.policy {
		daemon.logger.InfoContext(ctx, "The platform changed what this machine runs its workloads with; restarting to apply it")
		return fmt.Errorf("%w: the runtime policy changed", control.ErrRestartRequired), nil
	}
	settings, err := control.HostSettingsFromDocument(document)
	if err != nil {
		daemon.logger.ErrorContext(ctx, "Rejected the machine's host settings; keeping the last applied ones", "error", err)
		return nil, nil
	}
	if err := state.SaveHostSettings(daemon.cfg.Machine.StateDirectory, settings); err != nil {
		return nil, err
	}
	if offerChanged(daemon.currentHostSettings(), settings) {
		daemon.logger.InfoContext(ctx, "The host settings changed this machine's offer or unpaid earnings limit; restarting to apply them")
		return fmt.Errorf("%w: the host settings changed", control.ErrRestartRequired), nil
	}
	daemon.setHostSettings(settings)
	watcher.presence.Refresh()
	daemon.reserveGPUs(ctx, watcher.hasGPU)
	if err := daemon.applyMachineNetwork(ctx); err != nil {
		return nil, err
	}
	return nil, nil
}
