/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Environment } from '../../environment/entities/environment.entity';
import { PreviewDeployment } from '../../preview-deployment/entities/preview-deployment.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { Service } from '../../service/entities/service.entity';
import type { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';

type WorkloadOwner = Pick<Workload, 'ownerKind' | 'ownerId'>;

export type UsageAttribution = Pick<
	WorkloadUsagePeriod,
	'serviceId' | 'environmentId' | 'projectId' | 'sandboxId'
>;

const UNATTRIBUTED: UsageAttribution = {
	serviceId: null,
	environmentId: null,
	projectId: null,
	sandboxId: null,
};

export async function usageAttribution(
	manager: EntityManager,
	owner: WorkloadOwner
): Promise<UsageAttribution> {
	if (owner.ownerKind === WorkloadOwnerKind.SANDBOX) {
		const sandbox = await manager.findOne(Sandbox, { id: owner.ownerId });
		return {
			...UNATTRIBUTED,
			sandboxId: owner.ownerId,
			environmentId: sandbox?.environmentId ?? null,
			projectId: sandbox?.environment?.project.id ?? null,
		};
	}
	const serviceId = await owningServiceId(manager, owner);
	if (!serviceId) return UNATTRIBUTED;
	const service = await manager.findOne(
		Service,
		{ id: serviceId },
		{ fields: ['environmentId'], disableIdentityMap: true }
	);
	const environment =
		service &&
		(await manager.findOne(
			Environment,
			{ id: service.environmentId },
			{ fields: ['projectId'], disableIdentityMap: true }
		));
	return {
		...UNATTRIBUTED,
		serviceId,
		environmentId: service?.environmentId ?? null,
		projectId: environment?.projectId ?? null,
	};
}

export async function workloadDisplayName(
	manager: EntityManager,
	workload: WorkloadOwner & Pick<Workload, 'name'>
): Promise<string> {
	const serviceId = await owningServiceId(manager, workload);
	const service =
		serviceId &&
		(await manager.findOne(
			Service,
			{ id: serviceId },
			{ fields: ['name'], disableIdentityMap: true }
		));
	return service ? service.name : workload.name;
}

async function owningServiceId(
	manager: EntityManager,
	{ ownerKind, ownerId }: WorkloadOwner
): Promise<string | null> {
	switch (ownerKind) {
		case WorkloadOwnerKind.SERVICE:
		case WorkloadOwnerKind.BUILD:
			return ownerId;
		case WorkloadOwnerKind.PREVIEW: {
			const preview = await manager.findOne(
				PreviewDeployment,
				{ id: ownerId },
				{ fields: ['serviceId'], disableIdentityMap: true }
			);
			return preview?.serviceId ?? null;
		}
		default:
			return null;
	}
}
