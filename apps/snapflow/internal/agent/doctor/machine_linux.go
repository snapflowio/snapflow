// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

const (
	clockSetup = "turn on time synchronization with `sudo timedatectl set-ntp true` (or run chrony or ntpd) " +
		"and wait for it to sync"
	clockDetail = "the system clock is synchronized, so the Snapflow API accepts this machine's requests and usage receipts"
)

func (report *Diagnosis) checkMachine(ctx context.Context, cfg *config.Config) {
	dataDirectory := cfg.Runtime.DataDirectory
	isolation := report.selectIsolation(cfg)
	report.addRequirements(ctx, cfg, isolation, hostservice.InstalledService)
	report.add(CheckClock, true, clockSynchronized(ctx), clockDetail, clockRemediation())
	storageDetail, storageErr := storage(dataDirectory)
	report.add(CheckStorage, true, storageErr, storageDetail, storageRemediation)
	report.checkMachineIsolation(ctx, isolation, cfg.Profile.ProductionSecurity)
}
