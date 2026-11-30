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

	"github.com/snapflowio/snapflow/internal/agent/health"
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

func (daemon *Daemon) prepareSnapshots(ready *foundation, prepared *services) {
	dataDirectory := daemon.cfg.Runtime.DataDirectory
	prepared.snapshots = snapshot.NewStore(prepared.runtime, ready.database, daemon.client, func(ctx context.Context) (float64, error) {
		return telemetry.DiskUsagePercent(ctx, dataDirectory)
	})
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
	prepared.convergence = sandbox.NewManager(sandbox.ManagerDependencies{
		Client: daemon.client, DesiredState: prepared.desiredState.Sandboxes, Converger: prepared.converger,
		Runtime: prepared.runtime, Records: ready.database,
		LocalRuntimes: prepared.localRuntimes, Snapshots: prepared.snapshots, Meter: prepared.usage,
		PaymentHolds: prepared.paymentHolds,
	})
	return nil
}

func (daemon *Daemon) prepareSettlement(ctx context.Context, ready *foundation, prepared *services) error {
	prepared.settlement = settlement.New(
		settlement.Config{
			MaxUnclaimedFloat: big.NewInt(daemon.cfg.Settlement.MaxUnclaimedFloat),
			StateDirectory:    daemon.cfg.Machine.StateDirectory,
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

func (daemon *Daemon) prepareHealth(prepared *services) {
	prepared.health = health.New(
		health.Config{SSHHostPublicKey: prepared.sshGateway.PublicHostKey(), Version: daemon.version},
		health.Dependencies{
			Client: daemon.client, Collector: prepared.metrics, Runtime: prepared.runtime, Inventory: prepared.hostInventory,
		},
	)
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
			Session: ready.session.Credentials(), Identity: ready.identity, HostInventory: prepared.hostInventory,
		},
	)
	if err != nil {
		return err
	}
	prepared.jobResults = outbox
	prepared.poller = jobs.NewPoller(daemon.client, executor)
	return nil
}
