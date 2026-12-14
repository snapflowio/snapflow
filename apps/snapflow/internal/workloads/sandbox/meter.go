// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type UsageMeter interface {
	Flush(context.Context, sandboxruntime.Assignment)
	Sample(sandboxruntime.Assignment)
	Prepare(context.Context, sandboxruntime.Assignment, apiclient.SandboxResources) func()
}
