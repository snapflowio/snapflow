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

export const legalDocumentMetadataSchema = z.strictObject({
	title: z.string().min(1),
	description: z.string().min(1),
	version: z.iso.date(),
	effectiveAt: z.iso.date(),
	publishedAt: z.iso.date().optional(),
	summary: z.array(z.string().min(1)).min(1),
	requiresAcceptance: z.boolean(),
});

export type LegalDocumentMetadata = z.output<
	typeof legalDocumentMetadataSchema
>;

export const consentBannerMetadataSchema = z.strictObject({
	version: z.iso.date(),
	publishedAt: z.iso.date().optional(),
	title: z.string().min(1),
	privacyLinkLabel: z.string().min(1),
	acceptLabel: z.string().min(1),
	declineLabel: z.string().min(1),
});

export type ConsentBannerMetadata = z.output<
	typeof consentBannerMetadataSchema
>;

export interface ConsentBannerSource {
	readonly metadata: ConsentBannerMetadata;
	readonly text: string;
	readonly sha256: string;
}

export interface LegalDocumentSource {
	readonly metadata: LegalDocumentMetadata;
	readonly template: string;
}

const optionalValue = z.string().nullable();

export const legalContactSchema = z.object({
	name: optionalValue,
	address: optionalValue,
	email: optionalValue,
});

export type LegalContact = z.output<typeof legalContactSchema>;

export const legalEntitySchema = z.object({
	name: optionalValue,
	form: optionalValue,
	state: optionalValue,
	address: optionalValue,
	email: optionalValue,
	billingEmail: optionalValue,
	phone: optionalValue,
	registration: optionalValue,
	vatId: optionalValue,
	ukVatId: optionalValue,
	euRepresentative: legalContactSchema,
	ukRepresentative: legalContactSchema,
	dmcaAgent: legalContactSchema,
	rpcProvider: optionalValue,
});

export type LegalEntity = z.output<typeof legalEntitySchema>;
