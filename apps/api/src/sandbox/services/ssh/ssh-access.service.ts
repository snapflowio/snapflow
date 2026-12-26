/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import {
	AccessPrincipalStandingService,
	type PrincipalAccess,
} from '../../../networking/services/protected-access/access-principal-standing.service';
import { SANDBOX_WRITE_PERMISSION } from '../../../networking/utils/exposure/system-exposure-access-policy.util';
import type { AccessRequester } from '../../../networking/utils/protected-access-session.util';
import { User } from '../../../user/entities/user.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { WorkloadErrorCode } from '../../../workload/enums/workload-error-code.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { StateChangeInProgressException } from '../../../workload/exceptions/state-change-in-progress.exception';
import type { IssuedSshAccess, SshAccessGrant } from '../../dto/ssh-access.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SshAccess } from '../../entities/ssh-access.entity';
import {
	hashSshAccessToken,
	newSshAccessToken,
} from '../../utils/ssh-access-token.util';
import { SandboxService } from '../core/sandbox.service';

export interface ValidSshAccess {
	access: SshAccess;
	placement: WorkloadPlacement;
	sandbox: Sandbox;
}

@Injectable()
export class SshAccessService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxes: SandboxService,
		private readonly principals: AccessPrincipalStandingService
	) {}

	async create(
		sandboxIdOrName: string,
		expiresInMinutes: number,
		holder: AccessRequester,
		manager?: EntityManager
	): Promise<IssuedSshAccess> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			holder.organizationId,
			false,
			manager
		);
		const { workload } = sandbox;
		if (workload.state !== WorkloadState.STARTED) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'SSH access can only be created for a started sandbox. Start the sandbox, then try again.'
				)
			);
		}
		if (workload.pending) {
			throw new StateChangeInProgressException();
		}

		const entityManager = manager ?? this.entityManager;
		const placement = await entityManager.findOne(WorkloadPlacement, {
			workloadId: workload.id,
			releasedAt: null,
		});
		if (!placement) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'SSH access can only be created for a sandbox running on a machine. Start the sandbox, then try again.'
				)
			);
		}
		const now = new Date();
		const token = newSshAccessToken();
		const access = await entityManager.upsert(
			SshAccess,
			{
				id: randomUUID(),
				sandboxId: sandbox.id,
				placementId: placement.id,
				userId: holder.userId,
				credentialType: holder.credential.type,
				credentialId: holder.credential.id,
				tokenHash: hashSshAccessToken(token),
				expiresAt: addMilliseconds(
					now,
					expiresInMinutes * MILLISECONDS_PER_MINUTE
				),
				createdAt: now,
				updatedAt: now,
			},
			{
				onConflictFields: ['sandboxId', 'userId'],
				onConflictMergeFields: [
					'placementId',
					'credentialType',
					'credentialId',
					'tokenHash',
					'expiresAt',
					'createdAt',
					'updatedAt',
				],
			}
		);
		return {
			id: access.id,
			sandboxId: access.sandboxId,
			token,
			expiresAt: access.expiresAt,
			createdAt: access.createdAt,
			updatedAt: access.updatedAt,
		};
	}

	async revoke(
		sandboxIdOrName: string,
		token: string | undefined,
		organizationId: string
	): Promise<Sandbox> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		await this.entityManager.nativeDelete(SshAccess, {
			sandboxId: sandbox.id,
			...(token ? { tokenHash: hashSshAccessToken(token) } : {}),
		});
		return sandbox;
	}

	async revokeGrant(
		sandboxIdOrName: string,
		accessId: string,
		organizationId: string
	): Promise<void> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		await this.entityManager.nativeDelete(SshAccess, {
			id: accessId,
			sandboxId: sandbox.id,
		});
	}

	async listActive(
		sandboxIdOrName: string,
		organizationId: string
	): Promise<SshAccessGrant[]> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);
		const now = new Date();
		const unexpired = await this.entityManager.find(
			SshAccess,
			{ sandboxId: sandbox.id, expiresAt: { $gt: now } },
			{ orderBy: { expiresAt: 'asc' } }
		);
		const inGoodStanding = await this.principals.findInGoodStanding(
			unexpired.map((access) => heldAccess(access, organizationId)),
			now
		);
		const active = unexpired.filter(({ id }) => inGoodStanding.has(id));
		const users = await this.entityManager.find(
			User,
			{ id: { $in: [...new Set(active.map(({ userId }) => userId))] } },
			{ fields: ['id', 'name', 'email'] }
		);
		const names = new Map(
			users.map(({ id, name, email }) => [id, name || email])
		);
		return active.flatMap((access) => {
			const name = names.get(access.userId);
			return name === undefined ? [] : [{ ...access, createdByName: name }];
		});
	}

	async validate(token: string): Promise<ValidSshAccess | null> {
		const now = new Date();
		const access = await this.entityManager.findOne(SshAccess, {
			tokenHash: hashSshAccessToken(token),
		});
		if (!access || access.expiresAt < now) return null;
		const placement = await this.entityManager.findOne(WorkloadPlacement, {
			id: access.placementId,
			releasedAt: null,
		});
		if (!placement) return null;
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{ id: access.sandboxId },
			{ populate: ['workload'] }
		);
		if (!sandbox?.organizationId) return null;
		const inGoodStanding = await this.principals.findInGoodStanding(
			[heldAccess(access, sandbox.organizationId)],
			now
		);
		if (!inGoodStanding.has(access.id)) {
			await this.entityManager.nativeDelete(SshAccess, {
				id: access.id,
				tokenHash: access.tokenHash,
			});
			return null;
		}
		return { access, placement, sandbox };
	}
}

function heldAccess(
	access: SshAccess,
	organizationId: string
): PrincipalAccess {
	return {
		key: access.id,
		principal: {
			userId: access.userId,
			organizationId,
			credential: { type: access.credentialType, id: access.credentialId },
		},
		permission: SANDBOX_WRITE_PERMISSION,
		serviceId: null,
		sandboxId: access.sandboxId,
	};
}
