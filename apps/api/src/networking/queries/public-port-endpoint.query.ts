/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Exposure } from '../entities/exposure.entity';
import { ExposureBackend } from '../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';

export interface PublicPortEndpoint {
	host: string;
	port: number;
}

export async function publicPortEndpoint(
	manager: EntityManager,
	reservationId: string
): Promise<PublicPortEndpoint | null> {
	const exposures = await manager.find(
		Exposure,
		{
			publicPortReservationId: reservationId,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
		},
		{ fields: ['id'], disableIdentityMap: true }
	);
	if (exposures.length === 0) return null;
	const backend = await manager.findOne(
		ExposureBackend,
		{
			exposureId: { $in: exposures.map(({ id }) => id) },
			state: EXPOSURE_BACKEND_STATE.ACTIVE,
			publicPort: { $ne: null },
		},
		{
			fields: ['publicHost', 'publicPort'],
			orderBy: { activatedAt: QueryOrder.DESC },
			disableIdentityMap: true,
		}
	);
	return backend?.publicPort
		? { host: backend.publicHost, port: backend.publicPort }
		: null;
}
