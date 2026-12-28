/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APIError } from 'better-auth/api';
import { SystemRole } from '../../../user/enums/system-role.enum';
import type { UserService } from '../../../user/services/user.service';
import { LAST_RESTRICTED_EVIDENCE_HOLDER } from '../../../user/utils/restricted-evidence-holder.util';

const SYSTEM_ROLE_SEPARATOR = ',';

export interface RestrictedEvidenceDependencies {
	userService: Pick<UserService, 'releaseRestrictedEvidenceAccess'>;
}

function grantsAdministrator(role: unknown): boolean {
	return [role]
		.flat()
		.flatMap((value) =>
			typeof value === 'string' ? value.split(SYSTEM_ROLE_SEPARATOR) : []
		)
		.includes(SystemRole.ADMIN);
}

export async function releaseRestrictedEvidenceOnDemotion(
	{ userService }: RestrictedEvidenceDependencies,
	role: unknown,
	targetUserId: unknown
): Promise<void> {
	if (
		role === undefined ||
		typeof targetUserId !== 'string' ||
		grantsAdministrator(role)
	)
		return;
	if (await userService.releaseRestrictedEvidenceAccess(targetUserId)) return;
	throw APIError.from('BAD_REQUEST', LAST_RESTRICTED_EVIDENCE_HOLDER);
}
