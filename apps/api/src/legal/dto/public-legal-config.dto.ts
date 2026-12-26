/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LegalDocumentKind,
	type LegalEntity,
	legalEntitySchema,
} from '@snapflow/legal';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

const legalDocumentKindSchema = contract(
	'LegalDocumentKind',
	z.enum(LegalDocumentKind).meta({ description: 'A published legal document' })
);

const publicLegalDocumentVersionSchema = contract(
	'PublicLegalDocumentVersion',
	z.object({
		version: z.iso.date().meta({ description: 'Version date' }),
		effectiveAt: z.iso.date().meta({
			description: 'Date the version takes effect',
		}),
		title: z.string(),
		summary: z.array(z.string()).meta({
			description: 'The main points shown before a user accepts the version',
		}),
		requiresAcceptance: z.boolean(),
		sha256: z.string().meta({
			description: 'SHA-256 of the resolved document text',
		}),
		url: z.string().meta({ description: 'Where the full text is published' }),
	})
);

export const publicLegalDocumentSchema = contract(
	'PublicLegalDocument',
	z.object({
		kind: legalDocumentKindSchema,
		current: publicLegalDocumentVersionSchema,
		upcoming: publicLegalDocumentVersionSchema.nullable().meta({
			description:
				'The next version during its notice period; null when none is announced',
		}),
	})
);

export type PublicLegalDocumentDto = z.input<typeof publicLegalDocumentSchema>;

export const publicLegalEntitySchema = contract(
	'PublicLegalEntity',
	legalEntitySchema
		.pick({
			name: true,
			form: true,
			address: true,
			email: true,
			billingEmail: true,
			phone: true,
			euRepresentative: true,
			ukRepresentative: true,
			dmcaAgent: true,
		})
		.meta({
			description:
				'The company that contracts with customers and hosts; a null value is not set on this deployment',
		})
);

export type PublicLegalEntityDto = z.input<typeof publicLegalEntitySchema>;

export function toPublicLegalEntityDto({
	name,
	form,
	address,
	email,
	billingEmail,
	phone,
	euRepresentative,
	ukRepresentative,
	dmcaAgent,
}: LegalEntity): PublicLegalEntityDto {
	return {
		name,
		form,
		address,
		email,
		billingEmail,
		phone,
		euRepresentative,
		ukRepresentative,
		dmcaAgent,
	};
}
