/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PublicPortProtocol } from '../types/networking.types';

const RESERVED_PORTS_SQL = `SELECT reservation.protocol, reservation.port
	FROM "public_port_reservation" reservation
	WHERE reservation.protocol = ANY(ARRAY[?]::varchar[])`;

const ORGANIZATION_RESERVATION_COUNT_SQL = `SELECT COUNT(*)::integer AS total
	FROM "public_port_reservation" reservation
	WHERE reservation."organizationId" = ?`;

export type ReservedPort = Readonly<{
	protocol: PublicPortProtocol;
	port: number;
}>;

export function findReservedPorts(
	manager: EntityManager,
	protocols: readonly PublicPortProtocol[]
): Promise<ReservedPort[]> {
	return manager.execute<ReservedPort[]>(RESERVED_PORTS_SQL, [[...protocols]]);
}

export async function countOrganizationReservations(
	manager: EntityManager,
	organizationId: string
): Promise<number> {
	const [row] = await manager.execute<{ total: number }[]>(
		ORGANIZATION_RESERVATION_COUNT_SQL,
		[organizationId]
	);
	return row?.total ?? 0;
}
