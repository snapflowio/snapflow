/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { createQuoteTemplateRequestSchema } from '@snapflow/schemas/template/schemas/template-requests.schema';
import * as z from 'zod';
import { sandboxPlacementRequestSchema } from '../../sandbox/dto/sandbox-placement.dto';
import { sandboxQuoteSchema } from '../../sandbox/dto/sandbox-quote.dto';

export const templateQuoteRequestSchema = createQuoteTemplateRequestSchema(
	sandboxPlacementRequestSchema
);

export type TemplateQuoteRequestDto = z.output<
	typeof templateQuoteRequestSchema
>;

export const templateEffectiveResourcesSchema = contract(
	'TemplateEffectiveResources',
	z.object({
		cpu: z.int(),
		memoryGiB: z.int(),
		diskGiB: z.int(),
		gpu: z.int(),
		minimumGpuMemoryGiB: z.int().optional(),
	})
);

export const templateQuoteSchema = contract(
	'TemplateQuote',
	z.object({
		versionKey: z.string(),
		resources: templateEffectiveResourcesSchema,
		quote: sandboxQuoteSchema,
	})
);

export type TemplateQuoteDto = z.input<typeof templateQuoteSchema>;
