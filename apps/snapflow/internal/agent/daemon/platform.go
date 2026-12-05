// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"log/slog"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/agent/inventory"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

const machineRootDirectory = "/"

type MachineInventory func(context.Context) (*machinev1alpha1.HostInventory, error)

func loadActiveRelease(installationRoot string) (release.VerifiedRelease, error) {
	return release.LoadActive(installationRoot, true)
}

func probeMachine(ctx context.Context, logger *slog.Logger) (microvm.GPUInventory, MachineInventory) {
	gpus := preflight.DetectGPUs(ctx, logger)
	uuids := make([]string, 0, len(gpus.Devices))
	for _, device := range gpus.Devices {
		uuids = append(uuids, device.UUID)
	}
	return gpus, inventory.NewCollector(inventory.Sources{System: os.DirFS(machineRootDirectory), GPUUUIDs: uuids})
}
