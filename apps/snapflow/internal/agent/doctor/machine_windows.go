// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

const (
	clockSetup = "turn on \"Set time automatically\" in the Windows date and time settings, then choose \"Sync now\""

	clockDetail = "the system clock agrees with the Snapflow API, so it accepts this machine's requests and usage receipts"
)

func (report *Diagnosis) checkMachine(ctx context.Context, cfg *config.Config) {
	report.addRequirements(ctx, cfg, microvm.IsolationMicroVM, hostservice.InstalledService)
	report.add(CheckClock, true, clockSynchronized(ctx, cfg.Profile.APIURL), clockDetail, clockRemediation())
	storageDetail, storageErr := storage(cfg.Runtime.DataDirectory)
	report.add(CheckStorage, true, storageErr, storageDetail, storageRemediation)
	report.checkMachineIsolation(ctx, microvm.IsolationMicroVM, cfg.Profile.ProductionSecurity)
}
