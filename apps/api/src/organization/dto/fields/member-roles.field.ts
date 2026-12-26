/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_ROLE_NAME_MAX_LENGTH } from '@snapflow/organization-access';
import * as z from 'zod';
import { MEMBER_ROLE_LIMIT } from '../../constants/organization.constants';

export const memberRoles = z
	.array(z.string().trim().min(1).max(ORGANIZATION_ROLE_NAME_MAX_LENGTH))
	.min(1)
	.max(MEMBER_ROLE_LIMIT)
	.meta({
		description:
			'Exactly one of admin or member, plus any preset or custom roles. The owner role is given and taken only in the dashboard.',
		example: ['member', 'developer'],
	});
