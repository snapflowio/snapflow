/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import { SupportAccessErrorCode } from '../enums/support-access-error-code.enum';

export const SupportAccessEvents = {
	SESSION_STARTED: 'support-access.session-started',
} as const;

export const SUPPORT_ACCESS_NOTICE_KEY_PREFIX = 'support-access.notice';

export const SUPPORT_ACCESS_TRACE_MARGIN_SECONDS = 60;

export const SUPPORT_ACCESS_ACTIVITY_PATH = '/audit';

export const SUPPORT_ACCESS_GRANTS_ROUTE = 'support-access-grants';

export const SUPPORT_ACCESS_GRANT_ID_PARAM = {
	name: 'grantId',
	description: 'Support access grant ID',
} as const;

export const SUPPORT_ACCESS_GRANT_REQUIRED_ERROR = {
	code: SupportAccessErrorCode.GRANT_REQUIRED,
	message:
		'Every organization of this user must grant support access first. Ask an owner to open a support grant in organization settings, or request emergency access with a second admin.',
} as const;

export const SUPPORT_ACCESS_NOTICE_ROLES = [ORGANIZATION_ROLE.OWNER] as const;

export const SUPPORT_ACCESS_UNKNOWN_MEMBER_NAME = 'a member';
