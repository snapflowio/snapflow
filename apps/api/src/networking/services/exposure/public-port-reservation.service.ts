/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import { portInRanges } from '@snapflow/schemas/networking/utils/port-range.util';
import { PUBLIC_PORT_RESERVATION_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ACTIVE_BACKEND_STATES } from '../../constants/exposure.constants';
import {
	MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION,
	PUBLIC_PORT_RESERVATION_LOCK_KEY,
} from '../../constants/public-port.constants';
import type { Exposure } from '../../entities/exposure.entity';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { PublicPortReservation } from '../../entities/public-port-reservation.entity';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import {
	countOrganizationReservations,
	reservedPorts,
} from '../../queries/public-port-reservation.query';
import type { PublicPortProtocol } from '../../types/networking.types';
import type { ReservedPortRanges } from '../../utils/edge/edge-port-inventory.util';

export type ReservePublicPort = Readonly<{
	organizationId: string;
	exposureId: string | null;
	protocol: PublicPortProtocol;
	preferredPort: number;
	replacedReservationIds?: readonly string[];
}>;

export type PublicPortHolder = Pick<ExposureBackend, 'id' | 'edgeId'>;

@Injectable()
export class PublicPortReservationService {
	readonly reservedRanges: ReservedPortRanges;

	constructor(config: TypedConfigService) {
		this.reservedRanges = config.get('networking.reservedPublicPorts');
	}

	async reserve(
		manager: EntityManager,
		input: ReservePublicPort
	): Promise<PublicPortReservation> {
		await lockAdvisoryKey(
			manager,
			PUBLIC_PORT_RESERVATION_LOCK_KEY,
			PUBLIC_PORT_RESERVATION_LOCK_NAMESPACE
		);
		const held = await countOrganizationReservations(
			manager,
			input.organizationId,
			input.replacedReservationIds ?? []
		);
		if (held >= MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.PUBLIC_PORT_QUOTA_EXCEEDED,
					`An organization can reserve at most ${MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION} public ports. Release a reserved port you no longer need, then try again.`
				)
			);
		}
		const port = this.findFreePort(
			input,
			new Set(await reservedPorts(manager, input.protocol))
		);
		if (port === null) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.PUBLIC_PORT_UNAVAILABLE,
					`No reserved public port is free right now. Try again later, or contact ${SUPPORT_EMAIL}.`
				)
			);
		}
		const reservation = manager.create(PublicPortReservation, {
			id: randomUUID(),
			organizationId: input.organizationId,
			exposureId: input.exposureId,
			protocol: input.protocol,
			port,
			createdAt: await databaseNow(manager),
		});
		await manager.persist(reservation).flush();
		return reservation;
	}

	async release(manager: EntityManager, exposureId: string): Promise<void> {
		await manager.nativeDelete(PublicPortReservation, { exposureId });
	}

	async releaseById(
		manager: EntityManager,
		reservationId: string
	): Promise<void> {
		await manager.nativeDelete(PublicPortReservation, { id: reservationId });
	}

	isReservable(protocol: PublicPortProtocol, port: number): boolean {
		return portInRanges(port, this.reservedRanges[protocol]);
	}

	findForExposure(
		manager: EntityManager,
		exposure: Pick<Exposure, 'id' | 'publicPortReservationId'>
	): Promise<PublicPortReservation | null> {
		return manager.findOne(
			PublicPortReservation,
			exposure.publicPortReservationId
				? { id: exposure.publicPortReservationId }
				: { exposureId: exposure.id }
		);
	}

	async otherHolders(
		manager: EntityManager,
		exposure: Pick<Exposure, 'id' | 'publicPortReservationId'>
	): Promise<PublicPortHolder[]> {
		if (!exposure.publicPortReservationId) return [];
		const reservation = await this.findForExposure(manager, exposure);
		if (!reservation) return [];
		return manager.find(
			ExposureBackend,
			{
				exposureId: { $ne: exposure.id },
				protocol: reservation.protocol,
				publicPort: reservation.port,
				state: { $in: [...ACTIVE_BACKEND_STATES] },
			},
			{ fields: ['edgeId'], disableIdentityMap: true }
		);
	}

	private findFreePort(
		{ protocol, preferredPort }: ReservePublicPort,
		used: ReadonlySet<number>
	): number | null {
		if (
			this.isReservable(protocol, preferredPort) &&
			!used.has(preferredPort)
		) {
			return preferredPort;
		}
		for (const { from, to } of this.reservedRanges[protocol]) {
			for (let port = from; port <= to; port += 1) {
				if (!used.has(port)) return port;
			}
		}
		return null;
	}
}
