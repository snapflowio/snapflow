/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import {
	isTemplatePublicPortPinnable,
	templatePortBlockLead,
} from '@snapflow/schemas/template/utils/template-public-port.util';
import type { TemplateDto } from '../dto/template.dto';

export function templateExposureSummaries(
	manifest: Pick<TemplateManifest, 'exposures'>
): TemplateDto['exposures'] {
	const { exposures } = manifest;
	return exposures.map((exposure) => {
		const lead = templatePortBlockLead(exposure, exposures);
		return {
			name: exposure.name,
			label: exposure.label,
			protocol: exposure.policy.protocol,
			publish: exposure.publish,
			pinnable: isTemplatePublicPortPinnable(exposure, exposures),
			follows: lead === exposure ? null : lead.name,
		};
	});
}
