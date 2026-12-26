/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Application, UpdateApplication } from '@snapflow/api-client';
import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import { DOMAIN_DEFAULTS } from '@snapflow/schemas/domain/constants/domain.constants';
import * as z from 'zod';
import {
	containerPortField,
	routePathField,
} from '#lib/features/domains/lib/domain-form.ts';
import { supportsPullRequestLabels } from '#lib/features/previews/lib/preview.ts';
import { wholeNumberText } from '#lib/utils/format.ts';
import { joinTextList, textList } from '#lib/utils/text.ts';

const MINIMUM_PREVIEWS = 1;

export const previewSettingsFormSchema = z.object({
	isPreviewDeploymentsActive: z.boolean(),
	previewLabels: z
		.string()
		.refine(
			(text) => textList(text).length <= APPLICATION_LIMITS.PREVIEW_LABELS,
			`Use at most ${APPLICATION_LIMITS.PREVIEW_LABELS} labels`
		)
		.refine(
			(text) =>
				textList(text).every(
					({ length }) => length <= APPLICATION_LIMITS.PREVIEW_LABEL_LENGTH
				),
			`A label can have at most ${APPLICATION_LIMITS.PREVIEW_LABEL_LENGTH} characters`
		),
	previewPort: containerPortField,
	previewPath: routePathField,
	previewHttps: z.boolean(),
	previewLimit: wholeNumberText({
		minimum: MINIMUM_PREVIEWS,
		maximum: APPLICATION_LIMITS.PREVIEWS,
		message: `Enter a number between ${MINIMUM_PREVIEWS} and ${APPLICATION_LIMITS.PREVIEWS}`,
	}),
	previewRequireCollaboratorPermissions: z.boolean(),
	previewJoinsEnvironmentNetwork: z.boolean(),
});

type PreviewSettingsFormValues = z.output<typeof previewSettingsFormSchema>;

export function previewSettingsFormValues(
	application: Application
): PreviewSettingsFormValues {
	return {
		isPreviewDeploymentsActive: application.isPreviewDeploymentsActive,
		previewLabels: joinTextList(application.previewLabels),
		previewPort: String(application.previewPort),
		previewPath: application.previewPath,
		previewHttps: application.previewHttps,
		previewLimit: String(application.previewLimit),
		previewRequireCollaboratorPermissions:
			application.previewRequireCollaboratorPermissions,
		previewJoinsEnvironmentNetwork: application.previewJoinsEnvironmentNetwork,
	};
}

export function previewSettingsBody(
	application: Pick<Application, 'sourceType'>,
	values: PreviewSettingsFormValues
): UpdateApplication {
	return {
		...values,
		previewLabels: supportsPullRequestLabels(application)
			? textList(values.previewLabels)
			: [],
		previewPort: Number(values.previewPort),
		previewPath: values.previewPath.trim() || DOMAIN_DEFAULTS.PATH,
		previewLimit: Number(values.previewLimit),
	};
}
