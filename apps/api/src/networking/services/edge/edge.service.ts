/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { assertDistinctPortRanges } from '@snapflow/schemas/networking/utils/port-range.util';
import type { CursorPage } from '../../../common/dto/cursor-page.dto';
import { apiError } from '../../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { EDGE_DEFAULTS, EDGE_IDENTITY } from '../../constants/edge.constants';
import {
	type CreateEdgeDto,
	type CreateEdgeResponseDto,
	type EdgeDto,
	type EdgeEnrollmentSecretDto,
	toEdgeDto,
	type UpdateEdgeStatusDto,
} from '../../dto/edge.dto';
import { Edge } from '../../entities/edge.entity';
import { EdgeSession } from '../../entities/edge-session.entity';
import { EDGE_STATUS } from '../../enums/edge-status.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import { hashEdgeSecret } from '../../utils/edge/edge-identity.util';
import {
	edgePortInventoryIncomplete,
	missingReservedPorts,
} from '../../utils/edge/edge-port-inventory.util';
import { lockEdges } from '../../utils/network-lock.util';
import { EDGE_NOT_FOUND } from '../../utils/networking-error.util';
import { PublicPortReservationService } from '../exposure/public-port-reservation.service';

interface DevelopmentEdgeEnrollment extends CreateEdgeDto {
	id: string;
	enrollmentSecret: string;
}

@Injectable()
export class EdgeService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly reservations: PublicPortReservationService
	) {}

	async create(input: CreateEdgeDto): Promise<CreateEdgeResponseDto> {
		this.validatePortInventory(input);
		const now = await databaseNow(this.entityManager);
		const enrollment = this.createEnrollmentSecret(now);
		const edge = this.entityManager.create(Edge, {
			id: randomUUID(),
			...input,
			capacityProfile: input.capacityProfile ?? EDGE_DEFAULTS.capacityProfile,
			name: input.name.trim(),
			publicHost: this.normalizeHostname(input.publicHost),
			status: EDGE_STATUS.ENROLLING,
			identityPublicKey: null,
			identityKeyId: null,
			identityKeyRegisteredAt: null,
			enrollmentSecretHash: hashEdgeSecret(enrollment.secret),
			enrollmentSecretExpiresAt: enrollment.expiresAt,
			enrollmentCompletedAt: null,
			credentialGeneration: 1,
			routeTableVersion: '0',
			routeTableGeneratedAt: now,
			routeTablePublishedVersion: null,
			routeTablePublishedDigest: null,
			sessionGeneration: 0,
			usageEpoch: 0,
			sessionExpiresAt: null,
			lastHeartbeatAt: null,
			lastStartedAt: null,
			lastReportedVersion: null,
			lastReportedRouteTableVersion: null,
			observedCapacity: null,
			createdAt: now,
			updatedAt: now,
		});

		try {
			this.entityManager.persist(edge);
			await this.entityManager.flush();
			return {
				...toEdgeDto(edge),
				enrollmentSecret: enrollment.secret,
				enrollmentSecretExpiresAt: enrollment.expiresAt.toISOString(),
			};
		} catch (error: unknown) {
			if (isUniqueViolation(error)) {
				throw new ConflictException(
					apiError(
						NetworkingErrorCode.EDGE_IDENTITY_REGISTERED,
						'An Edge with this name or identity already exists. Choose another name.'
					)
				);
			}
			throw error;
		}
	}

	async ensureDevelopmentEnrollment(
		input: DevelopmentEdgeEnrollment
	): Promise<boolean> {
		this.validatePortInventory(input);
		const existing = await this.entityManager.findOne(Edge, { id: input.id });
		if (existing) existing.portInventory = input.portInventory;
		if (existing?.enrollmentCompletedAt) {
			await this.entityManager.flush();
			return false;
		}

		const now = await databaseNow(this.entityManager);
		const enrollmentSecretHash = hashEdgeSecret(input.enrollmentSecret);
		const enrollmentSecretExpiresAt = addMilliseconds(
			now,
			EDGE_IDENTITY.enrollmentDurationMilliseconds
		);
		if (existing) {
			existing.enrollmentSecretHash = enrollmentSecretHash;
			existing.enrollmentSecretExpiresAt = enrollmentSecretExpiresAt;
			existing.updatedAt = now;
			await this.entityManager.flush();
			return true;
		}

		const edge = this.entityManager.create(Edge, {
			id: input.id,
			name: input.name.trim(),
			publicHost: this.normalizeHostname(input.publicHost),
			tunnelAddress: input.tunnelAddress,
			publicAddresses: input.publicAddresses,
			portInventory: input.portInventory,
			capacityProfile: input.capacityProfile ?? EDGE_DEFAULTS.capacityProfile,
			supportedProtocols: input.supportedProtocols,
			status: EDGE_STATUS.ENROLLING,
			identityPublicKey: null,
			identityKeyId: null,
			identityKeyRegisteredAt: null,
			enrollmentSecretHash,
			enrollmentSecretExpiresAt,
			enrollmentCompletedAt: null,
			credentialGeneration: 1,
			routeTableVersion: '0',
			routeTableGeneratedAt: now,
			routeTablePublishedVersion: null,
			routeTablePublishedDigest: null,
			sessionGeneration: 0,
			usageEpoch: 0,
			sessionExpiresAt: null,
			lastHeartbeatAt: null,
			lastStartedAt: null,
			lastReportedVersion: null,
			lastReportedRouteTableVersion: null,
			observedCapacity: null,
			createdAt: now,
			updatedAt: now,
		});
		this.entityManager.persist(edge);
		await this.entityManager.flush();
		return true;
	}

	async findAll(limit: number, cursor?: string): Promise<CursorPage<EdgeDto>> {
		const page = await findCursorPage(this.entityManager, Edge, {
			where: {},
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
		return { ...page, items: page.items.map(toEdgeDto) };
	}

	async updateStatus(id: string, input: UpdateEdgeStatusDto): Promise<EdgeDto> {
		return this.entityManager.transactional(
			async (manager) => {
				if (input.status === EDGE_STATUS.ENROLLING) {
					throw new ConflictException(
						apiError(
							NetworkingErrorCode.EDGE_STATE_INVALID,
							'An Edge enters enrollment only when its enrollment secret is rotated. Rotate the secret instead.'
						)
					);
				}
				const [edge] = await lockEdges(manager, [id]);
				if (!edge) throw new NotFoundException(EDGE_NOT_FOUND);
				if (
					input.status !== EDGE_STATUS.DISABLED &&
					!edge.enrollmentCompletedAt
				) {
					throw new ConflictException(
						apiError(
							NetworkingErrorCode.EDGE_STATE_INVALID,
							'The Edge has not enrolled yet. Enroll it, then change its status.'
						)
					);
				}
				edge.status = input.status;
				return toEdgeDto(edge);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async reissueEnrollmentSecret(id: string): Promise<EdgeEnrollmentSecretDto> {
		return this.entityManager.transactional(
			async (manager) => {
				const [edge] = await lockEdges(manager, [id]);
				if (!edge) throw new NotFoundException(EDGE_NOT_FOUND);
				const now = await databaseNow(manager);
				const enrollment = this.createEnrollmentSecret(now);
				edge.status = EDGE_STATUS.ENROLLING;
				edge.credentialGeneration += 1;
				edge.sessionGeneration += 1;
				edge.sessionExpiresAt = null;
				edge.identityPublicKey = null;
				edge.identityKeyId = null;
				edge.identityKeyRegisteredAt = null;
				edge.enrollmentSecretHash = hashEdgeSecret(enrollment.secret);
				edge.enrollmentSecretExpiresAt = enrollment.expiresAt;
				edge.enrollmentCompletedAt = null;
				await manager.nativeUpdate(
					EdgeSession,
					{ edgeId: edge.id, revokedAt: null },
					{ revokedAt: now, updatedAt: now }
				);
				return {
					edgeId: edge.id,
					enrollmentSecret: enrollment.secret,
					enrollmentSecretExpiresAt: enrollment.expiresAt.toISOString(),
				};
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async remove(id: string): Promise<void> {
		const affected = await this.entityManager.nativeDelete(Edge, { id });
		if (affected === 0) throw new NotFoundException(EDGE_NOT_FOUND);
	}

	private createEnrollmentSecret(now: Date): {
		secret: string;
		expiresAt: Date;
	} {
		return {
			secret: randomBytes(EDGE_IDENTITY.enrollmentSecretBytes).toString(
				'base64url'
			),
			expiresAt: addMilliseconds(
				now,
				EDGE_IDENTITY.enrollmentDurationMilliseconds
			),
		};
	}

	private normalizeHostname(hostname: string): string {
		return hostname.trim().toLowerCase().replace(/\.$/, '');
	}

	private validatePortInventory(
		input: Pick<CreateEdgeDto, 'portInventory' | 'supportedProtocols'>
	): void {
		for (const ranges of [input.portInventory.tcp, input.portInventory.udp]) {
			try {
				assertDistinctPortRanges(ranges);
			} catch (error: unknown) {
				throw new BadRequestException(
					apiError(
						NetworkingErrorCode.EDGE_PORT_RANGE_INVALID,
						`${errorMessage(error)}. Make every port range start before it ends and distinct from the others.`
					),
					{ cause: error }
				);
			}
		}
		const missing = missingReservedPorts(
			input,
			this.reservations.reservedRanges
		);
		if (missing.length > 0) {
			throw new BadRequestException(edgePortInventoryIncomplete(missing));
		}
	}
}
