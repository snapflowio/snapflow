/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { CUSTOM_DOMAIN_LIMIT_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { DOMAIN_ORGANIZATION_LIMITS } from '../constants/domain.constants';
import { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';
import type { DomainHostFields } from './domain-host.service';

@Injectable()
export class DomainLimitService {
	async assertHostAllowed(
		manager: EntityManager,
		organizationId: string,
		{ certificateType, ownershipVerifiedAt }: DomainHostFields,
		replacedDomainId: string | null = null
	): Promise<void> {
		if (certificateType === DomainCertificateType.PLATFORM) return;
		await lockAdvisoryKey(
			manager,
			organizationId,
			CUSTOM_DOMAIN_LIMIT_LOCK_NAMESPACE
		);
		const custom = {
			organizationId,
			certificateType,
			...(replacedDomainId && { id: { $ne: replacedDomainId } }),
		};
		const [total, unverified] = await Promise.all([
			manager.count(Domain, custom),
			manager.count(Domain, { ...custom, ownershipVerifiedAt: null }),
		]);
		if (total >= DOMAIN_ORGANIZATION_LIMITS.customHosts) {
			throw DOMAIN_ERRORS.customHostLimit();
		}
		if (
			ownershipVerifiedAt === null &&
			unverified >= DOMAIN_ORGANIZATION_LIMITS.unverifiedCustomHosts
		) {
			throw DOMAIN_ERRORS.unverifiedCustomHostLimit();
		}
	}
}
