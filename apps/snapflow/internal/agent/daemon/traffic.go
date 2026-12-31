// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"fmt"
	"net/netip"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const (
	bytesPerMebibyte = 1024 * 1024
	bitsPerKilobit   = 1000
)

type machineNetworkApplier interface {
	SetTrafficPolicy(context.Context, microvm.TrafficPolicy) error
	SetPublicAddresses(ctx context.Context, addresses, edgeAddresses []netip.Addr) error
}

func (daemon *Daemon) bindMachineNetwork(ctx context.Context, target machineNetworkApplier) error {
	daemon.settingsMu.Lock()
	daemon.trafficTarget = target
	daemon.settingsMu.Unlock()
	return daemon.applyMachineNetwork(ctx)
}

func (daemon *Daemon) applyMachineNetwork(ctx context.Context) error {
	daemon.settingsMu.Lock()
	target, settings := daemon.trafficTarget, daemon.hostSettings
	daemon.settingsMu.Unlock()
	if target == nil {
		return nil
	}
	var failures []error
	if err := target.SetPublicAddresses(ctx, settings.PublicAddresses, settings.EdgeAddresses); err != nil {
		failures = append(failures, fmt.Errorf("protect the machine's public addresses from workloads: %w", err))
	}
	if err := target.SetTrafficPolicy(ctx, trafficPolicy(settings.Traffic)); err != nil {
		failures = append(failures, fmt.Errorf("apply the workload traffic policy: %w", err))
	}
	return errors.Join(failures...)
}

func trafficPolicy(settings *state.TrafficSettings) microvm.TrafficPolicy {
	if settings == nil {
		return microvm.TrafficPolicy{}
	}
	return microvm.TrafficPolicy{
		UploadBPS:               uint64(settings.UploadKbps) * bitsPerKilobit,
		DownloadBPS:             uint64(settings.DownloadKbps) * bitsPerKilobit,
		MachineUploadBPS:        uint64(settings.MachineUploadKbps) * bitsPerKilobit,
		BurstBytes:              uint64(settings.BurstMiB) * bytesPerMebibyte,
		PacketsPerSecond:        settings.PacketsPerSecond,
		NewConnectionsPerSecond: settings.NewConnectionsPerSecond,
		MaxConnections:          settings.MaxConnections,
		Enforce:                 settings.Enforce,
	}
}
