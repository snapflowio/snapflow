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
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { Domain } from '../entities/domain.entity';

const ROUTED_DOMAIN = {
	enabled: true,
	$or: [
		{ certificateType: DomainCertificateType.PLATFORM },
		{ ownershipVerifiedAt: { $ne: null } },
	],
};

export async function domainRouteTaken(
	manager: EntityManager,
	host: string,
	path: string
): Promise<boolean> {
	const holders = await manager.count(Domain, { host, path, ...ROUTED_DOMAIN });
	return holders > 0;
}

export function routedDomains(
	manager: EntityManager,
	owner: Partial<Pick<Domain, 'serviceId' | 'sandboxId'>>
): Promise<Domain[]> {
	return manager.find(
		Domain,
		{ ...owner, ...ROUTED_DOMAIN },
		{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
	);
}
