// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Inventory interface {
	Inventory(context.Context) ([]microvm.Observation, error)
}

type Runtime interface {
	Inventory
	Observe(context.Context, string) (microvm.Observation, error)
	Materialize(context.Context, sandboxruntime.MaterializeRequest) (sandboxruntime.StartResult, error)
	Adopt(context.Context, sandboxruntime.Assignment) error
	Start(context.Context, sandboxruntime.Assignment, map[string]string) (sandboxruntime.StartResult, error)
	Resume(context.Context, sandboxruntime.Assignment) (sandboxruntime.StartResult, error)
	Stop(context.Context, sandboxruntime.Assignment, sandboxruntime.StopRequest) error
	Pause(context.Context, sandboxruntime.Assignment) error
	Standby(context.Context, sandboxruntime.Assignment) error
	Resize(context.Context, sandboxruntime.Assignment, *apiclient.SandboxResources) error
	UpdateNetwork(context.Context, sandboxruntime.Assignment, *apiclient.NetworkPolicy) error
	Recover(context.Context, sandboxruntime.Assignment, *apiclient.SandboxSpec) error
	Ready(context.Context, string) (sandboxruntime.StartResult, error)
	Destroy(context.Context, string) error
	MarkReleasing(string) func()
}
