// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Inventory interface {
	Inventory(context.Context) ([]microvm.Observation, error)
	StatusChanged() <-chan struct{}
}

type Runtime interface {
	Inventory
	Observe(context.Context, string) (microvm.Observation, error)
	Materialize(context.Context, vmruntime.MaterializeRequest) (vmruntime.StartResult, error)
	Adopt(context.Context, vmruntime.Assignment) error
	Start(context.Context, vmruntime.Assignment, map[string]string) (vmruntime.StartResult, error)
	Resume(context.Context, vmruntime.Assignment) (vmruntime.StartResult, error)
	Stop(context.Context, vmruntime.Assignment, vmruntime.StopRequest) error
	Pause(context.Context, vmruntime.Assignment) error
	Standby(context.Context, vmruntime.Assignment) error
	Resize(context.Context, vmruntime.Assignment, *apiclient.WorkloadResources) error
	UpdateNetwork(context.Context, vmruntime.Assignment, *apiclient.NetworkPolicy) error
	Recover(context.Context, vmruntime.Assignment, *apiclient.WorkloadSpec) error
	Ready(context.Context, string) (vmruntime.StartResult, error)
	Destroy(context.Context, string) error
	ListVolumes(context.Context) ([]microvm.Volume, error)
	DeleteVolume(context.Context, string) error
	MarkReleasing(string) func()
	SetEnvironments(context.Context, []microvm.Environment) error
}
