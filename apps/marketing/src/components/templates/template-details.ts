/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import {
	TEMPLATE_CATEGORY,
	type TemplateCategory,
} from '@snapflow/schemas/template/enums/template-category.enum';
import { TEMPLATE_EXPOSURE_PROTOCOL } from '@snapflow/schemas/template/enums/template-exposure-protocol.enum';
import { TEMPLATE_EXPOSURE_PUBLISH } from '@snapflow/schemas/template/enums/template-exposure-publish.enum';
import { TEMPLATE_EXPOSURE_VISIBILITY } from '@snapflow/schemas/template/enums/template-exposure-visibility.enum';
import { TEMPLATE_GPU_MODE } from '@snapflow/schemas/template/enums/template-gpu-mode.enum';
import {
	TEMPLATE_LICENCE_SUBJECT,
	type TemplateLicenceSubject,
} from '@snapflow/schemas/template/enums/template-licence-subject.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';

export const TEMPLATE_CATEGORY_LABEL = {
	[TEMPLATE_CATEGORY.GAME_SERVER]: 'Game servers',
	[TEMPLATE_CATEGORY.AI]: 'AI',
	[TEMPLATE_CATEGORY.DEVELOPER]: 'Developer tools',
	[TEMPLATE_CATEGORY.AUTOMATION]: 'Automation',
	[TEMPLATE_CATEGORY.MONITORING]: 'Monitoring',
	[TEMPLATE_CATEGORY.DATABASE]: 'Databases',
	[TEMPLATE_CATEGORY.STORAGE]: 'Storage',
	[TEMPLATE_CATEGORY.PRODUCTIVITY]: 'Productivity',
	[TEMPLATE_CATEGORY.MEDIA]: 'Media',
	[TEMPLATE_CATEGORY.SECURITY]: 'Security',
} as const satisfies Record<TemplateCategory, string>;

const LICENCE_SUBJECT_LABEL = {
	[TEMPLATE_LICENCE_SUBJECT.APPLICATION]: 'Application',
	[TEMPLATE_LICENCE_SUBJECT.GAME_FILES]: 'Game files',
	[TEMPLATE_LICENCE_SUBJECT.IMAGE]: 'Image',
} as const satisfies Record<TemplateLicenceSubject, string>;

const OPTIONAL_SUFFIX = ', optional';

export interface TemplateDetailRow {
	readonly label: string;
	readonly value: string;
	readonly href?: string;
	readonly detail?: string;
}

function exposureAddress({ policy, reservePort }: TemplateExposure): string {
	if (policy.protocol === TEMPLATE_EXPOSURE_PROTOCOL.HTTP) {
		return policy.visibility === TEMPLATE_EXPOSURE_VISIBILITY.PUBLIC
			? 'Public HTTPS address'
			: 'Private HTTPS address';
	}
	const protocol = policy.protocol.toUpperCase();
	return reservePort ? `Fixed ${protocol} address` : `${protocol} address`;
}

export function templateOffering(
	manifest: TemplateManifest
): TemplateDetailRow[] {
	const exposures = manifest.exposures
		.filter(({ publish }) => publish !== TEMPLATE_EXPOSURE_PUBLISH.NEVER)
		.map((exposure) => ({
			label: exposure.label,
			value: `${exposureAddress(exposure)}${
				exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.ALWAYS
					? ''
					: OPTIONAL_SUFFIX
			}`,
		}));
	const volumes = manifest.volumes.map((volume) => ({
		label: `${volume.sizeGiB.default} GiB volume`,
		value: volume.backup ? 'Backed up' : 'Not backed up',
		detail: volume.description,
	}));
	return [...exposures, ...volumes];
}

export function templateResources({
	resources,
}: TemplateManifest): TemplateDetailRow[] {
	const rows = [
		{ label: 'CPU', value: `${resources.cpu.recommended} vCPU` },
		{ label: 'Memory', value: `${resources.memoryGiB.recommended} GiB` },
		{ label: 'Disk', value: `${resources.diskGiB.recommended} GiB` },
	];
	if (resources.gpu === TEMPLATE_NO_GPU) return rows;
	const gpuMemory = `${resources.gpu.minimumMemoryGiB} GiB`;
	return [
		...rows,
		{
			label: 'GPU',
			value:
				resources.gpu.mode === TEMPLATE_GPU_MODE.OPTIONAL
					? `${gpuMemory}${OPTIONAL_SUFFIX}`
					: gpuMemory,
		},
	];
}

export function templateLicences({
	licences,
}: TemplateManifest): TemplateDetailRow[] {
	return licences.map((licence) => ({
		label: licence.name,
		value: licence.spdx ?? LICENCE_SUBJECT_LABEL[licence.subject],
		href: licence.url,
	}));
}

export function templateLinks({
	presentation,
}: TemplateManifest): TemplateDetailRow[] {
	return presentation.links.map((link) => ({
		label: link.label,
		value: new URL(link.url).hostname,
		href: link.url,
	}));
}
