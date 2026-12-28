/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { USDC_UNIT } from '@snapflow/contracts/escrow';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';

const WRITE_OFF_ALERT_USDC = 100n;

export const COLLECTION = {
	CLAIM_KEY: 'collect-payment-channels',
	UNSIGNED_WRITE_OFF_KEY: 'write-off-unsigned-usage',
	INTERVAL_SECONDS: SECONDS_PER_HOUR,
	DEADLINE_SECONDS: SECONDS_PER_DAY,
	MINIMUM_MICRO_USD: USDC_UNIT,
	WRITE_OFF_ALERT_MICRO_USD: WRITE_OFF_ALERT_USDC * USDC_UNIT,
} as const;

export const CHARGE_COVERAGE_PAGE_SIZE = 500;

export const CLAIM_READS_PER_MULTICALL = 100;

export const CLAIM_BATCH_OVERHEAD_GAS = 50_000n;

export const LEDGER_REFERENCE_SEPARATOR = ':';

export const UNSIGNED_WRITE_OFF_REFERENCE = 'unsigned';
