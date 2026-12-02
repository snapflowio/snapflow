/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ValidateBy,
	type ValidationArguments,
	type ValidationOptions,
} from 'class-validator';

export interface BoundedRecordLimits {
	maxEntries: number;
	maxKeyLength: number;
	keyPattern?: RegExp;
	isValue: (value: unknown) => boolean;
}

const BOUNDED_RECORD_VALIDATOR = 'isBoundedRecord';

export function isStringOfMaxLength(
	maxLength: number
): (value: unknown) => boolean {
	return (value) => typeof value === 'string' && value.length <= maxLength;
}

function isBoundedRecord(
	value: unknown,
	{ maxEntries, maxKeyLength, keyPattern, isValue }: BoundedRecordLimits
): boolean {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return false;
	}
	const entries = Object.entries(value);
	return (
		entries.length <= maxEntries &&
		entries.every(
			([key, entry]) =>
				key.length > 0 &&
				key.length <= maxKeyLength &&
				(keyPattern?.test(key) ?? true) &&
				isValue(entry)
		)
	);
}

export function IsBoundedRecord(
	limits: BoundedRecordLimits,
	validationOptions?: ValidationOptions
): PropertyDecorator {
	return ValidateBy(
		{
			name: BOUNDED_RECORD_VALIDATOR,
			validator: {
				validate: (value: unknown) => isBoundedRecord(value, limits),
				defaultMessage: (args?: ValidationArguments) =>
					`${args?.property ?? 'value'} must be an object with at most ${limits.maxEntries} entries, keys of 1 to ${limits.maxKeyLength} characters${limits.keyPattern ? ` matching ${limits.keyPattern}` : ''} and valid values`,
			},
		},
		validationOptions
	);
}
