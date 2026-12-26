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

	"github.com/snapflowio/snapflow/internal/agent/doctor"
	"github.com/snapflowio/snapflow/internal/billing/meter"
	"github.com/snapflowio/snapflow/internal/billing/settlement"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/workloads/jobs"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/snapshot"
)

const qualificationDirectoryName = "qualification"

func (daemon *Daemon) prepareUsage(ready *foundation, prepared *services) error {
	reporter, err := meter.New(daemon.client, prepared.runtime, ready.identity, ready.database)
	if err != nil {
		return err
	}
	prepared.usage = reporter
	prepared.volumeUsage, err = meter.NewVolumeReporter(daemon.client, prepared.runtime, ready.identity)
	return err
}

func (daemon *Daemon) prepareSnapshots(ready *foundation, prepared *services) error {
	store, err := snapshot.NewStore(prepared.runtime, ready.database, daemon.client)
	prepared.snapshots = store
	return err
}

func (daemon *Daemon) prepareConvergence(ready *foundation, prepared *services) error {
	runtimeIdentity := ready.release.Manifest.FileIdentity(release.RoleSnapflow)
	if runtimeIdentity == "" {
		return errors.New("verified Snapflow release has no Snapflow binary identity")
	}
	prepared.runtimeIdentity = runtimeIdentity
	prepared.paymentHolds = reconcile.NewPaymentHolds()
	metrics, err := reconcile.NewMetrics(prepared.registry)
	if err != nil {
		return err
	}
	prepared.converger, err = reconcile.NewConverger(
		reconcile.ConvergerConfig{RuntimeIdentity: runtimeIdentity, ReleaseIdentity: ready.release.BundleDigest},
		reconcile.ConvergerDependencies{
			Runtime: prepared.runtime, Client: daemon.client, Images: prepared.snapshots, Meter: prepared.usage, Metrics: metrics,
		},
	)
	if err != nil {
		return err
	}
	prepared.convergence, err = reconcile.NewManager(reconcile.ManagerDependencies{
		Client: daemon.client, DesiredState: prepared.desiredState.Workloads, Converger: prepared.converger,
		Runtime: prepared.runtime, Records: ready.database,
		LocalRuntimes: prepared.localRuntimes, Images: prepared.snapshots, Meter: prepared.usage,
		PaymentHolds: prepared.paymentHolds,
	})
	return err
}

func (daemon *Daemon) prepareSettlement(ctx context.Context, ready *foundation, prepared *services) error {
	prepared.settlement = settlement.New(
		settlement.Config{
			MaxUnpostedFloat: big.NewInt(daemon.cfg.Settlement.MaxUnpostedFloat),
			ChainRPCEndpoint: daemon.cfg.Settlement.ChainRPCEndpoint,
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
		Presence: prepared.presence,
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
			LocalRuntimes: prepared.localRuntimes, Converger: prepared.converger, Snapshots: prepared.snapshots, BuildLogs: prepared.logs,
			Meter: prepared.usage, Session: ready.session.Credentials(), Identity: ready.identity, MachineInventory: prepared.machineInventory,
			ProveIsolation: func(ctx context.Context) (string, error) { return doctor.ProveIsolation(ctx, daemon.cfg) },
		},
	)
	if err != nil {
		return err
	}
	prepared.jobResults = outbox
	prepared.poller, err = jobs.NewPoller(daemon.client, executor)
	return err
}
