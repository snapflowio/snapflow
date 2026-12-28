/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';

export const ABUSE_CASE_ID_PARAM = {
	name: 'caseId',
	description: 'Abuse case ID',
	type: String,
} as const;

export const ABUSE_APPEAL_ID_PARAM = {
	name: 'appealId',
	description: 'Abuse appeal ID',
	type: String,
} as const;

export const ABUSE_CASE_TARGET = {
	targetType: AuditTarget.ABUSE_CASE,
	targetIdFromRequest: (request: Request) => request.params.caseId,
} as const;
