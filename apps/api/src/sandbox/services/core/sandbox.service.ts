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
import { ID_OR_NAME_MATCH_LIMIT } from '../../../common/constants/query.constants';
import type { ScopedProjectLocation } from '../../../organization/utils/project-scope.util';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxNotFoundException } from '../../exceptions/sandbox-not-found.exception';

export const SANDBOX_DETAIL_POPULATE = [
	'workload',
	'workload.buildInfo',
	'workload.lastActivityAt',
] as const;

export interface SandboxAccessScope extends ScopedProjectLocation {
	id: string;
	state: WorkloadState;
}

@Injectable()
export class SandboxService {
	constructor(private readonly entityManager: EntityManager) {}

	async findOneByIdOrName(
		sandboxIdOrName: string,
		organizationId: string,
		returnDestroyed?: boolean,
		manager?: EntityManager
	): Promise<Sandbox> {
		const stateFilter = returnDestroyed
			? {}
			: { workload: { state: { $ne: WorkloadState.DESTROYED } } };
		const entityManager = manager ?? this.entityManager;
		const matches = await entityManager.find(
			Sandbox,
			{
				organizationId,
				...stateFilter,
				$or: [{ id: sandboxIdOrName }, { name: sandboxIdOrName }],
			},
			{ populate: SANDBOX_DETAIL_POPULATE, limit: ID_OR_NAME_MATCH_LIMIT }
		);
		const sandbox =
			matches.find(({ id }) => id === sandboxIdOrName) ??
			matches.find(({ name }) => name === sandboxIdOrName) ??
			null;

		if (!sandbox || (!returnDestroyed && isDestroyedAfterError(sandbox))) {
			throw new SandboxNotFoundException(sandboxIdOrName);
		}

		return sandbox;
	}

	async findOne(
		sandboxId: string,
		returnDestroyed?: boolean
	): Promise<Sandbox> {
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{
				id: sandboxId,
				...(returnDestroyed
					? {}
					: { workload: { state: { $ne: WorkloadState.DESTROYED } } }),
			},
			{ populate: SANDBOX_DETAIL_POPULATE }
		);

		if (!sandbox || (!returnDestroyed && isDestroyedAfterError(sandbox))) {
			throw new SandboxNotFoundException(sandboxId);
		}

		return sandbox;
	}

	reload(sandbox: Sandbox): Promise<Sandbox> {
		return this.entityManager.findOneOrFail(Sandbox, sandbox.id, {
			populate: SANDBOX_DETAIL_POPULATE,
			refresh: true,
		});
	}

	async getAccessScope(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<SandboxAccessScope> {
		const fields = [
			'id',
			'organizationId',
			'environment',
			'workload.state',
		] as const;
		const sandbox =
			(await this.entityManager.findOne(
				Sandbox,
				{ id: sandboxIdOrName, organizationId },
				{ fields, disableIdentityMap: true }
			)) ??
			(await this.entityManager.findOne(
				Sandbox,
				{ name: sandboxIdOrName, organizationId },
				{ fields, disableIdentityMap: true }
			));

		if (!sandbox?.organizationId) {
			throw new SandboxNotFoundException(sandboxIdOrName);
		}

		return {
			id: sandbox.id,
			organizationId: sandbox.organizationId,
			state: sandbox.workload.state,
			projectId: sandbox.environment?.project.id ?? null,
			environmentId: sandbox.environment?.id ?? null,
		};
	}

	async resolveWorkloadId(
		sandboxIdOrName: string,
		organizationId: string,
		manager?: EntityManager
	): Promise<string> {
		const sandbox = await this.findOneByIdOrName(
			sandboxIdOrName,
			organizationId,
			false,
			manager
		);
		return sandbox.workload.id;
	}
}

function isDestroyedAfterError({ workload }: Sandbox): boolean {
	return (
		workload.isErrored() &&
		workload.desiredState === WorkloadDesiredState.DESTROYED
	);
}
