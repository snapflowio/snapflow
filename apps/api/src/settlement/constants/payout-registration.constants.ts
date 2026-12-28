/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { SettlementErrorCode } from './payment-channel.constants';

export const PAYOUT_REGISTRATION_SIGNATURE_SECONDS = {
	MINIMUM_REMAINING: 2 * SECONDS_PER_MINUTE,
	MAXIMUM_LIFETIME: SECONDS_PER_DAY,
} as const;

export const PAYOUT_REGISTRATION_FAILURE = {
	EXPIRED: 'its deadline came before it could be sent',
	DROPPED: 'dropped; relaying again',
	SANCTIONED: 'the payout address failed sanctions screening',
} as const;

export const PayoutRegistrationErrorCode = {
	HOST_KEY_REQUIRED: SettlementErrorCode.HOST_KEY_REQUIRED,
	PAYOUT_WALLET_REQUIRED: 'payout_wallet_required',
	PAYOUT_NOT_WALLET: 'payout_not_payout_wallet',
	PAYOUT_ALREADY_PINNED: 'payout_already_pinned',
	NONCE_STALE: 'payout_nonce_stale',
	DEADLINE_INVALID: 'payout_deadline_invalid',
	SIGNATURE_INVALID: 'payout_signature_invalid',
	SIMULATION_FAILED: 'payout_registration_simulation_failed',
	REGISTRATION_IN_FLIGHT: 'payout_registration_in_flight',
	PAYOUT_SANCTIONED: 'payout_address_sanctioned',
} as const;
