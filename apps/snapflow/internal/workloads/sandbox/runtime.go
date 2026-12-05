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
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

type Inventory interface {
	Inventory(context.Context) ([]microvm.Observation, error)
}

type Runtime interface {
	Inventory
	Observe(context.Context, string) (microvm.Observation, bool, error)
	Materialize(context.Context, sandboxruntime.MaterializeRequest) (sandboxruntime.StartResult, error)
	Adopt(context.Context, sandboxruntime.Assignment) error
	Start(context.Context, sandboxruntime.Assignment, map[string]string) (sandboxruntime.StartResult, error)
	Resume(context.Context, sandboxruntime.Assignment) (sandboxruntime.StartResult, error)
	Stop(context.Context, sandboxruntime.Assignment, bool) error
	Pause(context.Context, sandboxruntime.Assignment) error
	Standby(context.Context, sandboxruntime.Assignment) error
	Resize(context.Context, sandboxruntime.Assignment, *machinev1alpha1.SandboxResources) error
	UpdateNetwork(context.Context, sandboxruntime.Assignment, *machinev1alpha1.NetworkPolicy) error
	Recover(context.Context, sandboxruntime.Assignment, *machinev1alpha1.SandboxRecovery, *machinev1alpha1.SandboxSpec) error
	DaemonVersion(context.Context, string) (string, error)
	Destroy(context.Context, string) error
}
