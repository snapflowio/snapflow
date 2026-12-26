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

import {
	ApiErrorCode,
	type Location,
	MachineUnavailableReason,
	type PlacementAlternative,
	PlacementKind,
	type PriceAboveMaximumError,
	type Quote,
} from '@snapflow/api-client';
import { isRecord, optionalString } from '../utils/record';
import {
	SnapflowConflictError,
	type SnapflowErrorOptions,
} from './snapflow-error';

export class SnapflowMachineUnavailableError extends SnapflowConflictError {
	public readonly machineId?: string;
	public readonly reason?: MachineUnavailableReason;
	public readonly alternatives: PlacementAlternative[];

	constructor(
		message: string,
		details: Pick<
			SnapflowMachineUnavailableError,
			'machineId' | 'reason' | 'alternatives'
		>,
		options: Omit<SnapflowErrorOptions, 'code'> = {}
	) {
		super(message, { ...options, code: ApiErrorCode.MachineUnavailable });
		this.machineId = details.machineId;
		this.reason = details.reason;
		this.alternatives = details.alternatives;
	}
}

export class SnapflowPriceChangedError extends SnapflowConflictError {
	public readonly quote?: Quote;

	constructor(
		message: string,
		details: Pick<SnapflowPriceChangedError, 'quote'>,
		options: Omit<SnapflowErrorOptions, 'code'> = {}
	) {
		super(message, { ...options, code: ApiErrorCode.PriceChanged });
		this.quote = details.quote;
	}
}

export class SnapflowPriceAboveMaximumError extends SnapflowConflictError {
	public readonly hourlyPriceMicroUsd?: PriceAboveMaximumError['hourlyPriceMicroUsd'];
	public readonly maxHourlyPriceMicroUsd?: PriceAboveMaximumError['maxHourlyPriceMicroUsd'];

	constructor(
		message: string,
		details: Pick<
			SnapflowPriceAboveMaximumError,
			'hourlyPriceMicroUsd' | 'maxHourlyPriceMicroUsd'
		>,
		options: Omit<SnapflowErrorOptions, 'code'> = {}
	) {
		super(message, { ...options, code: ApiErrorCode.PriceAboveMaximum });
		this.hourlyPriceMicroUsd = details.hourlyPriceMicroUsd;
		this.maxHourlyPriceMicroUsd = details.maxHourlyPriceMicroUsd;
	}
}

const MACHINE_UNAVAILABLE_REASONS: readonly unknown[] = Object.values(
	MachineUnavailableReason
);
const PLACEMENT_KINDS: readonly unknown[] = Object.values(PlacementKind);

function isMachineUnavailableReason(
	value: unknown
): value is MachineUnavailableReason {
	return MACHINE_UNAVAILABLE_REASONS.includes(value);
}

function isLocation(value: unknown): value is Location | null {
	if (value === null) return true;
	if (!isRecord(value)) return false;
	const { country, continent } = value;
	return typeof country === 'string' && typeof continent === 'string';
}

function isPlacementAlternative(value: unknown): value is PlacementAlternative {
	if (!isRecord(value)) return false;
	const { machineId, location, hourlyPriceMicroUsd, reliabilityBasisPoints } =
		value;
	return (
		typeof machineId === 'string' &&
		isLocation(location) &&
		typeof hourlyPriceMicroUsd === 'string' &&
		typeof reliabilityBasisPoints === 'number'
	);
}

function isSandboxQuote(value: unknown): value is Quote {
	if (!isRecord(value)) return false;
	const { placementKind, available, hourlyPriceMicroUsd, priceLockDays } =
		value;
	return (
		PLACEMENT_KINDS.includes(placementKind) &&
		typeof available === 'boolean' &&
		typeof hourlyPriceMicroUsd === 'string' &&
		typeof priceLockDays === 'number'
	);
}

export function createSandboxPlacementError(
	body: Record<string, unknown>,
	errorCode: string | undefined,
	message: string,
	response: Response
): SnapflowConflictError | undefined {
	const {
		machineId,
		reason,
		alternatives,
		quote,
		hourlyPriceMicroUsd,
		maxHourlyPriceMicroUsd,
	} = body;
	const responseOptions = {
		status: response.status,
		headers: response.headers,
		cause: body,
	};
	switch (errorCode) {
		case ApiErrorCode.MachineUnavailable:
			return new SnapflowMachineUnavailableError(
				message,
				{
					machineId: optionalString(machineId),
					reason: isMachineUnavailableReason(reason) ? reason : undefined,
					alternatives: Array.isArray(alternatives)
						? alternatives.filter(isPlacementAlternative)
						: [],
				},
				responseOptions
			);
		case ApiErrorCode.PriceChanged:
			return new SnapflowPriceChangedError(
				message,
				{
					quote: isSandboxQuote(quote) ? quote : undefined,
				},
				responseOptions
			);
		case ApiErrorCode.PriceAboveMaximum:
			return new SnapflowPriceAboveMaximumError(
				message,
				{
					hourlyPriceMicroUsd: optionalString(hourlyPriceMicroUsd),
					maxHourlyPriceMicroUsd: optionalString(maxHourlyPriceMicroUsd),
				},
				responseOptions
			);
		default:
			return undefined;
	}
}
