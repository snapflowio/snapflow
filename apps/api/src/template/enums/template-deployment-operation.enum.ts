/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const TEMPLATE_OPERATION_KIND = {
	RESPEC: 'respec',
	DELETE: 'delete',
} as const;

export const TEMPLATE_RESPEC_REASON = {
	UPGRADE: 'upgrade',
	RECONFIGURE: 'reconfigure',
	ROLLBACK: 'rollback',
	RETRY: 'retry',
} as const;

export type TemplateRespecReason =
	(typeof TEMPLATE_RESPEC_REASON)[keyof typeof TEMPLATE_RESPEC_REASON];
