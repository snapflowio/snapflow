/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import type { Hash } from 'viem';
import { AUTO_TOP_UP_TIMES_PER_DAY } from '../constants/auto-top-up.constants';
import { UINT_STRING_API_PROPERTY } from '../constants/settlement.constants';
import type { EscrowAutoTopUp } from '../entities/escrow-auto-top-up.entity';
import { AutoTopUpFailure } from '../enums/auto-top-up-failure.enum';
import { AutoTopUpStatus } from '../enums/auto-top-up-status.enum';
import type { AutoTopUpState } from '../queries/auto-top-up-state.query';
import {
	autoTopUpTimesPerDay,
	nextTopUpAt,
} from '../utils/auto-top-up/auto-top-up.util';

const DATE_PROPERTY = {
	type: String,
	format: 'date-time',
	nullable: true,
} as const;

@ApiSchema({ name: 'AutoTopUpTerms' })
export class AutoTopUpTermsDto {
	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"setAutoTopUp's amount: what each top-up pulls from the allowance, micro-USD; the relay fee comes out of it",
	})
	amount: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"setAutoTopUp's threshold: the escrow balance (free plus pending) below which a top-up may run, micro-USD",
	})
	threshold: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"setAutoTopUp's maxRelayFee: the most one top-up may pay the relayer for its gas, micro-USD; below amount and at most the router's MAX_RELAY_FEE",
	})
	maxRelayFee: string;

	@ApiProperty({
		type: 'integer',
		description:
			"setAutoTopUp's minInterval: shortest gap between two top-ups, seconds",
	})
	minInterval: number;

	@ApiProperty({
		type: 'integer',
		minimum: AUTO_TOP_UP_TIMES_PER_DAY.minimum,
		maximum: AUTO_TOP_UP_TIMES_PER_DAY.maximum,
		description:
			'Most top-ups a day the gap allows: floor(86400 / minInterval), at least one',
	})
	timesPerDay: number;

	static fromLimits(limits: EscrowAutoTopUp): AutoTopUpTermsDto {
		return {
			amount: limits.amountMicroUsd,
			threshold: limits.thresholdMicroUsd,
			maxRelayFee: limits.maxRelayFeeMicroUsd,
			minInterval: limits.minIntervalSeconds,
			timesPerDay: autoTopUpTimesPerDay(limits.minIntervalSeconds),
		};
	}
}

@ApiSchema({ name: 'AutoTopUp' })
export class AutoTopUpDto {
	@ApiProperty({
		enum: AutoTopUpStatus,
		enumName: 'AutoTopUpStatus',
		description:
			'off: the funding wallet has no limits on the active deposit router; on: Snapflow tops up within them; paused: the organization paused it after setting them; failing: the last attempt failed for the reason in failure',
	})
	status: AutoTopUpStatus;

	@ApiProperty({
		type: AutoTopUpTermsDto,
		nullable: true,
		description:
			'The limits the funding wallet set on the active deposit router, as indexed from AutoTopUpSet; the only copy of the terms',
	})
	terms: AutoTopUpTermsDto | null;

	@ApiProperty({
		type: AutoTopUpTermsDto,
		nullable: true,
		description:
			'When terms is null: the newest limits the funding wallet set on an earlier deposit router, to set up again on the active one',
	})
	previousTerms: AutoTopUpTermsDto | null;

	@ApiProperty({
		type: AutoTopUpTermsDto,
		description: 'Suggested limits for a first setup',
	})
	defaultTerms: AutoTopUpTermsDto;

	@ApiProperty(DATE_PROPERTY)
	lastTopUpAt: Date | null;

	@ApiProperty({
		...DATE_PROPERTY,
		description: 'Earliest the next top-up may run',
	})
	nextTopUpAt: Date | null;

	@ApiProperty({
		...DATE_PROPERTY,
		description: 'When the organization paused auto top-up',
	})
	pausedAt: Date | null;

	@ApiProperty(DATE_PROPERTY)
	lastAttemptAt: Date | null;

	@ApiProperty({ type: String, nullable: true })
	lastTransactionHash: Hash | null;

	@ApiProperty(DATE_PROPERTY)
	lastFailedAt: Date | null;

	@ApiProperty({
		enum: AutoTopUpFailure,
		enumName: 'AutoTopUpFailure',
		nullable: true,
		description: 'Why the last attempt failed while status is failing',
	})
	failure: AutoTopUpFailure | null;

	static from(
		state: AutoTopUpState,
		defaultTerms: AutoTopUpTermsDto
	): AutoTopUpDto {
		const { operation, limits, previousLimits, status } = state;
		const failing = status === AutoTopUpStatus.FAILING;
		return {
			status,
			terms: limits && AutoTopUpTermsDto.fromLimits(limits),
			previousTerms:
				previousLimits && AutoTopUpTermsDto.fromLimits(previousLimits),
			defaultTerms,
			lastTopUpAt: limits?.lastTopUpAt ?? null,
			nextTopUpAt: limits && nextTopUpAt(limits),
			pausedAt:
				status === AutoTopUpStatus.PAUSED
					? (operation?.pausedAt ?? null)
					: null,
			lastAttemptAt: operation?.lastAttemptAt ?? null,
			lastTransactionHash: operation?.lastTransactionHash ?? null,
			lastFailedAt: failing ? (operation?.lastFailedAt ?? null) : null,
			failure: failing ? (operation?.failure ?? null) : null,
		};
	}
}

@ApiSchema({ name: 'UpdateAutoTopUp' })
export class UpdateAutoTopUpDto {
	@ApiProperty({
		description:
			'true pauses top-ups without a wallet transaction; false resumes them. Setting new limits on chain also resumes',
	})
	@IsBoolean()
	paused: boolean;
}
