/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { templateIdSchema } from '@snapflow/schemas/template/schemas/template-fields.schema';
import { templateInputSchema } from '@snapflow/schemas/template/schemas/template-input.schema';
import { templateLicenceSchema } from '@snapflow/schemas/template/schemas/template-licence.schema';
import { templatePresentationSchema } from '@snapflow/schemas/template/schemas/template-presentation.schema';
import { templateResourcesSchema } from '@snapflow/schemas/template/schemas/template-resources.schema';
import { templateVolumeSchema } from '@snapflow/schemas/template/schemas/template-volume.schema';
import { templateConsoleSchema } from '@snapflow/schemas/template/schemas/template-workload.schema';
import * as z from 'zod';
import { templateUnavailableReasonSchema } from '../enums/template-unavailable-reason.enum';

export const templateAvailabilityStatusSchema = contract(
	'TemplateAvailabilityStatus',
	z.object({
		available: z.boolean(),
		reasons: z.array(templateUnavailableReasonSchema).meta({
			description: 'Why the template cannot be deployed now; empty when it can',
		}),
	})
);

export const templateSchema = contract(
	'Template',
	z.object({
		id: templateIdSchema,
		appVersion: z.string(),
		versionKey: z.string().meta({
			description:
				'Version this description comes from: the deployable version, or the newest catalog version while none is verified',
		}),
		deployableVersionKey: z.string().nullable().meta({
			description:
				'Version new deployments use: the newest verified version whose snapshot is ready',
		}),
		presentation: templatePresentationSchema,
		licences: z.array(templateLicenceSchema),
		resources: templateResourcesSchema,
		inputs: z.array(templateInputSchema),
		volumes: z.array(templateVolumeSchema),
		console: templateConsoleSchema.nullable().meta({
			description:
				'Admin console command of the template; the console input placeholder is replaced by the line the user types. Null when the template has no console',
		}),
		availability: templateAvailabilityStatusSchema,
		iconUrl: z.url(),
	})
);

export type TemplateDto = z.input<typeof templateSchema>;

export const templateParamsSchema = z.strictObject({
	templateId: templateIdSchema,
});

export type TemplateParamsDto = z.output<typeof templateParamsSchema>;
