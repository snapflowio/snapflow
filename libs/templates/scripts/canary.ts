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

import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { listTemplates } from '@snapflow/api-client';
import { createClient } from '@snapflow/api-client/client';
import { Snapflow } from '@snapflow/sdk';
import * as z from 'zod';
import { readTemplateBuildContext } from '../src/catalog-files.js';
import { parseTemplateCatalog, templateSources } from '../src/index.js';
import { computeTemplateVersionKey } from '../src/version-key.js';
import {
	CANARY_CONCURRENT_VERSIONS,
	CANARY_ENVIRONMENT,
	CANARY_FAILURE_EXIT_CODE,
	CANARY_SOURCE_HEADER,
} from './canary/canary.constants.js';
import type { CanaryContext, CanaryVersion } from './canary/canary.types.js';
import { requiresGpu } from './canary/canary-inputs.js';
import { checkTemplateVersion } from './canary/canary-run.js';

const canaryEnvironmentSchema = z.object({
	[CANARY_ENVIRONMENT.apiKey]: z.string().min(1),
	[CANARY_ENVIRONMENT.apiUrl]: z.url(),
	[CANARY_ENVIRONMENT.gpu]: z.stringbool().default(false),
	[CANARY_ENVIRONMENT.runId]: z.string().min(1).default(randomUUID),
});

function describeError(error: unknown): string {
	if (error instanceof AggregateError) {
		return [error.message, ...error.errors.map(describeError)].join('; ');
	}
	return error instanceof Error ? error.message : JSON.stringify(error);
}

function versionLabel({ templateId, versionKey }: CanaryVersion): string {
	return `\`${templateId}\` \`${versionKey}\``;
}

const templateIds = process.argv.slice(2);
const environment = canaryEnvironmentSchema.parse(process.env);
const apiKey = environment[CANARY_ENVIRONMENT.apiKey];
const apiUrl = environment[CANARY_ENVIRONMENT.apiUrl];
const client = createClient({
	baseUrl: apiUrl,
	throwOnError: true,
	headers: {
		Authorization: `Bearer ${apiKey}`,
		[CANARY_SOURCE_HEADER.name]: CANARY_SOURCE_HEADER.value,
	},
});
const context: CanaryContext = {
	client,
	snapflow: new Snapflow({ apiKey, apiUrl }),
	runId: environment[CANARY_ENVIRONMENT.runId],
	gpu: environment[CANARY_ENVIRONMENT.gpu],
};

const { data: served } = await listTemplates({ client });
const deployableKeys = new Map(
	served.map((template) => [template.id, template.deployableVersionKey])
);
const catalog = await Promise.all(
	parseTemplateCatalog(templateSources)
		.filter(
			(manifest) =>
				templateIds.length === 0 || templateIds.includes(manifest.id)
		)
		.map(
			async (manifest): Promise<CanaryVersion> => ({
				templateId: manifest.id,
				versionKey: await computeTemplateVersionKey(
					manifest,
					await readTemplateBuildContext(manifest)
				),
				manifest,
			})
		)
);
const notServed = catalog.filter(
	(version) => deployableKeys.get(version.templateId) !== version.versionKey
);
const candidates = catalog.filter((version) => !notServed.includes(version));
const runnable = candidates.filter(
	(version) => context.gpu || !requiresGpu(version.manifest)
);
const skipped = candidates.filter((version) => !runnable.includes(version));

const results: { version: CanaryVersion; error: string | undefined }[] = [];
const pending = [...runnable];
const checkNext = async (): Promise<void> => {
	for (let version = pending.shift(); version; version = pending.shift()) {
		try {
			await checkTemplateVersion(context, version);
			results.push({ version, error: undefined });
		} catch (error) {
			results.push({ version, error: describeError(error) });
		}
	}
};
await Promise.all(
	Array.from({ length: CANARY_CONCURRENT_VERSIONS }, checkNext)
);

console.log(`## Template canary run ${context.runId}`);
for (const { version, error } of results) {
	console.log(
		error === undefined
			? `- passed ${versionLabel(version)}`
			: `- FAILED ${versionLabel(version)}: ${error}`
	);
}
for (const version of skipped) {
	console.log(
		`- skipped ${versionLabel(version)}: it needs a GPU and ${CANARY_ENVIRONMENT.gpu} is not true`
	);
}
for (const version of notServed) {
	console.log(
		`- skipped ${versionLabel(version)}: the API serves ${deployableKeys.get(version.templateId) ?? 'no version'} instead`
	);
}
const failed = results.filter((result) => result.error !== undefined);
if (failed.length > 0) {
	console.log(`${failed.length} of ${results.length} versions failed.`);
	process.exitCode = CANARY_FAILURE_EXIT_CODE;
}
