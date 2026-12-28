/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const SANCTIONS_ENFORCEMENT = {
	JOB: 'enforce-sanctions-cases',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
	STOPPED_CLEANUP_GRACE_HOURS: 0,
} as const;

export const ENFORCED_STATE_SEPARATOR = ':';

export const BlockedPropertyErrorCode = {
	BATCH_NOT_FOUND: 'blocked_property_batch_not_found',
	BATCH_EXECUTED: 'blocked_property_batch_executed',
	REDUCTIONS_PENDING: 'blocked_property_reductions_pending',
	TRANSFER_PENDING: 'blocked_property_transfer_pending',
	RELEASE_PENDING: 'blocked_property_release_pending',
	CASE_UNCONFIRMED: 'blocked_property_case_unconfirmed',
	MARGIN_INSUFFICIENT: 'blocked_property_margin_insufficient',
	ALREADY_RELEASED: 'blocked_property_already_released',
	TRANSACTION_NOT_FOUND: 'blocked_property_transaction_not_found',
	TRANSACTION_MISMATCH: 'blocked_property_transaction_mismatch',
	TRANSACTION_USED: 'blocked_property_transaction_used',
} as const;

export const SANCTIONS_APPEAL_ERROR = {
	PENDING: 'sanctions_appeal_pending',
} as const;
