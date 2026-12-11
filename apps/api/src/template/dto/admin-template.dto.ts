/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	templateIdSchema,
	templateVersionKeySchema,
} from '@snapflow/schemas/template/schemas/template-fields.schema';
import { templateManifestSchema } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import * as z from 'zod';
import { snapshotStateSchema } from '../../snapshot/enums/snapshot-state.enum';
import {
	TEMPLATE_COLUMN_LENGTHS,
	TEMPLATE_VERIFICATION_RUN_ID_PATTERN,
} from '../constants/template.constants';

export const adminTemplateVersionSchema = contract(
	'AdminTemplateVersion',
	z.object({
		versionKey: z.string(),
		appVersion: z.string(),
		manifest: templateManifestSchema,
		imageReference: z.string(),
		snapshotName: z.string(),
		snapshotState: snapshotStateSchema.nullable(),
		current: z.boolean().meta({
			description: 'The version is the one in the code catalog now',
		}),
		deployable: z.boolean(),
		verifiedAt: z.iso.datetime().nullable(),
		verificationRunId: z.string().nullable(),
		createdAt: z.iso.datetime(),
	})
);

export type AdminTemplateVersionDto = z.input<
	typeof adminTemplateVersionSchema
>;

export const adminTemplateSchema = contract(
	'AdminTemplate',
	z.object({
		id: z.string(),
		name: z.string(),
		inCatalog: z.boolean(),
		deployableVersionKey: z.string().nullable(),
		versions: z.array(adminTemplateVersionSchema),
	})
);

export type AdminTemplateDto = z.input<typeof adminTemplateSchema>;

export const templateVersionParamsSchema = z.strictObject({
	templateId: templateIdSchema,
	versionKey: templateVersionKeySchema,
});

export type TemplateVersionParamsDto = z.output<
	typeof templateVersionParamsSchema
>;

export const recordTemplateVerificationSchema = contract(
	'RecordTemplateVerification',
	z.strictObject({
		runId: z
			.string()
			.min(1)
			.max(TEMPLATE_COLUMN_LENGTHS.verificationRunId)
			.regex(TEMPLATE_VERIFICATION_RUN_ID_PATTERN)
			.meta({
				description:
					'Identifier of the canary run that verified the version, such as the CI run URL path',
			}),
	})
);

export type RecordTemplateVerificationDto = z.output<
	typeof recordTemplateVerificationSchema
>;
