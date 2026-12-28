// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package readiness

import (
	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func toAPICards(cards []microvm.GPUCard, reasonLimit int) []apiclient.ReportedGpuCard {
	reported := make([]apiclient.ReportedGpuCard, 0, len(cards))
	for _, card := range cards {
		item := apiclient.ReportedGpuCard{
			Id: card.ID, PciDeviceId: card.PCIDeviceID, Name: card.Name,
			MemoryMiB:   metricInt32(card.MemoryMiB),
			Connection:  apiclient.GpuConnection(card.Connection),
			DrawsScreen: card.DrawsScreen,
			State:       apiclient.GpuCardState(card.State),
			Reason:      optional(workload.BoundedReason(card.Reason, reasonLimit)),
		}
		if workloadID, err := uuid.Parse(card.InstanceID); err == nil {
			item.WorkloadId, item.Interruptible = &workloadID, new(card.HolderTakesScreen)
		}
		reported = append(reported, item)
	}
	return reported
}
