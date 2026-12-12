/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type * as z from 'zod';
import { TEMPLATE_RESERVED_ENV_PREFIX } from '../constants/template.constants.js';
import { isReservedTemplateEnvName } from '../schemas/template-fields.schema.js';
import type { TemplateManifestFields } from '../schemas/template-manifest-fields.schema.js';
import { normalizeMountPath } from '../schemas/template-volume.schema.js';
import { checkTemplateExposures } from './check-template-exposures.util.js';
import { checkTemplateInputs } from './check-template-inputs.util.js';
import { checkTemplateValueSources } from './check-template-value-sources.util.js';
import {
	reportDuplicates,
	type TemplateIssueReporter,
} from './template-issue.util.js';

const PATH_SEPARATOR = '/';

function isNestedMountPath(parent: string, child: string): boolean {
	return child.startsWith(`${parent}${PATH_SEPARATOR}`);
}

function checkVolumes(
	manifest: Pick<TemplateManifestFields, 'volumes'>,
	report: TemplateIssueReporter
): void {
	const mountPaths = manifest.volumes.map((volume) =>
		normalizeMountPath(volume.mountPath)
	);
	reportDuplicates(
		manifest.volumes,
		(volume) => volume.name,
		(index) => ['volumes', index, 'name'],
		report,
		'volume'
	);
	reportDuplicates(
		mountPaths,
		(path) => path,
		(index) => ['volumes', index, 'mountPath'],
		report,
		'mount path'
	);
	mountPaths.forEach((path, index) => {
		if (mountPaths.some((other) => isNestedMountPath(other, path))) {
			report(
				['volumes', index, 'mountPath'],
				'Volumes cannot be mounted inside another volume'
			);
		}
	});
}

export function checkTemplateReferences(
	manifest: TemplateManifestFields,
	context: z.RefinementCtx<TemplateManifestFields>
): void {
	const report: TemplateIssueReporter = (path, message) => {
		context.addIssue({
			code: 'custom',
			message,
			path: [...path],
			input: manifest,
		});
	};
	reportDuplicates(
		manifest.licences,
		(licence) => licence.id,
		(index) => ['licences', index, 'id'],
		report,
		'licence'
	);
	for (const name of Object.keys(manifest.runtime.env)) {
		if (isReservedTemplateEnvName(name)) {
			report(
				['runtime', 'env', name],
				`Environment variables starting with ${TEMPLATE_RESERVED_ENV_PREFIX} are reserved for the platform`
			);
		}
	}
	checkTemplateInputs(manifest, report);
	checkVolumes(manifest, report);
	checkTemplateExposures(manifest, report);
	checkTemplateValueSources(manifest, report);
}
