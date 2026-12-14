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
	"math/big"
	"path/filepath"

	"github.com/snapflowio/snapflow/internal/agent/telemetry"
	"github.com/snapflowio/snapflow/internal/billing/meter"
	"github.com/snapflowio/snapflow/internal/billing/settlement"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/workloads/jobs"
	"github.com/snapflowio/snapflow/internal/workloads/sandbox"
	"github.com/snapflowio/snapflow/internal/workloads/snapshot"
)

const qualificationDirectoryName = "qualification"

func (daemon *Daemon) prepareUsage(ready *foundation, prepared *services) error {
	reporter, err := meter.New(daemon.client, prepared.runtime, ready.identity, ready.database)
	prepared.usage = reporter
	return err
}

func (daemon *Daemon) prepareSnapshots(ready *foundation, prepared *services) error {
	dataDirectory := daemon.cfg.Runtime.DataDirectory
	hostUsage := func(ctx context.Context) (float64, error) {
		return telemetry.DiskUsagePercent(ctx, dataDirectory)
	}
	offerUsage := func(ctx context.Context) (float64, error) {
		capacity, err := prepared.runtime.Capacity(ctx)
		if err != nil || capacity.DiskGiB <= 0 {
			return 0, err
		}
		allocated, err := prepared.runtime.Allocated(ctx)
		if err != nil {
			return 0, err
		}
		return float64(allocated.DiskGiB) * 100 / float64(capacity.DiskGiB), nil
	}
	store, err := snapshot.NewStore(prepared.runtime, ready.database, daemon.client, hostUsage, offerUsage)
	prepared.snapshots = store
	return err
}

func (daemon *Daemon) prepareConvergence(ready *foundation, prepared *services) error {
	runtimeIdentity := ready.release.Manifest.FileIdentity(release.RoleSnapflow)
	if runtimeIdentity == "" {
		return errors.New("verified Snapflow release has no Snapflow binary identity")
	}
	prepared.runtimeIdentity = runtimeIdentity
	prepared.localRuntimes = sandbox.NewLocalRuntimes()
	prepared.paymentHolds = sandbox.NewPaymentHolds()
	metrics, err := sandbox.NewMetrics(prepared.registry)
	if err != nil {
		return err
	}
	prepared.converger, err = sandbox.NewConverger(
		sandbox.ConvergerConfig{RuntimeIdentity: runtimeIdentity, ReleaseIdentity: ready.release.BundleDigest},
		sandbox.ConvergerDependencies{
			Runtime: prepared.runtime, Client: daemon.client, Snapshots: prepared.snapshots, Meter: prepared.usage, Metrics: metrics,
		},
	)
	if err != nil {
		return err
	}
	prepared.convergence, err = sandbox.NewManager(sandbox.ManagerDependencies{
		Client: daemon.client, DesiredState: prepared.desiredState.Sandboxes, Converger: prepared.converger,
		Runtime: prepared.runtime, Records: ready.database,
		LocalRuntimes: prepared.localRuntimes, Snapshots: prepared.snapshots, Meter: prepared.usage,
		PaymentHolds: prepared.paymentHolds,
	})
	return err
}

func (daemon *Daemon) prepareSettlement(ctx context.Context, ready *foundation, prepared *services) error {
	prepared.settlement = settlement.New(
		settlement.Config{
			MaxUnclaimedFloat: big.NewInt(daemon.cfg.Settlement.MaxUnclaimedFloat),
			ChainRPCURL:       daemon.cfg.Settlement.ChainRPCURL,
		},
		settlement.Dependencies{
			Client: daemon.client, DesiredState: prepared.desiredState, Store: ready.database, Runtime: prepared.runtime,
			Holds:   prepared.paymentHolds,
			HostKey: ready.identity.HostKey,
		},
	)
	return prepared.settlement.Restore(ctx)
}

func (daemon *Daemon) prepareHealth(prepared *services) error {
	health, err := newHealthReporter(healthReporterConfig{
		Version: daemon.version, SSHHostPublicKey: prepared.sshGateway.PublicHostKey(),
		Client: daemon.client, Collector: prepared.metrics, Runtime: prepared.runtime, Inventory: prepared.machineInventory,
	})
	prepared.health = health
	return err
}

func (daemon *Daemon) prepareJobs(ready *foundation, prepared *services) error {
	outbox := jobs.NewOutbox(daemon.client, ready.database)
	executor, err := jobs.NewExecutor(
		jobs.ExecutorConfig{
			RuntimeIdentity: prepared.runtimeIdentity, ReleaseIdentity: ready.release.BundleDigest,
			QualificationDirectory: filepath.Join(daemon.cfg.Runtime.DataDirectory, qualificationDirectoryName),
		},
		jobs.ExecutorDependencies{
			Client: daemon.client, Runtime: prepared.runtime, Outbox: outbox,
			LocalRuntimes: prepared.localRuntimes, Converger: prepared.converger, Snapshots: prepared.snapshots,
			Session: ready.session.Credentials(), Identity: ready.identity, MachineInventory: prepared.machineInventory,
		},
	)
	if err != nil {
		return err
	}
	prepared.jobResults = outbox
	prepared.poller = jobs.NewPoller(daemon.client, executor)
	return nil
}
