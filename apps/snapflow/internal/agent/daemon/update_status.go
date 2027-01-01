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
	"time"

	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const updateFingerprintSeparator = "@"

type updateStatusReporter struct {
	daemon     *Daemon
	hypervisor string
}

func (reporter updateStatusReporter) Run(ctx context.Context) error {
	ticker := time.NewTicker(control.ReportInterval)
	defer ticker.Stop()
	pruned := false
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			reporter.daemon.reportUpdateStatus(ctx, true)
			if !pruned {
				pruned = reporter.daemon.pruneHypervisors(ctx, reporter.hypervisor)
			}
		}
	}
}

func (daemon *Daemon) reportUpdateStatus(ctx context.Context, serving bool) {
	updating, err := install.ReconcileAbandonedUpdate(daemon.cfg.Profile, serving)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Failed to check for an abandoned update", "error", err)
	}
	if updating {
		return
	}
	status, err := install.InspectUpdateStatus(daemon.cfg.Profile)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Failed to read the machine's update status", "error", err)
		return
	}
	fingerprint := updateFingerprint(status)
	if fingerprint == daemon.reportedUpdate {
		return
	}
	if err := daemon.client.ReportUpdateStatus(ctx, status); err != nil {
		if ctx.Err() == nil {
			daemon.logger.WarnContext(ctx, "Failed to report the machine's update status", "error", err)
		}
		return
	}
	daemon.reportedUpdate = fingerprint
}

func (daemon *Daemon) pruneHypervisors(ctx context.Context, current string) bool {
	settled, err := install.WhenUpdateSettled(daemon.cfg.Profile, func() error {
		referenced, err := engine.ReferencedAssets(daemon.cfg.Runtime.DataDirectory)
		if err != nil {
			return fmt.Errorf("list the engine files workloads use: %w", err)
		}
		return release.PruneGVisor(daemon.cfg.Profile.ReleaseStateRoot, append(referenced, current))
	})
	if err != nil {
		daemon.logger.WarnContext(ctx, "Kept the gVisor releases this machine may no longer use", "error", err)
	}
	return settled
}

func updateFingerprint(status install.UpdateStatus) string {
	if status.Phase == install.UpdatePhaseIdle {
		return string(status.Phase)
	}
	return string(status.Phase) + updateFingerprintSeparator + status.UpdatedAt.Format(time.RFC3339Nano)
}
