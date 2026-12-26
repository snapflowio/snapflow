/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { MINIMUM_POSITIVE_INTEGER } from '../../constants/integer.constants';
import { BASIS_POINTS_SCALE } from '../../constants/money.constants';

export const nonnegativeInteger = z.int().nonnegative();

export const positiveInteger = z.int().min(MINIMUM_POSITIVE_INTEGER);

export const nullableInteger = z.int().nullable();

export function integer(description: string) {
	return z.int().meta({ description });
}

export function quantity(description: string) {
	return nonnegativeInteger.meta({ description });
}

export function basisPoints(description: string) {
	return nonnegativeInteger.max(BASIS_POINTS_SCALE).meta({ description });
}

export const ratio = z.number().nonnegative().max(1);

export const int32 = z.int32().meta({ format: 'int32' });

export const nonnegativeInt32 = int32.nonnegative();

export const positiveInt32 = int32.min(MINIMUM_POSITIVE_INTEGER);

export const int64 = z.int().meta({ format: 'int64' });
