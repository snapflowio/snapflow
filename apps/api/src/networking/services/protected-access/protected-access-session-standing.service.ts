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
import { Exposure } from '../../entities/exposure.entity';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { systemExposurePermission } from '../../utils/exposure/system-exposure-access-policy.util';
import type { StoredAccessSession } from '../../utils/protected-access-session.util';
import { AccessPrincipalStandingService } from './access-principal-standing.service';

type SessionExposure = Pick<
	Exposure,
	| 'id'
	| 'generation'
	| 'desiredState'
	| 'deletionRequestedAt'
	| 'serviceId'
	| 'sandboxId'
>;

@Injectable()
export class ProtectedAccessSessionStandingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly principals: AccessPrincipalStandingService
	) {}

	async findRevoked(
		sessions: readonly StoredAccessSession[],
		observedAt: Date
	): Promise<Set<string>> {
		if (sessions.length === 0) return new Set();
		const manager = this.entityManager.fork();
		const unique = (values: string[]) => [...new Set(values)];
		const [exposures, backends] = await Promise.all([
			manager.find(
				Exposure,
				{ id: { $in: unique(sessions.map((s) => s.exposureId)) } },
				{
					fields: [
						'id',
						'generation',
						'desiredState',
						'deletionRequestedAt',
						'serviceId',
						'sandboxId',
					],
				}
			),
			manager.find(
				ExposureBackend,
				{
					id: { $in: unique(sessions.map((s) => s.backendId)) },
					state: EXPOSURE_BACKEND_STATE.ACTIVE,
					leaseExpiresAt: { $gt: observedAt },
				},
				{ fields: ['id'] }
			),
		]);
		const exposureById = new Map<string, SessionExposure>(
			exposures.map((exposure) => [exposure.id, exposure])
		);
		const activeBackendIds = new Set(backends.map(({ id }) => id));
		const reachable = sessions.flatMap((session) => {
			const exposure = exposureById.get(session.exposureId);
			return exposure &&
				routeInGoodStanding(session, exposure) &&
				activeBackendIds.has(session.backendId)
				? [{ session, exposure }]
				: [];
		});
		const inGoodStanding = await this.principals.findInGoodStanding(
			reachable.map(({ session, exposure }) => ({
				key: session.sessionId,
				principal: session,
				permission: systemExposurePermission(
					session.systemService,
					exposure.serviceId
				),
				serviceId: exposure.serviceId,
				sandboxId: exposure.sandboxId,
			})),
			observedAt
		);
		return new Set(
			sessions
				.map(({ sessionId }) => sessionId)
				.filter((sessionId) => !inGoodStanding.has(sessionId))
		);
	}
}

function routeInGoodStanding(
	session: StoredAccessSession,
	exposure: SessionExposure
): boolean {
	return (
		exposure.generation === session.exposureGeneration &&
		exposure.desiredState === EXPOSURE_DESIRED_STATE.ACTIVE &&
		!exposure.deletionRequestedAt
	);
}
