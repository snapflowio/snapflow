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

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util';

export const TinType = {
	SSN: 'ssn',
	EIN: 'ein',
	ITIN: 'itin',
	FOREIGN: 'foreign',
	NONE: 'none',
} as const;

export type TinType = (typeof TinType)[keyof typeof TinType];

export const US_TIN_TYPES = [TinType.SSN, TinType.EIN, TinType.ITIN] as const;

export type UsTinType = (typeof US_TIN_TYPES)[number];

export const tinTypeSchema = contract('TinType', z.enum(TinType));

export const usTinTypeSchema = contract(
	'UsTinType',
	z.enum(US_TIN_TYPES).meta({
		description:
			'ssn: Social Security number; ein: employer identification number; itin: individual taxpayer identification number',
	})
);
