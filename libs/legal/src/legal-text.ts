/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { createHash } from 'node:crypto';
import { WITHDRAWAL_PERIOD_DAYS } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { formatPublicUsd } from '@snapflow/schemas/billing/utils/format-public-usd.util';
import { HOURS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { SUPPORT_ACCESS_GRANT_HOURS } from '@snapflow/schemas/support-access/constants/support-access.constants';
import type { LegalEntity } from './legal-document.schema';
import { LEGAL_POLICY } from './legal-policy.constants';

const HASH_ALGORITHM = 'sha256';
const HASH_ENCODING = 'hex';
const LINE_BREAK_PATTERN = /\r\n?/g;
const LINE_FEED = '\n';
const TOKEN_PATTERN = /\{\{\s*([A-Za-z]+(?:\.[A-Za-z]+)*)\s*\}\}/g;
const TOKEN_PATH_SEPARATOR = '.';
const UNSET_TOKEN_VALUE = '';
const AMOUNT_FORMAT = new Intl.NumberFormat('en-US');

export interface LegalDocumentValues {
	readonly entity: LegalEntity;
}

type TokenTree = {
	readonly [key: string]: string | number | null | TokenTree;
};

function pricingTokens(): TokenTree {
	return {
		minimumDepositUsd: PUBLIC_PRICING.MINIMUM_DEPOSIT_USD,
		hostTaxFormRequestUsd: AMOUNT_FORMAT.format(
			PUBLIC_PRICING.HOST_TAX_FORM_REQUEST_USD
		),
		storageFreeGib: PUBLIC_PRICING.STORAGE_FREE_GIB,
		storagePricePerGibMonth: formatPublicUsd(
			PUBLIC_PRICING.STORAGE_USD_PER_GIB_MONTH
		),
	};
}

function escrowTokens(): TokenTree {
	return {
		minWithdrawalDelayHours:
			PUBLIC_PRICING.ESCROW_MIN_WITHDRAWAL_DELAY_DAYS * HOURS_PER_DAY,
		maxWithdrawalDelayDays: PUBLIC_PRICING.ESCROW_MAX_WITHDRAWAL_DELAY_DAYS,
		maxClaimsFreezeDays: PUBLIC_PRICING.ESCROW_MAX_CLAIMS_FREEZE_DAYS,
		claimsFreezeCooldownDays: PUBLIC_PRICING.ESCROW_CLAIMS_FREEZE_COOLDOWN_DAYS,
		fraudSuspensionDays: PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS,
	};
}

function billingTokens(): TokenTree {
	return { earlyFailureMinutes: PUBLIC_PRICING.EARLY_FAILURE_WINDOW_MINUTES };
}

function payoutTokens(): TokenTree {
	return {
		earningsLockHours: PUBLIC_PRICING.SUPPLIER_EARNINGS_LOCK_HOURS,
		payoutChangeDelayHours: PUBLIC_PRICING.MAX_PAYOUT_CHANGE_DELAY_HOURS,
	};
}

function consumerTokens(): TokenTree {
	return { withdrawalPeriodDays: WITHDRAWAL_PERIOD_DAYS };
}

function supportAccessTokens(): TokenTree {
	return { maxGrantHours: SUPPORT_ACCESS_GRANT_HOURS.maximum };
}

function policyTokens(): TokenTree {
	return {
		liabilityCapUsd: LEGAL_POLICY.LIABILITY_CAP_USD,
		liabilityFeeMonths: LEGAL_POLICY.LIABILITY_FEE_MONTHS,
		changeNoticeDays: LEGAL_POLICY.CHANGE_NOTICE_DAYS,
		hostChangeNoticeDays: LEGAL_POLICY.HOST_CHANGE_NOTICE_DAYS,
		disputeNoticeDays: LEGAL_POLICY.DISPUTE_NOTICE_DAYS,
		arbitrationOptOutDays: LEGAL_POLICY.ARBITRATION_OPT_OUT_DAYS,
		claimLimitationYears: LEGAL_POLICY.CLAIM_LIMITATION_YEARS,
		massClaimThreshold: LEGAL_POLICY.MASS_CLAIM_THRESHOLD,
		massClaimBatchSize: LEGAL_POLICY.MASS_CLAIM_BATCH_SIZE,
		exportWindowDays: LEGAL_POLICY.EXPORT_WINDOW_DAYS,
		convenienceTerminationNoticeDays:
			LEGAL_POLICY.CONVENIENCE_TERMINATION_NOTICE_DAYS,
		breachCureDays: LEGAL_POLICY.BREACH_CURE_DAYS,
		meteringDisputeDays: LEGAL_POLICY.METERING_DISPUTE_DAYS,
		hostPayoutDisputeDays: LEGAL_POLICY.HOST_PAYOUT_DISPUTE_DAYS,
		subprocessorNoticeDays: LEGAL_POLICY.SUBPROCESSOR_NOTICE_DAYS,
		subprocessorObjectionDays: LEGAL_POLICY.SUBPROCESSOR_OBJECTION_DAYS,
	};
}

function flattenTokens(
	tree: TokenTree,
	prefix: string
): [name: string, value: string][] {
	return Object.entries(tree).flatMap(([key, value]) => {
		const name = prefix ? `${prefix}${TOKEN_PATH_SEPARATOR}${key}` : key;
		if (value !== null && typeof value === 'object') {
			return flattenTokens(value, name);
		}
		return [[name, value === null ? UNSET_TOKEN_VALUE : String(value)]];
	});
}

export function normalizeLegalText(text: string): string {
	return text.replace(LINE_BREAK_PATTERN, LINE_FEED);
}

export function legalDocumentHash(text: string): string {
	return createHash(HASH_ALGORITHM)
		.update(normalizeLegalText(text), 'utf8')
		.digest(HASH_ENCODING);
}

export function legalDocumentTokens(
	values: LegalDocumentValues
): ReadonlyMap<string, string> {
	return new Map(
		flattenTokens(
			{
				entity: values.entity,
				pricing: pricingTokens(),
				billing: billingTokens(),
				escrow: escrowTokens(),
				payouts: payoutTokens(),
				consumer: consumerTokens(),
				supportAccess: supportAccessTokens(),
				policy: policyTokens(),
			},
			''
		)
	);
}

export function legalDocumentTokenNames(template: string): string[] {
	return [...template.matchAll(TOKEN_PATTERN)].flatMap(([, name]) =>
		name === undefined ? [] : [name]
	);
}

export function resolveLegalTemplate(
	template: string,
	tokens: ReadonlyMap<string, string>
): string {
	return normalizeLegalText(
		template.replace(TOKEN_PATTERN, (_token, name: string) => {
			const value = tokens.get(name);
			if (value === undefined) {
				throw new Error(`Unknown legal document token {{${name}}}`);
			}
			return value;
		})
	);
}
