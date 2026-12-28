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

type HostHolder = Pick<Domain, 'organizationId' | 'host'>;

export function findHostClaim(
	manager: EntityManager,
	{ organizationId, host }: HostHolder
): Promise<Domain | null> {
	return manager.findOne(
		Domain,
		{
			organizationId,
			host,
			certificateType: DomainCertificateType.CUSTOM_HOSTNAME,
		},
		{ orderBy: { ownershipVerifiedAt: QueryOrder.ASC_NULLS_LAST } }
	);
}

export function findCompetingClaims(
	manager: EntityManager,
	{ organizationId, host }: HostHolder
): Promise<Domain[]> {
	return manager.find(Domain, {
		organizationId: { $ne: organizationId },
		host,
		ownershipVerifiedAt: { $ne: null },
	});
}
