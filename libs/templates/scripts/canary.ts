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
import { parseArgs } from 'node:util';
import { adminListTemplates } from '@snapflow/api-client';
import { createClient } from '@snapflow/api-client/client';
import { templateManifestSchema } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { Snapflow } from '@snapflow/sdk';
import * as z from 'zod';
import {
	CANARY_CONCURRENT_VERSIONS,
	CANARY_ENVIRONMENT,
	CANARY_FAILURE_EXIT_CODE,
	CANARY_SOURCE_HEADER,
} from './canary/canary.constants.js';
import type { CanaryContext, CanaryVersion } from './canary/canary.types.js';
import { requiresGpu } from './canary/canary-inputs.js';
import { verifyTemplateVersion } from './canary/canary-run.js';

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

const { values: options, positionals: templateIds } = parseArgs({
	options: { all: { type: 'boolean', default: false } },
	allowPositionals: true,
});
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

const { data: templates } = await adminListTemplates({ client });
const selected = templates.filter(
	(template) => templateIds.length === 0 || templateIds.includes(template.id)
);
const candidates: CanaryVersion[] = selected.flatMap((template) =>
	template.versions
		.filter(
			(version) =>
				version.current && (options.all || version.verifiedAt === null)
		)
		.map((version) => ({
			templateId: template.id,
			versionKey: version.versionKey,
			snapshotName: version.snapshotName,
			snapshotState: version.snapshotState,
			manifest: templateManifestSchema.parse(version.manifest),
		}))
);
const runnable = candidates.filter(
	(version) => context.gpu || !requiresGpu(version.manifest)
);
const skipped = candidates.filter((version) => !runnable.includes(version));

if (candidates.length === 0) {
	console.log(
		options.all
			? 'No template versions to verify'
			: 'Every template version is verified'
	);
} else {
	const results: { version: CanaryVersion; error: string | undefined }[] = [];
	const pending = [...runnable];
	const verifyNext = async (): Promise<void> => {
		for (let version = pending.shift(); version; version = pending.shift()) {
			try {
				await verifyTemplateVersion(context, version);
				results.push({ version, error: undefined });
			} catch (error) {
				results.push({ version, error: describeError(error) });
			}
		}
	};
	await Promise.all(
		Array.from({ length: CANARY_CONCURRENT_VERSIONS }, verifyNext)
	);
	const failed = results.filter((result) => result.error !== undefined);
	console.log(`## Template canary run ${context.runId}`);
	for (const { version, error } of results) {
		console.log(
			error === undefined
				? `- verified ${versionLabel(version)}`
				: `- FAILED ${versionLabel(version)}: ${error}`
		);
	}
	for (const version of skipped) {
		console.log(
			`- skipped ${versionLabel(version)}: it needs a GPU and ${CANARY_ENVIRONMENT.gpu} is not true`
		);
	}
	if (failed.length > 0) {
		console.log(
			`${failed.length} of ${results.length} versions failed; they stay undeployable and the previous verified versions keep serving new deployments.`
		);
		process.exitCode = CANARY_FAILURE_EXIT_CODE;
	}
}
