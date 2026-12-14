// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) trackRegistryCredentials(ctx context.Context, job *apiclient.Job) (context.Context, *workload.RegistryCredentials) {
	return workload.TrackRegistryCredentials(ctx, job.Payload)
}

func rotateRegistryCredentials(credentials *workload.RegistryCredentials, renewed *apiclient.Job) {
	if renewed != nil {
		credentials.Rotate(renewed.Registries)
	}
}
