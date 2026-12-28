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

export const UsTaxClassification = {
	INDIVIDUAL: 'individual',
	C_CORPORATION: 'c_corporation',
	S_CORPORATION: 's_corporation',
	PARTNERSHIP: 'partnership',
	TRUST_ESTATE: 'trust_estate',
	LLC_C_CORPORATION: 'llc_c_corporation',
	LLC_S_CORPORATION: 'llc_s_corporation',
	LLC_PARTNERSHIP: 'llc_partnership',
} as const;

export type UsTaxClassification =
	(typeof UsTaxClassification)[keyof typeof UsTaxClassification];

export const usTaxClassificationSchema = contract(
	'UsTaxClassification',
	z.enum(UsTaxClassification).meta({
		description:
			'Federal tax classification from Form W-9 line 3a; a single-member LLC that is disregarded uses the classification of its owner',
	})
);

export const ForeignTaxClassification = {
	CORPORATION: 'corporation',
	DISREGARDED_ENTITY: 'disregarded_entity',
	PARTNERSHIP: 'partnership',
	SIMPLE_TRUST: 'simple_trust',
	GRANTOR_TRUST: 'grantor_trust',
	COMPLEX_TRUST: 'complex_trust',
	ESTATE: 'estate',
	GOVERNMENT: 'government',
	CENTRAL_BANK: 'central_bank',
	TAX_EXEMPT_ORGANIZATION: 'tax_exempt_organization',
	PRIVATE_FOUNDATION: 'private_foundation',
	INTERNATIONAL_ORGANIZATION: 'international_organization',
} as const;

export type ForeignTaxClassification =
	(typeof ForeignTaxClassification)[keyof typeof ForeignTaxClassification];

export const foreignTaxClassificationSchema = contract(
	'ForeignTaxClassification',
	z.enum(ForeignTaxClassification).meta({
		description: 'Chapter 3 status from Form W-8BEN-E line 4',
	})
);
