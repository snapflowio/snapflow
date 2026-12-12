/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateVolumeOverrides } from '@snapflow/schemas/template/schemas/template-requests.schema';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';

function volumesInvalid(message: string): TemplateUnprocessableException {
	return new TemplateUnprocessableException(
		TemplateErrorCode.VOLUMES_INVALID,
		message
	);
}

export function templateVolumeSizes(
	manifest: Pick<TemplateManifest, 'volumes'>,
	overrides: TemplateVolumeOverrides = {}
): Map<string, number> {
	const volumes = new Map(
		manifest.volumes.map((volume) => [volume.name, volume])
	);
	const unknown = Object.keys(overrides).filter((name) => !volumes.has(name));
	if (unknown.length > 0) {
		throw volumesInvalid(
			`The template has no volume named ${unknown.join(', ')}.`
		);
	}
	const sizes = new Map<string, number>();
	for (const volume of manifest.volumes) {
		const { minimum, maximum } = volume.sizeGiB;
		const size = overrides[volume.name]?.sizeGiB ?? volume.sizeGiB.default;
		if (size < minimum || size > maximum) {
			throw volumesInvalid(
				`Volume ${volume.name} must be between ${minimum} and ${maximum} GiB.`
			);
		}
		sizes.set(volume.name, size);
	}
	return sizes;
}
