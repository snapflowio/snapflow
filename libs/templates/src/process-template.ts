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

import { posix } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { Blueprint } from './catalog';
import { flattenDerivedHosts } from './derived-hosts';
import {
	generateBase64,
	generateEmail,
	generateHash,
	generateHex,
	generatePassword,
	generateRandomPort,
	generateTimestampMilliseconds,
	generateTimestampSeconds,
	generateUsername,
	generateUuid,
	signJwt,
} from './generators';
import {
	COMPOSE_INTERPOLATION_PATTERN,
	HELPER_DEFAULTS,
	JWT_DEFAULTS,
	PLACEHOLDER,
} from './template.constants';
import type {
	TemplateDomain,
	TemplateMount,
	TemplateToml,
} from './template.schemas';
import { TemplateError } from './template-error';

export interface ProcessTemplateOptions {
	generateDomain: () => string | Promise<string>;
}

export interface JwtSecret {
	token: string;
	secret: string;
}

export interface ProcessedTemplate {
	compose: string;
	envs: string[];
	mounts: TemplateMount[];
	domains: Array<TemplateDomain & { host: string }>;
	jwtSecrets: JwtSecret[];
}

const PLACEHOLDER_SCOPE = {
	STRICT: 'strict',
	ENV: 'env',
	FILE: 'file',
} as const;

type PlaceholderScope =
	(typeof PLACEHOLDER_SCOPE)[keyof typeof PLACEHOLDER_SCOPE];

type EnvConfig = TemplateToml['config']['env'];

interface Helper {
	accepts: (parameters: string[]) => boolean;
	generate: (
		parameters: string[],
		argument: string | undefined
	) => Promise<string> | string;
}

const isBare = (parameters: string[]) => parameters.length === 0;
const hasOptionalLength = (parameters: string[]) => parameters.length <= 1;
const acceptsAny = () => true;

const PARAMETER_SEPARATOR = ':';
const ENV_ASSIGNMENT = '=';
const PARENT_SEGMENT = '..';
const DIGITS_PATTERN = /^\d+$/;

function parseLength(parameter: string | undefined, fallback: number): number {
	if (parameter === undefined || parameter === '') return fallback;
	if (!DIGITS_PATTERN.test(parameter)) {
		throw new TemplateError(`Invalid helper length "${parameter}"`);
	}
	return Number(parameter);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function envKeys(env: EnvConfig): Set<string> {
	const tables = Array.isArray(env) ? env : [env];
	return new Set(
		tables.flatMap((entry) =>
			typeof entry === 'string'
				? [entry.split(ENV_ASSIGNMENT, 1)[0]?.trim() ?? '']
				: Object.keys(entry)
		)
	);
}

function composeServices(compose: string): Set<string> {
	const document: unknown = parseYaml(compose);
	const { services } = isPlainObject(document) ? document : {};
	if (!isPlainObject(services) || Object.keys(services).length === 0) {
		throw new TemplateError('The compose file defines no services');
	}
	return new Set(Object.keys(services));
}

function assertMountPath(filePath: string): void {
	const segments = filePath.split(/[/\\]/);
	if (
		filePath.trim() === '' ||
		posix.isAbsolute(filePath) ||
		filePath.includes('\\') ||
		segments.includes(PARENT_SEGMENT)
	) {
		throw new TemplateError(`Invalid mount path "${filePath}"`);
	}
}

function* placeholders(value: string) {
	let index = value.indexOf(PLACEHOLDER.OPEN);
	while (index !== -1) {
		const nameStart = index + PLACEHOLDER.OPEN.length;
		const nameEnd = value.indexOf(PLACEHOLDER.CLOSE, nameStart);
		if (nameEnd === -1) return;
		const end = nameEnd + PLACEHOLDER.CLOSE.length;
		if (nameEnd > nameStart) {
			yield {
				name: value.slice(nameStart, nameEnd),
				literal: value.slice(index, end),
				index,
			};
		}
		index = value.indexOf(PLACEHOLDER.OPEN, end);
	}
}

class TemplateProcessor {
	readonly jwtSecrets: JwtSecret[] = [];
	private readonly resolved = new Map<string, string>();
	private readonly resolving = new Set<string>();
	private readonly helpers = new Map<string, Helper>([
		[
			'domain',
			{ accepts: isBare, generate: () => this.options.generateDomain() },
		],
		[
			'password',
			{
				accepts: hasOptionalLength,
				generate: ([length]) =>
					generatePassword(
						parseLength(length, HELPER_DEFAULTS.PASSWORD_LENGTH)
					),
			},
		],
		[
			'base64',
			{
				accepts: hasOptionalLength,
				generate: ([length]) =>
					generateBase64(parseLength(length, HELPER_DEFAULTS.BASE64_BYTES)),
			},
		],
		[
			'hash',
			{
				accepts: hasOptionalLength,
				generate: ([length]) =>
					generateHash(parseLength(length, HELPER_DEFAULTS.HASH_LENGTH)),
			},
		],
		['uuid', { accepts: isBare, generate: generateUuid }],
		[
			'timestamp',
			{ accepts: isBare, generate: () => generateTimestampMilliseconds() },
		],
		[
			'timestampms',
			{
				accepts: acceptsAny,
				generate: (_, date) => generateTimestampMilliseconds(date),
			},
		],
		[
			'timestamps',
			{
				accepts: acceptsAny,
				generate: (_, date) => generateTimestampSeconds(date),
			},
		],
		['randomPort', { accepts: isBare, generate: generateRandomPort }],
		['username', { accepts: isBare, generate: generateUsername }],
		['email', { accepts: isBare, generate: generateEmail }],
		[
			'jwt',
			{ accepts: acceptsAny, generate: (parameters) => this.jwt(parameters) },
		],
	]);

	constructor(
		private readonly template: TemplateToml,
		private readonly options: ProcessTemplateOptions,
		private readonly envKeys: ReadonlySet<string>
	) {}

	async resolveVariables(): Promise<void> {
		for (const name of Object.keys(this.template.variables)) {
			await this.variable(name);
		}
	}

	async expand(value: string, scope: PlaceholderScope): Promise<string> {
		let result = '';
		let cursor = 0;
		for (const { name, literal, index } of placeholders(value)) {
			result += value.slice(cursor, index);
			result += await this.placeholder(name, literal, scope);
			cursor = index + literal.length;
		}
		return result + value.slice(cursor);
	}

	private hasVariable(name: string): boolean {
		return Object.hasOwn(this.template.variables, name);
	}

	private async variable(name: string): Promise<string> {
		const cached = this.resolved.get(name);
		if (cached !== undefined) return cached;
		if (this.resolving.has(name)) {
			throw new TemplateError(`Variable "${name}" references itself`);
		}
		this.resolving.add(name);
		const value = await this.expand(
			this.template.variables[name] ?? '',
			PLACEHOLDER_SCOPE.STRICT
		);
		this.resolving.delete(name);
		this.resolved.set(name, value);
		return value;
	}

	private async placeholder(
		name: string,
		literal: string,
		scope: PlaceholderScope
	): Promise<string> {
		const generated = await this.helper(name);
		if (generated !== undefined) return generated;
		if (this.hasVariable(name)) return this.variable(name);
		if (scope === PLACEHOLDER_SCOPE.FILE) return literal;
		if (
			scope === PLACEHOLDER_SCOPE.ENV &&
			(this.envKeys.has(name) || COMPOSE_INTERPOLATION_PATTERN.test(name))
		) {
			return literal;
		}
		throw new TemplateError(`Unknown variable ${literal}`);
	}

	private helper(name: string): Promise<string> | string | undefined {
		const [helperName = '', ...parameters] = name.split(PARAMETER_SEPARATOR);
		const helper = this.helpers.get(helperName);
		if (!helper?.accepts(parameters)) return undefined;
		const argument = name.slice(helperName.length + PARAMETER_SEPARATOR.length);
		return helper.generate(parameters, argument || undefined);
	}

	private async reference(name: string): Promise<string> {
		const value = this.hasVariable(name) ? await this.variable(name) : '';
		return value || name;
	}

	private async jwtPayload(
		reference: string | undefined
	): Promise<Record<string, unknown> | undefined> {
		if (!reference) return undefined;
		const text = (await this.reference(reference)).trim();
		if (!(text.startsWith('{') && text.endsWith('}'))) return undefined;
		let payload: unknown;
		try {
			payload = JSON.parse(text);
		} catch (error) {
			throw new TemplateError(`Invalid JWT payload in "${reference}"`, {
				cause: error,
			});
		}
		return isPlainObject(payload) ? payload : undefined;
	}

	private async jwt(parameters: string[]): Promise<string> {
		const [secretReference, payloadReference] = parameters;
		if (
			parameters.length === 1 &&
			secretReference &&
			JWT_DEFAULTS.LENGTH_PATTERN.test(secretReference)
		) {
			return generateHex(Number(secretReference));
		}
		const payload = await this.jwtPayload(payloadReference);
		if (secretReference) {
			return signJwt(await this.reference(secretReference), payload);
		}
		const secret = generateHex(HELPER_DEFAULTS.JWT_SECRET_BYTES);
		const token = await signJwt(secret, payload);
		this.jwtSecrets.push({ token, secret });
		return token;
	}
}

async function processEnv(
	processor: TemplateProcessor,
	env: EnvConfig
): Promise<string[]> {
	const expandTable = (table: Record<string, string | number | boolean>) =>
		Promise.all(
			Object.entries(table).map(async ([key, value]) =>
				typeof value === 'string'
					? `${key}${ENV_ASSIGNMENT}${await processor.expand(value, PLACEHOLDER_SCOPE.ENV)}`
					: `${key}${ENV_ASSIGNMENT}${String(value)}`
			)
		);
	if (!Array.isArray(env)) return expandTable(env);
	const lines: string[] = [];
	for (const entry of env) {
		if (typeof entry === 'string') {
			lines.push(await processor.expand(entry, PLACEHOLDER_SCOPE.ENV));
		} else {
			lines.push(...(await expandTable(entry)));
		}
	}
	return lines;
}

export async function processTemplate(
	blueprint: Pick<Blueprint, 'compose' | 'template'>,
	options: ProcessTemplateOptions
): Promise<ProcessedTemplate> {
	const { compose, template } = blueprint;
	const services = composeServices(compose);
	const generatedHosts: string[] = [];
	const generateDomain = async () => {
		const host = await options.generateDomain();
		generatedHosts.push(host);
		return host;
	};
	const processor = new TemplateProcessor(
		template,
		{ generateDomain },
		envKeys(template.config.env)
	);
	await processor.resolveVariables();

	const domains: ProcessedTemplate['domains'] = [];
	for (const domain of template.config.domains) {
		if (!services.has(domain.serviceName)) {
			throw new TemplateError(
				`Domain service "${domain.serviceName}" is not a compose service`
			);
		}
		const host = domain.host
			? await processor.expand(domain.host, PLACEHOLDER_SCOPE.STRICT)
			: await generateDomain();
		domains.push({ ...domain, host });
	}

	const envs = await processEnv(processor, template.config.env);

	const mounts: TemplateMount[] = [];
	for (const mount of template.config.mounts) {
		const filePath = await processor.expand(
			mount.filePath,
			PLACEHOLDER_SCOPE.STRICT
		);
		assertMountPath(filePath);
		mounts.push({
			filePath,
			content: await processor.expand(mount.content, PLACEHOLDER_SCOPE.FILE),
		});
	}

	const flattened = await flattenDerivedHosts(
		{
			envs,
			contents: mounts.map(({ content }) => content),
			hosts: domains.map(({ host }) => host),
		},
		generatedHosts,
		options.generateDomain
	);
	return {
		compose,
		envs: flattened.envs,
		mounts: mounts.map((mount, index) => ({
			...mount,
			content: flattened.contents[index] ?? mount.content,
		})),
		domains: domains.map((domain, index) => ({
			...domain,
			host: flattened.hosts[index] ?? domain.host,
		})),
		jwtSecrets: processor.jwtSecrets,
	};
}
