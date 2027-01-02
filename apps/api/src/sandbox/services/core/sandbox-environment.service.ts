/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { isForeignKeyViolation } from '../../../common/utils/error/database-error.util';
import { Environment } from '../../../environment/entities/environment.entity';
import { EnvironmentNotFoundException } from '../../../environment/exceptions/environment-not-found.exception';
import { environmentMachine } from '../../../environment/queries/environment-machine.query';
import {
	placementOn,
	preferredPlacement,
} from '../../../environment/utils/environment-placement.util';
import {
	lockRowIdsForNoKeyUpdate,
	lockRowsForNoKeyUpdate,
} from '../../../infra/database/utils/row-lock.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineDesiredStateRevisionService } from '../../../machine/services/desired-state/machine-desired-state-revision.service';
import { isolatesWithContainers } from '../../../machine/utils/machine-tenancy.util';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { enqueueRealtimeBroadcasts } from '../../../notification/utils/realtime-broadcast.util';
import { MEMBER_ACCESS_ERRORS } from '../../../organization/exceptions/member-access.exception';
import type { EnvironmentTarget } from '../../../organization/queries/environment-target.query';
import { MemberAccessService } from '../../../organization/services/member-access.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { applyPlacement } from '../../../placement/utils/workload-placement.util';
import { UsageReattributionService } from '../../../usage/services/usage-reattribution.service';
import type { PlacementRequestDto } from '../../../workload/dto/placement.dto';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { SANDBOX_ENVIRONMENT_FOREIGN_KEY } from '../../constants/sandbox.constants';
import type { SetSandboxEnvironmentDto } from '../../dto/sandbox-environment.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SshAccess } from '../../entities/ssh-access.entity';
import { SandboxNotFoundException } from '../../exceptions/sandbox-not-found.exception';
import { SandboxService } from './sandbox.service';

interface EnvironmentPlacement {
	request: PlacementRequestDto;
	preferences: PlacementRequestDto;
}

async function keepsPinnedMachine(
	manager: EntityManager,
	{ pinnedMachineId }: Workload
): Promise<boolean> {
	return (
		pinnedMachineId !== null &&
		isolatesWithContainers(
			await manager.findOneOrFail(Machine, { id: pinnedMachineId })
		)
	);
}

function keepOn(workload: Workload, machineId: string): void {
	workload.placementKind = PlacementKind.PINNED;
	workload.pinnedMachineId = machineId;
}

export function environmentGone(error: unknown): unknown {
	return isForeignKeyViolation(error, SANDBOX_ENVIRONMENT_FOREIGN_KEY)
		? new EnvironmentNotFoundException()
		: error;
}

function joinedNetwork({
	environmentId,
	joinEnvironmentNetwork,
}: Pick<Sandbox, 'environmentId' | 'joinEnvironmentNetwork'>): string | null {
	return joinEnvironmentNetwork ? environmentId : null;
}

@Injectable()
export class SandboxEnvironmentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxService,
		private readonly memberAccess: MemberAccessService,
		private readonly revisions: MachineDesiredStateRevisionService,
		private readonly usage: UsageReattributionService,
		private readonly placements: WorkloadPlacementResolverService
	) {}

	async requireTarget(
		authContext: OrganizationAuthContext,
		environmentId: string | null | undefined
	): Promise<EnvironmentTarget | null> {
		if (!environmentId) {
			if (await this.memberAccess.reachesOutsideProjects(authContext)) {
				return null;
			}
			throw MEMBER_ACCESS_ERRORS.environmentRequired();
		}
		const target = await this.memberAccess.environmentTarget(
			authContext,
			environmentId
		);
		if (!target) throw new EnvironmentNotFoundException();
		return target;
	}

	async place(
		manager: EntityManager,
		{ id }: Pick<EnvironmentTarget, 'id'>
	): Promise<EnvironmentPlacement> {
		const [environment] = await lockRowsForNoKeyUpdate(manager, Environment, [
			id,
		]);
		if (!environment) throw new EnvironmentNotFoundException();
		return {
			request: placementOn(
				await environmentMachine(manager, id),
				environment,
				environment.placement
			),
			preferences: preferredPlacement(environment.placement),
		};
	}

	async pinPlaced(
		manager: EntityManager,
		{ workload }: Sandbox,
		{ request, preferences }: EnvironmentPlacement
	): Promise<void> {
		if (!workload.machineId) return;
		if (request.kind === PlacementKind.PINNED) {
			const { request: flexible } = await this.placements.resolvePlacement(
				workload.organizationId,
				{ ...preferences, interruptible: workload.placementInterruptible },
				undefined
			);
			const accepted = workload.placementAllowsContainerIsolation;
			applyPlacement(workload, { request: flexible });
			workload.placementAllowsContainerIsolation ||= accepted;
		}
		keepOn(workload, workload.machineId);
		await manager.flush();
	}

	async set(
		authContext: OrganizationAuthContext,
		sandboxIdOrName: string,
		input: SetSandboxEnvironmentDto
	): Promise<Sandbox> {
		await this.requireTarget(authContext, input.environmentId);
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		if (await this.apply(sandbox, input)) {
			await this.usage.afterMove(sandbox.workload.id);
		}
		return this.sandboxes.reload(sandbox);
	}

	private async apply(
		{ id, organizationId, workload: { id: workloadId } }: Sandbox,
		{ environmentId, joinEnvironmentNetwork }: SetSandboxEnvironmentDto
	): Promise<boolean> {
		try {
			return await this.entityManager.fork().transactional(async (manager) => {
				const joining = joinEnvironmentNetwork ? environmentId : null;
				if (joining) {
					await lockRowIdsForNoKeyUpdate(manager, Environment, [joining]);
				}
				const [workload] = await lockRowsForNoKeyUpdate(
					manager,
					Workload,
					[workloadId],
					{ desiredState: { $ne: WorkloadDesiredState.DESTROYED } }
				);
				if (!workload) throw new SandboxNotFoundException(id);
				const sandbox = await manager.findOneOrFail(Sandbox, { id });
				const network = joinedNetwork(sandbox);
				const moved = sandbox.environmentId !== environmentId;
				if (joining !== network) {
					await this.changeNetwork(manager, workload, network, joining);
				}
				sandbox.environmentId = environmentId;
				sandbox.joinEnvironmentNetwork = joinEnvironmentNetwork;
				await manager.flush();
				await enqueueRealtimeBroadcasts(manager, organizationId, [
					{
						topic: REALTIME_TOPIC.SANDBOX_ENVIRONMENT_UPDATED,
						data: { sandboxId: id },
					},
				]);
				if (moved) await manager.nativeDelete(SshAccess, { sandboxId: id });
				if (workload.machineId && joining !== network) {
					await this.revisions.advance(manager, [workload.machineId]);
				}
				return moved;
			});
		} catch (error) {
			throw environmentGone(error);
		}
	}

	private async changeNetwork(
		manager: EntityManager,
		workload: Workload,
		left: string | null,
		joining: string | null
	): Promise<void> {
		if (workload.placementWholeMachine) return;
		if (left && !(await keepsPinnedMachine(manager, workload))) {
			workload.placementKind = PlacementKind.FLEXIBLE;
			workload.pinnedMachineId = null;
		}
		const { machineId } = workload;
		if (!joining || !machineId) return;
		const used = await environmentMachine(manager, joining);
		if (!used || used === machineId) keepOn(workload, machineId);
	}
}
