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

import { z } from 'zod';
import {
	BLUEPRINT_ID_PATTERN,
	LOGO_FILE_PATTERN,
	NETWORK_PORT_RANGE,
} from './template.constants';

export const blueprintMetaSchema = z.strictObject({
	id: z.string().regex(BLUEPRINT_ID_PATTERN),
	name: z.string().min(1),
	version: z.string(),
	description: z.string(),
	logo: z.string().regex(LOGO_FILE_PATTERN),
	logoDark: z.string().regex(LOGO_FILE_PATTERN).optional(),
	links: z
		.object({ github: z.string(), website: z.string(), docs: z.string() })
		.catchall(z.string()),
	tags: z.array(z.string().min(1)).min(1),
	license: z.string().optional(),
});

const envScalarSchema = z.union([z.string(), z.number(), z.boolean()]);

const envTableSchema = z.record(z.string(), envScalarSchema);

export const templateDomainSchema = z.strictObject({
	serviceName: z.string().min(1),
	port: z
		.number()
		.int()
		.min(NETWORK_PORT_RANGE.MIN)
		.max(NETWORK_PORT_RANGE.MAX),
	host: z.string().optional(),
	path: z.string().optional(),
	stripPath: z.boolean().optional(),
});

export const templateMountSchema = z.strictObject({
	filePath: z.string(),
	content: z.string(),
});

export const templateTomlSchema = z.strictObject({
	variables: z.record(z.string(), z.string()).default({}),
	config: z.strictObject({
		domains: z.array(templateDomainSchema).default([]),
		env: z
			.union([envTableSchema, z.array(z.union([z.string(), envTableSchema]))])
			.default([]),
		mounts: z.array(templateMountSchema).default([]),
	}),
});

export type BlueprintMeta = z.infer<typeof blueprintMetaSchema>;
export type TemplateToml = z.infer<typeof templateTomlSchema>;
export type TemplateDomain = z.infer<typeof templateDomainSchema>;
export type TemplateMount = z.infer<typeof templateMountSchema>;
