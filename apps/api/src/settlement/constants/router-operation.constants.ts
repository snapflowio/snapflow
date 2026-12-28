/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { SettlementTransactionStatus } from '../enums/settlement-transaction-status.enum';

export const ROUTER_OPERATOR_REVERTS: ReadonlySet<string> = new Set([
	'NotAuthorized',
]);

export const ROUTER_OPERATION_RETRY_SECONDS = 10 * SECONDS_PER_MINUTE;

export const FAILED_TRANSACTION_STATUSES: ReadonlySet<SettlementTransactionStatus> =
	new Set([
		SettlementTransactionStatus.REVERTED,
		SettlementTransactionStatus.DROPPED,
	]);
