/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { LegalAcceptance } from '../entities/legal-acceptance.entity';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';

export async function firstTermsAcceptedAt(
	manager: EntityManager,
	userId: string
): Promise<Date | null> {
	const first = await manager.findOne(
		LegalAcceptance,
		{ userId, kind: LegalAcceptanceKind.TERMS },
		{ orderBy: { acceptedAt: 'asc' }, fields: ['acceptedAt'] }
	);
	return first?.acceptedAt ?? null;
}
