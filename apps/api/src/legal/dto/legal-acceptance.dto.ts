/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { acceptableLegalAcceptanceKindSchema } from '../constants/legal-acceptance.constants';
import type { LegalAcceptance } from '../entities/legal-acceptance.entity';
import { legalAcceptanceKindSchema } from '../enums/legal-acceptance-kind.enum';

const versionSchema = z.iso.date().meta({
	description:
		'Version date of the document; it must be the current or the upcoming version from the public configuration',
	example: '2026-12-21',
});

export const createLegalAcceptanceSchema = contract(
	'CreateLegalAcceptance',
	z.strictObject({
		kind: acceptableLegalAcceptanceKindSchema,
		version: versionSchema,
		organizationId: z.uuid().optional().meta({
			description:
				'The organization the acceptance binds; required for the Host Terms and must be the active organization, omitted for the Terms of Service',
		}),
	})
);

export type CreateLegalAcceptanceDto = z.output<
	typeof createLegalAcceptanceSchema
>;

export const legalAcceptanceSchema = contract(
	'LegalAcceptance',
	z.object({
		id: z.uuid(),
		kind: legalAcceptanceKindSchema,
		organizationId: z.uuid().nullable().meta({
			description:
				'The organization the acceptance binds; null for acceptances by the user alone',
		}),
		version: z.string().meta({ description: 'Version date that was accepted' }),
		textSha256: z.string().meta({
			description:
				'SHA-256 of the exact document text that was accepted, computed by the server',
		}),
		acceptedAt: z.iso.datetime(),
	})
);

export type LegalAcceptanceDto = z.input<typeof legalAcceptanceSchema>;

export function toLegalAcceptanceDto(
	acceptance: LegalAcceptance
): LegalAcceptanceDto {
	return {
		id: acceptance.id,
		kind: acceptance.kind,
		organizationId: acceptance.organizationId,
		version: acceptance.version,
		textSha256: acceptance.textSha256,
		acceptedAt: acceptance.acceptedAt.toISOString(),
	};
}

export const legalAcceptanceStateSchema = contract(
	'LegalAcceptanceState',
	z.object({
		kind: acceptableLegalAcceptanceKindSchema,
		version: z.string().nullable().meta({
			description: 'The latest accepted version; null before any acceptance',
		}),
		acceptedAt: z.iso.datetime().nullable(),
		upToDate: z.boolean().meta({
			description:
				'Whether the latest acceptance covers the version in effect now',
		}),
	})
);

export type LegalAcceptanceStateDto = z.input<
	typeof legalAcceptanceStateSchema
>;
