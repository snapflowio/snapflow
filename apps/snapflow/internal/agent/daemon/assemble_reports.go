// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"github.com/snapflowio/snapflow/internal/agent/abuse"
	"github.com/snapflowio/snapflow/internal/agent/machinereport"
)

func (daemon *Daemon) prepareMachineReports(ready *foundation, prepared *services) error {
	machineReports, err := machinereport.New(machinereport.Dependencies{
		Client: daemon.client, Store: ready.database, Config: daemon.cfg,
	})
	if err != nil {
		return err
	}
	prepared.machineReports = machineReports
	monitor, err := abuse.NewMonitor(prepared.runtime, prepared.localRuntimes, daemon.client)
	if err != nil {
		return err
	}
	prepared.abuseMonitor = monitor
	prepared.hostSettings = &hostSettingsWatcher{
		daemon: daemon, settings: prepared.desiredState.HostSettings, policy: ready.session.RuntimePolicy(),
		presence: prepared.presence, hasGPU: prepared.hasGPU,
	}
	prepared.updateStatus = updateStatusReporter{daemon: daemon, hypervisor: prepared.hypervisor}
	prepared.revocation = &revocationWatcher{
		daemon: daemon, revocation: prepared.desiredState.Revocation,
		controlPlane: controlPlaneRevocation{client: daemon.client},
	}
	return nil
}
