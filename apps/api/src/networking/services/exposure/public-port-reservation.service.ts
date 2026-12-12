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
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { PUBLIC_PORT_RESERVATION_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { apiError } from '../../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION,
	PUBLIC_PORT_RESERVATION,
} from '../../constants/public-port.constants';
import { PublicPortReservation } from '../../entities/public-port-reservation.entity';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import {
	countOrganizationReservations,
	findReservedPorts,
} from '../../queries/public-port-reservation.query';
import type { PublicPortProtocol } from '../../types/networking.types';
import type { ReservedPortRanges } from '../../utils/edge/edge-port-inventory.util';
import { portInRanges } from '../../utils/port-range.util';

export type PublicPortBlockMember = Readonly<{
	exposureId: string;
	protocol: PublicPortProtocol;
	offset: number;
}>;

export type ReservePublicPortBlock = Readonly<{
	organizationId: string;
	preferredPort: number;
	exact?: boolean;
	members: readonly PublicPortBlockMember[];
}>;

export type ReservePublicPort = Readonly<{
	organizationId: string;
	exposureId: string;
	protocol: PublicPortProtocol;
	preferredPort: number;
	exact?: boolean;
}>;

export type PublicPortHolder = Readonly<{
	protocol: PublicPortProtocol;
	port: number;
	exposureId: string;
}>;

function portKey(protocol: PublicPortProtocol, port: number): string {
	return `${protocol}:${port}`;
}

function blockInvalid(message: string): BadRequestException {
	return new BadRequestException(
		apiError(NetworkingErrorCode.PUBLIC_PORT_BLOCK_INVALID, message)
	);
}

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
		const [reservation] = await this.reserveBlock(manager, {
			organizationId: input.organizationId,
			preferredPort: input.preferredPort,
			exact: input.exact,
			members: [
				{ exposureId: input.exposureId, protocol: input.protocol, offset: 0 },
			],
		});
		return reservation;
	}

	async reserveBlock(
		manager: EntityManager,
		input: ReservePublicPortBlock
	): Promise<PublicPortReservation[]> {
		this.assertBlock(input.members);
		await lockAdvisoryKey(
			manager,
			PUBLIC_PORT_RESERVATION.lockKey,
			PUBLIC_PORT_RESERVATION_LOCK_NAMESPACE
		);
		const held = await countOrganizationReservations(
			manager,
			input.organizationId
		);
		if (
			held + input.members.length >
			MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION
		) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.PUBLIC_PORT_QUOTA_EXCEEDED,
					`An organization can reserve at most ${MAXIMUM_RESERVED_PUBLIC_PORTS_PER_ORGANIZATION} public ports. Release a reserved port you no longer need, then try again.`
				)
			);
		}
		const protocols = [
			...new Set(input.members.map(({ protocol }) => protocol)),
		];
		const used = new Set(
			(await findReservedPorts(manager, protocols)).map(({ protocol, port }) =>
				portKey(protocol, port)
			)
		);
		const base = input.exact
			? this.exactBase(input, used)
			: this.findBase(input, used);
		if (base === null) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.PUBLIC_PORT_UNAVAILABLE,
					'No reserved public port is free right now. Try again later, or contact support@snapflow.io.'
				)
			);
		}
		const blockId = randomUUID();
		const createdAt = await databaseNow(manager);
		const reservations = input.members.map((member) =>
			manager.create(PublicPortReservation, {
				id: randomUUID(),
				organizationId: input.organizationId,
				exposureId: member.exposureId,
				protocol: member.protocol,
				port: base + member.offset,
				blockId,
				createdAt,
			})
		);
		manager.persist(reservations);
		await manager.flush();
		return reservations;
	}

	async release(manager: EntityManager, exposureId: string): Promise<void> {
		await manager.nativeDelete(PublicPortReservation, { exposureId });
	}

	async releaseAll(
		manager: EntityManager,
		exposureIds: readonly string[]
	): Promise<void> {
		await manager.nativeDelete(PublicPortReservation, {
			exposureId: { $in: [...exposureIds] },
		});
	}

	isReservable(protocol: PublicPortProtocol, port: number): boolean {
		return portInRanges(port, this.reservedRanges[protocol]);
	}

	async findHolders(
		manager: EntityManager,
		ports: readonly Omit<PublicPortHolder, 'exposureId'>[]
	): Promise<PublicPortHolder[]> {
		if (ports.length === 0) return [];
		return manager.find(
			PublicPortReservation,
			{ $or: ports.map(({ protocol, port }) => ({ protocol, port })) },
			{ fields: ['protocol', 'port', 'exposureId'] }
		);
	}

	findForExposure(
		manager: EntityManager,
		exposureId: string
	): Promise<PublicPortReservation | null> {
		return manager.findOne(PublicPortReservation, { exposureId });
	}

	findForExposures(
		manager: EntityManager,
		exposureIds: readonly string[]
	): Promise<PublicPortReservation[]> {
		return manager.find(PublicPortReservation, {
			exposureId: { $in: [...exposureIds] },
		});
	}

	private assertBlock(members: readonly PublicPortBlockMember[]): void {
		if (members.length === 0) {
			throw blockInvalid('A port block needs at least one exposure.');
		}
		const offsets = members.map(({ offset }) => offset);
		if (
			offsets.some((offset) => !Number.isInteger(offset) || offset < 0) ||
			Math.min(...offsets) !== 0 ||
			Math.max(...offsets) >= PUBLIC_PORT_RESERVATION.maximumBlockSpan
		) {
			throw blockInvalid(
				`Port block offsets must start at 0 and stay below ${PUBLIC_PORT_RESERVATION.maximumBlockSpan}.`
			);
		}
		const exposures = new Set(members.map(({ exposureId }) => exposureId));
		const ports = new Set(
			members.map(({ protocol, offset }) => portKey(protocol, offset))
		);
		if (exposures.size !== members.length || ports.size !== members.length) {
			throw blockInvalid(
				'Each exposure and each protocol and port offset may appear only once in a port block.'
			);
		}
	}

	private fits(
		input: ReservePublicPortBlock,
		used: ReadonlySet<string>,
		base: number
	): boolean {
		return input.members.every(({ protocol, offset }) => {
			const port = base + offset;
			return (
				this.isReservable(protocol, port) && !used.has(portKey(protocol, port))
			);
		});
	}

	private exactBase(
		input: ReservePublicPortBlock,
		used: ReadonlySet<string>
	): number {
		if (this.fits(input, used, input.preferredPort)) return input.preferredPort;
		throw new ConflictException(
			apiError(
				NetworkingErrorCode.PUBLIC_PORT_UNAVAILABLE,
				`Public port ${input.preferredPort} is taken or outside the reserved public ports. Choose another port.`
			)
		);
	}

	private findBase(
		input: ReservePublicPortBlock,
		used: ReadonlySet<string>
	): number | null {
		const fits = (base: number) => this.fits(input, used, base);
		if (fits(input.preferredPort)) return input.preferredPort;
		const anchor = input.members.find(({ offset }) => offset === 0);
		if (!anchor) return null;
		for (const range of this.reservedRanges[anchor.protocol]) {
			for (let base = range.from; base <= range.to; base += 1) {
				if (fits(base)) return base;
			}
		}
		return null;
	}
}
