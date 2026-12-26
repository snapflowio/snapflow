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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/agent/inventory"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type MachineInventory func(context.Context) (*apiclient.HostInventory, error)

func loadActiveRelease(installationRoot string) (release.VerifiedRelease, error) {
	return release.LoadActive(installationRoot, true)
}

func machineInventory(cards func() ([]microvm.GPUCard, error)) MachineInventory {
	return func(ctx context.Context) (*apiclient.HostInventory, error) {
		gpus, err := cards()
		if err != nil {
			return nil, fmt.Errorf("read this machine's GPUs: %w", err)
		}
		uuids := make([]string, 0, len(gpus))
		for _, gpu := range gpus {
			uuids = append(uuids, gpu.UUID)
		}
		return inventory.Collect(ctx, uuids)
	}
}
