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
import type { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';

export interface SanctionedAddressMatch {
	source: SanctionsListSource;
	entryId: string;
	contentHash: string | null;
}

export function sanctionedAddressMatches(
	manager: EntityManager,
	address: Address
): Promise<SanctionedAddressMatch[]> {
	return manager.execute<SanctionedAddressMatch[]>(
		`SELECT listed.source, listed."entryId", party."contentHash"
		 FROM "sanctioned_address" listed
		 LEFT JOIN "sanctioned_party" party ON party.id = listed."partyId"
		 WHERE listed.address = lower(?)`,
		[address]
	);
}
