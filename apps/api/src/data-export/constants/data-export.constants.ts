/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DATA_EXPORT = {
	CONTENT_TYPE: 'application/json',
	INDENTATION: 2,
	ACCOUNT_FILENAME: 'snapflow-account.json',
	ORGANIZATION_FILENAME: 'snapflow-organization.json',
	PAGE_SIZE: 1_000,
} as const;

export const CREATED_ORDER = { createdAt: 'asc', id: 'asc' } as const;
