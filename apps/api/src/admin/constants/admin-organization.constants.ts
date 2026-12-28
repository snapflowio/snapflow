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

export const ORGANIZATION_ID_PARAM = {
	name: 'organizationId',
	description: 'Organization ID',
} as const;

export const ORGANIZATION_TARGET = {
	targetType: AuditTarget.ORGANIZATION,
	targetIdFromRequest: (request: Request) => request.params.organizationId,
	organizationIdFromRequest: (request: Request) =>
		request.params.organizationId,
} as const;
