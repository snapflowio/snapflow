/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SCHEDULED_ACCOUNT_DELETION = {
	JOB: 'scheduled-account-deletion',
	LOCK_TTL_SECONDS: 300,
	SETTINGS_PATH: '/account',
	SCHEDULED_NOTICE_KEY: 'account-deletion-scheduled',
	DELETED_NOTICE_KEY: 'account-deleted',
} as const;

export const AccountDeletionErrorCode = {
	NOT_WITHDRAWABLE: 'ACCOUNT_DELETION_NOT_WITHDRAWABLE',
	NOT_FORFEITABLE: 'ACCOUNT_DELETION_NOT_FORFEITABLE',
	FUNDS_CHANGED: 'ACCOUNT_DELETION_FUNDS_CHANGED',
	NOT_DELETED: 'ACCOUNT_DELETION_NOT_DELETED',
} as const;

export const ACCOUNT_DELETION_EMAIL = {
	SCHEDULED_SUBJECT: 'Your Snapflow account deletion is scheduled',
	SCHEDULED_NOTE:
		'If you did not ask for this, sign in, cancel the deletion in Settings and change your passkeys or password.',
	SCHEDULED_ACTION: 'Open settings',
	DELETED_SUBJECT: 'Your Snapflow account was deleted',
	DELETED_NOTE: 'This is the last email Snapflow sends to this account.',
} as const;
