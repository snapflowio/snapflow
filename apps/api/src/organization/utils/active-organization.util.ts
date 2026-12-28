/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Request } from 'express';
import { isOrganizationAuthContext } from '../../common/types/organization-auth-context.types';

export function activeOrganizationId(request: Request): string | null {
	return isOrganizationAuthContext(request.user)
		? request.user.organizationId
		: null;
}
