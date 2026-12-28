/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ORGANIZATION_QUOTA_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import type { OrganizationService } from '../../organization/services/organization.service';

export async function lockOrganizationAdmission(
	manager: EntityManager,
	organizations: Pick<OrganizationService, 'findOneOrFail'>,
	organizationId: string
): Promise<void> {
	await lockAdvisoryKey(
		manager,
		organizationId,
		ORGANIZATION_QUOTA_LOCK_NAMESPACE
	);
	await organizations.findOneOrFail(organizationId);
}
