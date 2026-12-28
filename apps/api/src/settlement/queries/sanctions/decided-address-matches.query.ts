/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import type { SanctionsClearedMatch } from '../../types/sanctions.types';

export async function decidedAddressMatches(
	manager: EntityManager,
	organizationId: string,
	address: Address
): Promise<SanctionsClearedMatch[]> {
	const subjects = await manager.find(
		SanctionsSubject,
		{ organizationId, address: address.toLowerCase() as Address },
		{ fields: ['clearedMatches'], disableIdentityMap: true }
	);
	return subjects.flatMap(({ clearedMatches }) => clearedMatches);
}
