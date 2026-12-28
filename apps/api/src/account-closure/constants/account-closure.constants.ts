/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceDeletionOptions } from '../../service/services/actions/service-deletion.service';

export const ORGANIZATION_TEARDOWN = {
	BATCH_SIZE: 100,
} as const;

export const TEARDOWN_SERVICE_DELETION: ServiceDeletionOptions = {
	deleteVolumes: true,
	deleteBackupFiles: false,
};

export const ABANDON_DESTINATION_FILE_DELETION = true;

export const ACCOUNT_CLOSURE = {
	BATCH_SIZE: 100,
	LEASE_SECONDS: 60,
	REQUEST_WAIT_MILLISECONDS: 10_000,
	LOCK_KEY_PREFIX: 'account-closure',
	EXPIRED_NOTICE_KEY: 'account-deletion-expired',
} as const;

export const AccountClosureErrorCode = {
	BUSY: 'ACCOUNT_CLOSURE_BUSY',
	CONTRACT_NOT_ENDED: 'ACCOUNT_CONTRACT_NOT_ENDED',
} as const;

export const ACCOUNT_CLOSURE_ROUTE = {
	ADMIN: 'admin/users',
} as const;

export function accountClosureLockKey(userId: string): string {
	return `${ACCOUNT_CLOSURE.LOCK_KEY_PREFIX}:${userId}`;
}

export const AccountClosureEvents = {
	DELETED_NOTICE: 'account-closure.deleted-notice',
	SCHEDULED_NOTICE: 'account-closure.scheduled-notice',
} as const;

export function accountDeletedNoticeKey(userId: string): string {
	return `${AccountClosureEvents.DELETED_NOTICE}:${userId}`;
}

export const ACCOUNT_CLOSURE_FACET = {
	CONTRACT_ENDED: 'contractEnded',
	SCHEDULED: 'scheduled',
	DELETING: 'deleting',
} as const;

export type AccountClosureFacet =
	(typeof ACCOUNT_CLOSURE_FACET)[keyof typeof ACCOUNT_CLOSURE_FACET];

export const ACCOUNT_DELETION_EXPIRED_EMAIL = {
	SUBJECT: 'Your Snapflow account deletion request expired',
	NOTE: 'Nothing was deleted and nothing was given up. Schedule the deletion again in Settings when you are ready.',
	ACTION: 'Open settings',
} as const;
