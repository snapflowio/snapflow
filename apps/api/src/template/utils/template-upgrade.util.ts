/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_DATA_COMPATIBILITY } from '@snapflow/schemas/template/enums/template-data-compatibility.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type { TemplateInputValues } from '@snapflow/schemas/template/schemas/template-requests.schema';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';

const MAJOR_VERSION_SEPARATOR = /[.\-_]/;

function majorVersion(manifest: Pick<TemplateManifest, 'version'>): string {
	return manifest.version.app.split(MAJOR_VERSION_SEPARATOR)[0] ?? '';
}

export function carriedTemplateInputs(
	manifest: Pick<TemplateManifest, 'inputs'>,
	inputs: TemplateInputValues
): TemplateInputValues {
	const names = new Set(manifest.inputs.map(({ name }) => name));
	return Object.fromEntries(
		Object.entries(inputs).filter(([name]) => names.has(name))
	);
}

export function assertTemplateUpgradeCompatible(
	current: TemplateManifest,
	target: TemplateManifest
): void {
	const { dataCompatibility } = target.upgrade;
	if (current.version.app === target.version.app) return;
	if (
		dataCompatibility === TEMPLATE_DATA_COMPATIBILITY.NONE ||
		(dataCompatibility === TEMPLATE_DATA_COMPATIBILITY.SAME_MAJOR &&
			majorVersion(current) !== majorVersion(target))
	) {
		throw new TemplateUnprocessableException(
			TemplateErrorCode.UPGRADE_INCOMPATIBLE,
			`Version ${target.version.app} cannot read the data of version ${current.version.app}. Deploy the new version next to this one and move the data yourself.`
		);
	}
}
