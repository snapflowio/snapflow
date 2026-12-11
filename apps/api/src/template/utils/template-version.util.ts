/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_IMAGE_KIND } from '@snapflow/schemas/template/enums/template-image-kind.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { TEMPLATE_SNAPSHOT_NAMESPACE } from '../constants/template.constants';
import type { TemplateVersionInsert } from '../queries/template-version.query';
import type { TemplateCatalogEntry } from './template-catalog.util';

export function templateSnapshotName(
	templateId: string,
	versionKey: string
): string {
	return `${TEMPLATE_SNAPSHOT_NAMESPACE}/${templateId}:${versionKey}`;
}

export function templateImageReference(
	manifest: Pick<TemplateManifest, 'id' | 'image'>,
	versionKey: string,
	imageRepository: string
): string {
	return manifest.image.kind === TEMPLATE_IMAGE_KIND.UPSTREAM
		? manifest.image.reference
		: `${imageRepository}/${manifest.id}:${versionKey}`;
}

export function templateVersionInsert(
	entry: TemplateCatalogEntry,
	imageRepository: string
): TemplateVersionInsert {
	return {
		templateId: entry.id,
		versionKey: entry.versionKey,
		manifest: entry.manifest,
		imageReference: templateImageReference(
			entry.manifest,
			entry.versionKey,
			imageRepository
		),
		snapshotName: templateSnapshotName(entry.id, entry.versionKey),
	};
}
