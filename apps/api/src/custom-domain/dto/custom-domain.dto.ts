/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { MINIMUM_HOSTNAME_LENGTH } from '@snapflow/schemas/custom-domain/constants/custom-domain.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { customDomainStateSchema } from '../../networking/enums/custom-domain-state.enum';

const VERIFICATION_RECORD_TYPES = ['CNAME', 'TXT'] as const;

export const createCustomDomainSchema = contract(
	'CreateCustomDomainDto',
	z.strictObject({
		hostname: z
			.string()
			.min(MINIMUM_HOSTNAME_LENGTH)
			.max(NETWORKING_LIMITS.maximumHostnameLength)
			.meta({ example: 'app.example.com' }),
	})
);

export type CreateCustomDomainDto = z.output<typeof createCustomDomainSchema>;

const customDomainVerificationRecordSchema = contract(
	'CustomDomainVerificationRecord',
	z.object({
		type: z.enum(VERIFICATION_RECORD_TYPES),
		name: z.string().meta({ description: 'DNS record name to create' }),
		value: z.string().meta({ description: 'DNS record value' }),
	})
);

export const customDomainSchema = contract(
	'CustomDomainDto',
	z.object({
		id: z.uuid(),
		exposureId: z.uuid(),
		hostname: z.string(),
		cnameTarget: z.string().nullable().meta({
			description:
				'Hostname the domain must CNAME to; null while the ingress provider cannot be reached',
		}),
		state: customDomainStateSchema,
		desiredGeneration: z.int(),
		observedGeneration: z.int(),
		providerHostnameStatus: z.string().nullable().optional(),
		certificateStatus: z.string().nullable().optional(),
		verificationRecords: z.array(customDomainVerificationRecordSchema),
		activatedAt: nullableTimestamp.optional(),
		verificationExpiresAt: nullableTimestamp.optional().meta({
			description:
				'When an unverified domain is released; null once the domain has been verified',
		}),
		lastSynchronizedAt: nullableTimestamp.optional(),
		lastError: z.string().nullable().optional(),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type CustomDomainDto = z.input<typeof customDomainSchema>;

export const customDomainPageSchema = cursorPage(
	'CustomDomainPageDto',
	customDomainSchema
);

export type CustomDomainPageDto = z.input<typeof customDomainPageSchema>;
