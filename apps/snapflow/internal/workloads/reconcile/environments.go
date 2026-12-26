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
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (manager *Manager) applyEnvironments(ctx context.Context) {
	current := manager.current.Load()
	if current == nil {
		return
	}
	if err := manager.runtime.SetEnvironments(ctx, toMicroVMEnvironments(current.Environments)); err != nil {
		manager.log.WarnContext(ctx, "Failed to apply every environment network; retrying", "revision", current.Revision, "error", err)
		return
	}
	if manager.applied.Load() < current.Revision {
		manager.applied.Store(current.Revision)
		manager.reporter.request()
	}
}

func toMicroVMEnvironments(environments []apiclient.WorkloadEnvironment) []microvm.Environment {
	converted := make([]microvm.Environment, 0, len(environments))
	for _, environment := range environments {
		members := make([]microvm.EnvironmentMember, 0, len(environment.Members))
		for _, member := range environment.Members {
			members = append(members, microvm.EnvironmentMember{InstanceID: member.WorkloadId.String(), Names: member.Names})
		}
		converted = append(converted, microvm.Environment{ID: environment.Id.String(), Members: members})
	}
	return converted
}
