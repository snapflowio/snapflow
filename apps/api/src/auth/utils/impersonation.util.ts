/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	grantsPermission,
	type PermissionPair,
} from '../../organization/utils/organization-permissions.util';
import { IMPERSONATION_ALLOWED_PERMISSIONS } from '../constants/auth-security.constants';

export function isImpersonationAllowed(pair: PermissionPair): boolean {
	return grantsPermission(IMPERSONATION_ALLOWED_PERMISSIONS, pair);
}
