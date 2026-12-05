// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/snapflowio/snapflow/internal/agent/abuse"
	"github.com/snapflowio/snapflow/internal/agent/health"
	"github.com/snapflowio/snapflow/internal/agent/localapi"
	"github.com/snapflowio/snapflow/internal/agent/machinereport"
	"github.com/snapflowio/snapflow/internal/agent/telemetry"
	"github.com/snapflowio/snapflow/internal/billing/meter"
	"github.com/snapflowio/snapflow/internal/billing/settlement"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/network/sshgateway"
	"github.com/snapflowio/snapflow/internal/network/tunnel"
	"github.com/snapflowio/snapflow/internal/workloads/jobs"
	"github.com/snapflowio/snapflow/internal/workloads/sandbox"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/internal/workloads/snapshot"
)

type services struct {
	runtime         *sandboxruntime.Runtime
	buildLogs       *telemetry.BuildLogStore
	metrics         *telemetry.Collector
	registry        *prometheus.Registry
	sshGateway      *sshgateway.Service
	desiredState    *control.DesiredState
	tunnels         *tunnel.Manager
	api             *localapi.Server
	usage           *meter.Reporter
	snapshots       *snapshot.Store
	convergence     *sandbox.Manager
	converger       *sandbox.Converger
	jobResults      *jobs.Outbox
	localRuntimes   *sandbox.LocalRuntimes
	paymentHolds    *sandbox.PaymentHolds
	settlement      *settlement.Service
	machineReports  *machinereport.Reporter
	abuseMonitor    *abuse.Monitor
	hostSettings    *hostSettingsWatcher
	updateStatus    updateStatusReporter
	runtimeIdentity string
	health          *health.Reporter
	poller          *jobs.Poller
	hostInventory   HostInventory
	dataplane       componentSet
	intake          componentSet
}

func (daemon *Daemon) assemble(
	preparationContext context.Context,
	lifecycleContext context.Context,
	ready *foundation,
) (*services, error) {
	prepared := &services{registry: prometheus.NewRegistry()}
	if err := prepared.registry.Register(collectors.NewGoCollector()); err != nil {
		return nil, err
	}
	if err := prepared.registry.Register(collectors.NewProcessCollector(collectors.ProcessCollectorOpts{})); err != nil {
		return nil, err
	}
	steps := []startupStep{
		{PhasePrepareRuntime, func() error { return daemon.prepareRuntime(preparationContext, ready, prepared) }},
		{PhasePrepareSSHGateway, func() error { return daemon.prepareSSHGateway(preparationContext, prepared) }},
		{PhasePrepareTunnels, func() error { return daemon.prepareTunnels(preparationContext, lifecycleContext, ready, prepared) }},
		{PhasePrepareUsage, func() error { return daemon.prepareUsage(ready, prepared) }},
		{PhasePrepareSnapshots, func() error {
			daemon.prepareSnapshots(ready, prepared)
			return nil
		}},
		{PhasePrepareConvergence, func() error { return daemon.prepareConvergence(ready, prepared) }},
		{PhasePrepareSettlement, func() error { return daemon.prepareSettlement(preparationContext, ready, prepared) }},
		{PhasePrepareHealth, func() error {
			daemon.prepareHealth(prepared)
			return nil
		}},
		{PhasePrepareMachineReports, func() error {
			daemon.prepareMachineReports(ready, prepared)
			return nil
		}},
		{PhasePrepareExecutor, func() error { return daemon.prepareJobs(ready, prepared) }},
		{PhasePrepareAPI, func() error { return daemon.prepareAPI(preparationContext, ready, prepared) }},
	}
	if err := daemon.runSteps(steps); err != nil {
		return nil, err
	}
	prepared.register(ready)
	return prepared, nil
}

func (prepared *services) register(ready *foundation) {
	prepared.dataplane.register("machine session", ready.session)
	prepared.dataplane.register("control policy", ready.policies)
	prepared.dataplane.register("desired state", prepared.desiredState)
	prepared.dataplane.register("Edge tunnels", prepared.tunnels)
	prepared.dataplane.register("SSH gateway", prepared.sshGateway)
	prepared.dataplane.register("Snapflow API", prepared.api)
	prepared.dataplane.register("microVM supervision", prepared.runtime)
	prepared.dataplane.register("snapshot inventory", prepared.snapshots)
	prepared.dataplane.register("host metrics", prepared.metrics)
	prepared.dataplane.register("build log retention", prepared.buildLogs)
	prepared.intake.register("healthcheck", prepared.health)
	prepared.intake.register("usage reporting", prepared.usage)
	prepared.intake.register("sandbox convergence", prepared.convergence)
	prepared.intake.register("payment vouchers", prepared.settlement)
	prepared.intake.register("machine reports", prepared.machineReports)
	prepared.intake.register("update status", prepared.updateStatus)
	prepared.intake.register("abuse monitor", prepared.abuseMonitor)
	prepared.intake.register("host settings", prepared.hostSettings)
	prepared.intake.register("job results", prepared.jobResults)
	prepared.intake.register("job poller", prepared.poller)
}
