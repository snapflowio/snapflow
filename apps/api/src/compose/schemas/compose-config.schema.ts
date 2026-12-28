/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { COMPOSE_ULIMIT_DEFAULT } from '../constants/compose.constants';

const ESCAPED_DOLLAR = '$$';
const DOLLAR = '$';

const texts = z.array(z.string());
const amount = z.union([z.number(), z.string()]).transform(Number);

const serviceVolumeSchema = z.object({
	type: z.string(),
	source: z.string().optional(),
	target: z.string(),
	read_only: z.boolean().optional(),
	volume: z.object({ subpath: z.string().optional() }).nullish(),
	tmpfs: z.object({ size: amount.optional() }).nullish(),
});

const servicePortSchema = z.object({
	target: z.int(),
	published: z.union([z.string(), z.int()]).optional(),
	protocol: z.string().default('tcp'),
	host_ip: z.string().optional(),
});

const fileReferenceSchema = z.object({
	source: z.string(),
	target: z.string().optional(),
	mode: z.union([z.string(), z.int()]).optional(),
});

const healthCheckSchema = z.object({
	test: texts.optional(),
	interval: z.string().optional(),
	timeout: z.string().optional(),
	retries: z.int().optional(),
	start_period: z.string().optional(),
	start_interval: z.string().optional(),
	disable: z.boolean().optional(),
});

const handledBuildShape = {
	context: z.string(),
	dockerfile: z.string().optional(),
	dockerfile_inline: z.string().optional(),
	args: z.record(z.string(), z.string().nullable()).nullish(),
	secrets: z.array(fileReferenceSchema).nullish(),
	target: z.string().optional(),
	no_cache: z.boolean().optional(),
};

const SILENTLY_IGNORED_BUILD_KEYS = ['labels', 'pull', 'tags'] as const;

const KNOWN_BUILD_KEYS: ReadonlySet<string> = new Set([
	...Object.keys(handledBuildShape),
	...SILENTLY_IGNORED_BUILD_KEYS,
]);

const buildSchema = z.looseObject(handledBuildShape);

const deploySchema = z.object({
	replicas: z.int().optional(),
	resources: z
		.object({
			limits: z.unknown(),
			reservations: z
				.object({ devices: z.array(z.unknown()).nullish() })
				.nullish(),
		})
		.partial()
		.nullish(),
	restart_policy: z
		.object({
			condition: z.string().optional(),
			max_attempts: z.int().optional(),
		})
		.nullish(),
});

const handledServiceShape = {
	image: z.string().optional(),
	build: buildSchema.nullish(),
	command: texts.nullish(),
	entrypoint: texts.nullish(),
	environment: z.record(z.string(), z.string().nullable()).nullish(),
	volumes: z.array(serviceVolumeSchema).nullish(),
	tmpfs: z.union([z.string().transform((path) => [path]), texts]).nullish(),
	ports: z.array(servicePortSchema).nullish(),
	expose: z.array(z.union([z.string(), z.int()])).nullish(),
	configs: z.array(fileReferenceSchema).nullish(),
	secrets: z.array(fileReferenceSchema).nullish(),
	depends_on: z
		.record(
			z.string(),
			z.object({ condition: z.string(), required: z.boolean().default(true) })
		)
		.nullish(),
	healthcheck: healthCheckSchema.nullish(),
	restart: z.string().optional(),
	deploy: deploySchema.nullish(),
	scale: z.int().optional(),
	networks: z
		.record(z.string(), z.object({ aliases: texts.nullish() }).nullish())
		.nullish(),
	network_mode: z.string().optional(),
	links: texts.nullish(),
	extra_hosts: texts.nullish(),
	container_name: z.string().optional(),
	hostname: z.string().optional(),
	user: z.string().optional(),
	working_dir: z.string().optional(),
	cap_add: texts.nullish(),
	cap_drop: texts.nullish(),
	privileged: z.boolean().optional(),
	security_opt: texts.nullish(),
	shm_size: amount.optional(),
	ulimits: z
		.record(
			z.string(),
			z.union([
				z.int().transform((limit) => ({ soft: limit, hard: limit })),
				z.object({
					soft: z.int().default(COMPOSE_ULIMIT_DEFAULT),
					hard: z.int().default(COMPOSE_ULIMIT_DEFAULT),
				}),
			])
		)
		.nullish(),
	sysctls: z.record(z.string(), z.string()).nullish(),
	stop_grace_period: z.string().optional(),
	stop_signal: z.string().optional(),
	init: z.boolean().optional(),
	tty: z.boolean().optional(),
	stdin_open: z.boolean().optional(),
	devices: z.array(z.unknown()).nullish(),
	gpus: z.array(z.unknown()).nullish(),
	pid: z.string().optional(),
	pull_policy: z.string().optional(),
};

const SILENTLY_IGNORED_KEYS = [
	'annotations',
	'attach',
	'labels',
	'logging',
	'platform',
	'profiles',
] as const;

const KNOWN_SERVICE_KEYS: ReadonlySet<string> = new Set([
	...Object.keys(handledServiceShape),
	...SILENTLY_IGNORED_KEYS,
]);

const serviceSchema = z.looseObject(handledServiceShape);

const fileSourceSchema = z.object({
	file: z.string().optional(),
	content: z.string().optional(),
	environment: z.string().optional(),
	external: z.boolean().optional(),
});

export const composeConfigSchema = z.object({
	name: z.string().optional(),
	services: z.record(z.string(), serviceSchema).default({}),
	volumes: z
		.record(
			z.string(),
			z
				.object({
					external: z.boolean().optional(),
					driver: z.string().optional(),
					driver_opts: z.record(z.string(), z.unknown()).nullish(),
				})
				.nullish()
		)
		.nullish(),
	configs: z.record(z.string(), fileSourceSchema).nullish(),
	secrets: z.record(z.string(), fileSourceSchema).nullish(),
});

export type ComposeConfig = z.output<typeof composeConfigSchema>;
export type ComposeServiceConfig = ComposeConfig['services'][string];
export type ComposeBuild = NonNullable<ComposeServiceConfig['build']>;
export type ComposeFileSource = z.output<typeof fileSourceSchema>;
export type ComposeFileReference = z.output<typeof fileReferenceSchema>;
export type ComposeServiceVolume = z.output<typeof serviceVolumeSchema>;

export function parseComposeConfig(config: string): unknown {
	return JSON.parse(config, (_key, value: unknown) =>
		typeof value === 'string'
			? value.replaceAll(ESCAPED_DOLLAR, () => DOLLAR)
			: value
	);
}

export function ignoredServiceKeys(service: ComposeServiceConfig): string[] {
	return Object.keys(service).filter((key) => !KNOWN_SERVICE_KEYS.has(key));
}

export function ignoredBuildKeys({ build }: ComposeServiceConfig): string[] {
	return Object.keys(build ?? {})
		.filter((key) => !KNOWN_BUILD_KEYS.has(key))
		.map((key) => `build.${key}`);
}
