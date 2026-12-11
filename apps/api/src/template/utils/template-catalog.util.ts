/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { uniqueItemsBy } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { TEMPLATE_AVAILABILITY } from '@snapflow/schemas/template/enums/template-availability.enum';
import {
	templateIdSchema,
	templateVersionKeySchema,
} from '@snapflow/schemas/template/schemas/template-fields.schema';
import { templateManifestSchema } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import templateCatalogFile from '@snapflow/templates/generated/template-catalog.json';
import * as z from 'zod';

const templateCatalogEntrySchema = z
	.strictObject({
		id: templateIdSchema,
		versionKey: templateVersionKeySchema,
		iconSvg: z.string().min(1),
		manifest: templateManifestSchema,
	})
	.refine(
		(entry) =>
			entry.id === entry.manifest.id &&
			entry.versionKey.startsWith(`${entry.manifest.version.app}-`),
		{ error: 'The catalog entry does not match its manifest' }
	);

const templateCatalogSchema = z
	.array(templateCatalogEntrySchema)
	.check(uniqueItemsBy((entry: { id: string }) => entry.id));

export type TemplateCatalogEntry = z.output<typeof templateCatalogEntrySchema>;

export const TEMPLATE_CATALOG: readonly TemplateCatalogEntry[] =
	templateCatalogSchema.parse(templateCatalogFile);

export function findTemplateCatalogEntry(
	templateId: string
): TemplateCatalogEntry | undefined {
	return TEMPLATE_CATALOG.find((entry) => entry.id === templateId);
}

export function hiddenTemplateIds(): string[] {
	return TEMPLATE_CATALOG.filter(
		({ manifest }) =>
			manifest.presentation.availability === TEMPLATE_AVAILABILITY.HIDDEN
	).map(({ id }) => id);
}
