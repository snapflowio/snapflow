/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { STAFF_AUDIT_ACTOR } from '@snapflow/schemas/audit/constants/staff-audit-actor.constants';
import type { AuditLog } from '../entities/audit-log.entity';

type StaffTrace = Pick<AuditLog, 'staffAction' | 'impersonatedBy'>;

export function withoutStaffIdentity<Row extends StaffTrace>(row: Row): Row {
	if (row.staffAction) {
		return {
			...row,
			actorId: STAFF_AUDIT_ACTOR.ID,
			actorDisplayName: STAFF_AUDIT_ACTOR.DISPLAY_NAME,
			actorEmail: null,
			credentialId: null,
			userId: null,
			errorMessage: null,
			ipAddress: null,
			userAgent: null,
			metadata: null,
		};
	}
	return row.impersonatedBy === null
		? row
		: { ...row, ipAddress: null, userAgent: null };
}
