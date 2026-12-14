/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { apiError } from '../../../common/utils/error/api-error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { observeOperation } from '../../../infra/logging/utils/operation-observability.util';
import { NETWORK_WAKE_TOPIC } from '../../../networking/constants/networking.constants';
import {
	MACHINE_AUTHORIZATION_SCHEME,
	MACHINE_SESSION_DURATION_MS,
	MACHINE_SESSION_TOKEN_BYTES,
	MACHINE_SESSION_TOKEN_HASH_ALGORITHM,
} from '../../constants/machine-session.constants';
import {
	MachineSessionDto,
	RenewMachineSessionDto,
} from '../../dto/machine-session.dto';
import { Machine } from '../../entities/machine.entity';
import { MachineSession } from '../../entities/machine-session.entity';
import { MachineApiErrorCode } from '../../enums/machine-api-error-code.enum';
import { MachineSessionExpiry } from '../../enums/machine-session-expiry.enum';
import { MachineState } from '../../enums/machine-state.enum';
import {
	MACHINE_SESSION_EXPIRED_MESSAGE,
	MACHINE_SESSION_FENCED_MESSAGE,
} from '../../utils/machine-error.util';
import { lockMachineForUpdate } from '../../utils/machine-lock.util';
import { machineRemoved } from '../../utils/machine-removed.util';
import { MachineEdgeFenceService } from './machine-edge-fence.service';
import { MachineLocationService } from './machine-location.service';
import { MachineProofService } from './machine-proof.service';

@Injectable()
export class MachineSessionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineProofService: MachineProofService,
		private readonly machineLocation: MachineLocationService,
		private readonly wakes: ControlWakeService,
		private readonly edgeFence: MachineEdgeFenceService
	) {}

	async create(
		machineId: string,
		request: Request
	): Promise<MachineSessionDto> {
		const verifiedKeyId = await this.machineProofService.verify(
			request,
			await this.entityManager.findOne(
				Machine,
				{ id: machineId },
				{ disableIdentityMap: true }
			)
		);
		return this.entityManager.transactional(
			async (manager) => {
				const machine = await lockMachineForUpdate(manager, machineId);
				if (machine?.identityKeyId !== verifiedKeyId) {
					throw machineRemoved('The machine was removed');
				}

				const now = await databaseNow(manager);
				this.machineLocation.locate(machine, request.ip);
				await manager.nativeUpdate(
					MachineSession,
					{ machineId, revokedAt: null },
					{ revokedAt: now, updatedAt: now }
				);

				machine.sessionGeneration += 1;
				machine.state = MachineState.INITIALIZING;
				machine.readinessReason = null;
				const expiresAt = addMilliseconds(now, MACHINE_SESSION_DURATION_MS);
				machine.sessionExpiresAt = expiresAt;
				this.advanceTunnelPlan(manager, machine, now);

				const token = randomBytes(MACHINE_SESSION_TOKEN_BYTES).toString(
					'base64url'
				);
				const session = new MachineSession();
				session.id = randomUUID();
				session.machineId = machineId;
				session.generation = machine.sessionGeneration;
				session.tokenHash = this.hashToken(token);
				session.expiresAt = expiresAt;
				session.revokedAt = null;
				session.createdAt = now;
				session.updatedAt = now;
				manager.persist(session);
				await this.edgeFence.republish(manager, machineId, now);

				return {
					sessionId: session.id,
					tokenType: MACHINE_AUTHORIZATION_SCHEME,
					token,
					expiresAt: session.expiresAt.toISOString(),
					generation: session.generation,
				} satisfies MachineSessionDto;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	authenticate(
		request: Request,
		expiry: MachineSessionExpiry = MachineSessionExpiry.ENFORCED
	): Promise<{ machine: Machine; session: MachineSession }> {
		return observeOperation('machine.session.authenticate', {}, () =>
			this.authenticateRequest(request, expiry)
		);
	}

	private async authenticateRequest(
		request: Request,
		expiry: MachineSessionExpiry
	): Promise<{ machine: Machine; session: MachineSession }> {
		const token = this.readAuthorization(request);
		const observedAt = await databaseNow(this.entityManager);
		const session = await this.entityManager.findOne(MachineSession, {
			tokenHash: this.hashToken(token),
		});
		if (!session) {
			throw new UnauthorizedException(
				apiError(
					MachineApiErrorCode.SESSION_INVALID,
					'The machine session is invalid or expired. Reconnect the machine to start a new session.'
				)
			);
		}
		const machine = await this.entityManager.findOne(Machine, {
			id: session.machineId,
		});
		const rejection = machineSessionRejection(
			machine,
			session,
			observedAt,
			expiry
		);
		if (rejection || !machine) throw rejection ?? machineSessionFenced();
		await this.machineProofService.verify(request, machine, token);
		return { machine, session };
	}

	async assertCurrent(
		manager: EntityManager,
		machineId: string,
		sessionId: string,
		now?: Date
	): Promise<Machine> {
		const observedAt = now ?? (await databaseNow(manager));
		const machine = await manager.findOne(
			Machine,
			{ id: machineId },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		if (!machine) throw machineSessionFenced();

		const session = await manager.findOne(MachineSession, {
			id: sessionId,
			machineId,
		});
		const rejection = machineSessionRejection(machine, session, observedAt);
		if (rejection) throw rejection;
		return machine;
	}

	async renew(session: MachineSession): Promise<RenewMachineSessionDto> {
		return this.entityManager.transactional(
			async (manager) => {
				const machine = await lockMachineForUpdate(manager, session.machineId);
				const current = await manager.findOne(
					MachineSession,
					{ id: session.id },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				const now = await databaseNow(manager);
				if (
					!machine ||
					!current ||
					machineSessionRejection(
						machine,
						current,
						now,
						MachineSessionExpiry.RENEWABLE
					)
				) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.SESSION_NOT_RENEWABLE,
							'The machine session can no longer be renewed. Reconnect the machine to start a new session.'
						)
					);
				}
				current.expiresAt = addMilliseconds(now, MACHINE_SESSION_DURATION_MS);
				machine.sessionExpiresAt = current.expiresAt;
				this.advanceTunnelPlan(manager, machine, now);
				return { expiresAt: current.expiresAt.toISOString() };
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async close(session: MachineSession): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const machine = await lockMachineForUpdate(manager, session.machineId);
				const current = await manager.findOne(
					MachineSession,
					{ id: session.id },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				const now = await databaseNow(manager);
				if (
					!machine ||
					!current ||
					current.revokedAt ||
					machine.sessionGeneration !== current.generation
				) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.SESSION_FENCED,
							MACHINE_SESSION_FENCED_MESSAGE
						)
					);
				}
				current.revokedAt = now;
				machine.sessionExpiresAt = null;
				const closedState = machineStateAfterSessionClose(machine.state);
				machine.state = closedState.state;
				if (closedState.clearReadinessReason) {
					machine.readinessReason = null;
				}
				this.advanceTunnelPlan(manager, machine, now);
				await this.edgeFence.republish(manager, machine.id, now);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private hashToken(token: string): string {
		return createHash(MACHINE_SESSION_TOKEN_HASH_ALGORITHM)
			.update(token)
			.digest('hex');
	}

	private advanceTunnelPlan(
		manager: EntityManager,
		machine: Machine,
		generatedAt: Date
	): void {
		machine.tunnelPlanVersion = (
			BigInt(machine.tunnelPlanVersion) + 1n
		).toString();
		machine.tunnelPlanGeneratedAt = generatedAt;
		this.wakes.notifyAfterCommit(
			manager,
			NETWORK_WAKE_TOPIC.MACHINE_TUNNEL_PLAN,
			[machine.id]
		);
	}

	private readAuthorization(request: Request): string {
		const authorization = request.headers.authorization?.trim();
		const match = authorization?.match(/^(\S+)\s+(\S+)$/);
		if (
			!match ||
			match[1].toLowerCase() !== MACHINE_AUTHORIZATION_SCHEME.toLowerCase()
		) {
			throw new UnauthorizedException(
				apiError(
					MachineApiErrorCode.SESSION_INVALID,
					`The Authorization header must use the ${MACHINE_AUTHORIZATION_SCHEME} scheme. Send the machine session token with that scheme.`
				)
			);
		}
		return match[2];
	}
}

function machineStateAfterSessionClose(state: MachineState) {
	if (state === MachineState.INITIALIZING) {
		return { state: MachineState.FAILED, clearReadinessReason: false } as const;
	}
	if (
		state === MachineState.FAILED ||
		state === MachineState.DISABLED ||
		state === MachineState.DECOMMISSIONED
	) {
		return { state, clearReadinessReason: false } as const;
	}
	return {
		state: MachineState.DRAINING,
		clearReadinessReason: true,
	} as const;
}

function machineSessionFenced(): UnauthorizedException {
	return new UnauthorizedException(
		apiError(MachineApiErrorCode.SESSION_FENCED, MACHINE_SESSION_FENCED_MESSAGE)
	);
}

function machineSessionRejection(
	machine: Pick<Machine, 'sessionGeneration'> | null,
	session: Pick<
		MachineSession,
		'generation' | 'expiresAt' | 'revokedAt'
	> | null,
	observedAt: Date,
	expiry: MachineSessionExpiry = MachineSessionExpiry.ENFORCED
): UnauthorizedException | null {
	if (
		!machine ||
		!session ||
		session.revokedAt ||
		machine.sessionGeneration !== session.generation
	) {
		return machineSessionFenced();
	}
	if (
		expiry === MachineSessionExpiry.ENFORCED &&
		session.expiresAt <= observedAt
	) {
		return new UnauthorizedException(
			apiError(
				MachineApiErrorCode.SESSION_EXPIRED,
				MACHINE_SESSION_EXPIRED_MESSAGE
			)
		);
	}
	return null;
}
