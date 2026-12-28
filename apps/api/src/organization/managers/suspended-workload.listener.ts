/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { SandboxLifecycleService } from '../../sandbox/services/lifecycle/sandbox-lifecycle.service';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import { OrganizationEvents } from '../constants/organization-events.constants';
import { Organization } from '../entities/organization.entity';
import { OrganizationSuspendedWorkloadStoppedEvent } from '../events/organization-suspended-workload-stopped.event';
import { isSuspensionActive } from '../utils/organization-suspension.util';

@Injectable()
export class SuspendedWorkloadListener {
	private readonly logger = new Logger(SuspendedWorkloadListener.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxLifecycleService,
		private readonly services: ServiceActionService,
		private readonly workloads: WorkloadLifecycleService
	) {}

	@OnEvent(OrganizationEvents.SUSPENDED_WORKLOAD_STOPPED)
	@IsolatedEntityManagerContext()
	async handleSuspendedWorkloadStopped({
		workloadId,
	}: OrganizationSuspendedWorkloadStoppedEvent): Promise<void> {
		const workload = await this.entityManager.findOne(Workload, {
			id: workloadId,
			desiredState: WorkloadDesiredState.STARTED,
		});
		if (!workload) return;
		const organization = await this.entityManager.findOne(
			Organization,
			workload.organizationId,
			{ fields: ['suspended', 'suspendedUntil'] }
		);
		if (!organization || !isSuspensionActive(organization)) return;
		try {
			await this.stop(workload);
		} catch (error) {
			this.logger.error(
				`Workload ${workloadId} of suspended organization ${workload.organizationId} did not stop; the next sweep tries again`,
				error
			);
		}
	}

	private async stop(workload: Workload): Promise<void> {
		const { id, organizationId, ownerId, ownerKind } = workload;
		switch (ownerKind) {
			case WorkloadOwnerKind.SANDBOX:
				await this.sandboxes.stop(id, organizationId);
				return;
			case WorkloadOwnerKind.SERVICE:
				await this.services.stop(organizationId, ownerId);
				return;
			case WorkloadOwnerKind.PREVIEW:
			case WorkloadOwnerKind.BUILD:
			case WorkloadOwnerKind.SPOT_CHECK:
				await this.workloads.stop(workload);
				return;
			default:
				ownerKind satisfies never;
		}
	}
}
