/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parseEnvFile } from '@snapflow/schemas/service/utils/env-file.util';
import { sha256Hex } from '../../../common/utils/sha256.util';
import {
	ENV_LIMIT_ISSUES,
	ENV_RESOLUTION_LIMITS,
} from '../../constants/env-resolution.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';

const REFERENCE = /\$\{\{((?:(?!\$\{\{).)*?)\}\}/g;
const SCOPED_REFERENCE = /^(project|environment|secret)\.(.*)$/;
const SECRET_SCOPE = 'secret';
const SECRET_PLACEHOLDER = /__SF_SECRET_[0-9a-f]{32}__/g;
const SECRET_PLACEHOLDER_DIGEST_LENGTH = 32;

const ENV_REFERENCE_ISSUES = {
	project: (name: string) =>
		`Invalid project environment variable: project.${name}`,
	environment: (name: string) =>
		`Invalid environment variable: environment.${name}`,
	secret: (name: string) => `Invalid secret reference: secret.${name}`,
	service: (name: string) => `Invalid service environment variable: ${name}`,
	circular: (names: readonly string[]) =>
		`Environment variables refer to each other in a circle: ${names.join(' -> ')}`,
} as const;

type VariableScope = 'project' | 'environment' | 'service';

export type EnvValues = Readonly<Record<string, string>>;

export interface SharedEnvSources {
	project: string;
	environment: string;
}

export interface EnvSources extends SharedEnvSources {
	service: string;
	provided: EnvValues;
}

export interface SealedEnv {
	env: Record<string, string>;
	secrets: Readonly<Record<string, string>>;
}

export type EnvResolution = { value: string } | { issue: string };

type SecretLookup = (name: string) => string | undefined;

export function parseDotenv(content: string): Record<string, string> {
	return Object.fromEntries(parseEnvFile(content));
}

function own(values: EnvValues | undefined, name: string): string | undefined {
	return values && Object.hasOwn(values, name) ? values[name] : undefined;
}

class EnvReferenceResolver {
	private readonly variables: Readonly<
		Record<VariableScope, EnvValues | undefined>
	>;
	private readonly resolved = new Map<string, EnvResolution>();
	private readonly open: string[] = [];
	private totalLength = 0;

	constructor(
		shared: SharedEnvSources,
		private readonly secret: SecretLookup,
		service?: EnvValues,
		private readonly provided?: EnvValues
	) {
		this.variables = {
			project: parseDotenv(shared.project),
			environment: parseDotenv(shared.environment),
			service,
		};
	}

	resolve(text: string): EnvResolution {
		let issue: string | undefined;
		let length = text.length;
		const value = text.replace(REFERENCE, (token, reference: string) => {
			if (issue !== undefined) return token;
			const found = this.reference(token, reference);
			if ('issue' in found) {
				issue = found.issue;
				return token;
			}
			length += found.value.length - token.length;
			if (length > ENV_RESOLUTION_LIMITS.MAXIMUM_VALUE_LENGTH) {
				issue = ENV_LIMIT_ISSUES.tooLong;
				return token;
			}
			return found.value;
		});
		this.totalLength += value.length;
		if (this.totalLength > ENV_RESOLUTION_LIMITS.MAXIMUM_TOTAL_LENGTH) {
			issue ??= ENV_LIMIT_ISSUES.tooLongTogether;
		}
		return issue === undefined ? { value } : { issue };
	}

	variable(scope: VariableScope, name: string): EnvResolution {
		const key = scope === 'service' ? name : `${scope}.${name}`;
		const known = this.resolved.get(key);
		if (known) return known;
		const text = own(this.variables[scope], name);
		if (text === undefined) {
			return { issue: ENV_REFERENCE_ISSUES[scope](name) };
		}
		const repeated = this.open.indexOf(key);
		if (repeated >= 0) {
			return {
				issue: ENV_REFERENCE_ISSUES.circular([
					...this.open.slice(repeated),
					key,
				]),
			};
		}
		if (this.open.length >= ENV_RESOLUTION_LIMITS.MAXIMUM_DEPTH) {
			return { issue: ENV_LIMIT_ISSUES.tooDeep(key) };
		}
		this.open.push(key);
		const resolution = this.resolve(text);
		this.open.pop();
		this.resolved.set(key, resolution);
		return resolution;
	}

	private reference(token: string, reference: string): EnvResolution {
		const scoped = SCOPED_REFERENCE.exec(reference);
		if (scoped) {
			const [, scope, name] = scoped;
			if (scope !== SECRET_SCOPE) {
				return this.variable(scope as VariableScope, name);
			}
			const value = this.secret(name);
			return value === undefined
				? { issue: ENV_REFERENCE_ISSUES.secret(name) }
				: { value };
		}
		if (!this.variables.service) return { value: token };
		const provided = own(this.provided, reference);
		return provided !== undefined &&
			own(this.variables.service, reference) === undefined
			? { value: provided }
			: this.variable('service', reference);
	}
}

function resolvedValue(resolution: EnvResolution): string {
	if ('issue' in resolution) {
		throw SERVICE_ERRORS.envReferenceInvalid(resolution.issue);
	}
	return resolution.value;
}

function inspect(
	{ service: text, provided, ...shared }: EnvSources,
	secret: SecretLookup
): Map<string, EnvResolution> {
	const service = parseDotenv(text);
	const resolver = new EnvReferenceResolver(shared, secret, service, provided);
	return new Map(
		Object.keys(service).map((name) => [
			name,
			resolver.variable('service', name),
		])
	);
}

function collectSecrets(resolve: (secret: SecretLookup) => unknown): string[] {
	const names = new Set<string>();
	resolve((name) => {
		names.add(name);
		return '';
	});
	return [...names];
}

function scopedReferences(
	values: EnvValues
): { scope: string; name: string }[] {
	return Object.values(values).flatMap((value) =>
		[...value.matchAll(REFERENCE)].flatMap(([, reference]) => {
			const scoped = SCOPED_REFERENCE.exec(reference);
			return scoped ? [{ scope: scoped[1], name: scoped[2] }] : [];
		})
	);
}

export function secretReferences(text: string): string[] {
	return [
		...new Set(
			scopedReferences(parseDotenv(text)).flatMap(({ scope, name }) =>
				scope === SECRET_SCOPE ? [name] : []
			)
		),
	];
}

export function usedSecrets(sources: EnvSources): string[] {
	return collectSecrets((secret) => inspect(sources, secret));
}

export function inspectServiceEnv(
	sources: EnvSources,
	secrets: ReadonlyMap<string, string>
): Map<string, EnvResolution> {
	return inspect(sources, (name) => secrets.get(name));
}

export function resolveServiceEnv(
	sources: EnvSources,
	secrets: ReadonlyMap<string, string>
): Record<string, string> {
	return Object.fromEntries(
		[...inspectServiceEnv(sources, secrets)].map(([name, resolution]) => [
			name,
			resolvedValue(resolution),
		])
	);
}

function secretPlaceholder(name: string): string {
	const digest = sha256Hex(name).slice(0, SECRET_PLACEHOLDER_DIGEST_LENGTH);
	return `__SF_SECRET_${digest}__`;
}

export function sealSecretValues(
	sources: EnvSources,
	secrets: ReadonlyMap<string, string>
): SealedEnv {
	resolveServiceEnv(sources, secrets);
	const names = [...secrets.keys()];
	return {
		env: resolveServiceEnv(
			sources,
			new Map(names.map((name) => [name, secretPlaceholder(name)]))
		),
		secrets: Object.fromEntries(
			[...secrets].map(([name, value]) => [secretPlaceholder(name), value])
		),
	};
}

export function assertSecretsFit(
	text: string,
	secrets: SealedEnv['secrets']
): void {
	let length = 0;
	for (const [placeholder] of text.matchAll(SECRET_PLACEHOLDER)) {
		length += secrets[placeholder]?.length ?? 0;
	}
	if (length > ENV_RESOLUTION_LIMITS.MAXIMUM_TOTAL_LENGTH) {
		throw SERVICE_ERRORS.envReferenceInvalid(ENV_LIMIT_ISSUES.tooLongTogether);
	}
}

export function secretPlaceholders(text: string): string[] {
	return [...new Set(text.match(SECRET_PLACEHOLDER) ?? [])];
}

export function referencesEnvironment(values: EnvValues): boolean {
	return scopedReferences(values).some(({ scope }) => scope !== SECRET_SCOPE);
}

export function usedSharedSecrets(
	values: EnvValues,
	shared: SharedEnvSources
): string[] {
	return collectSecrets((secret) => {
		const resolver = new EnvReferenceResolver(shared, secret);
		return Object.values(values).map((value) => resolver.resolve(value));
	});
}

export function resolveSharedReferences(
	values: EnvValues,
	shared: SharedEnvSources,
	secrets: ReadonlyMap<string, string>
): Record<string, string> {
	const resolver = new EnvReferenceResolver(shared, (name) =>
		secrets.get(name)
	);
	return Object.fromEntries(
		Object.entries(values)
			.map(([name, value]): [string, string] => [
				name,
				resolvedValue(resolver.resolve(value)),
			])
			.filter(([name, value]) => value !== values[name])
	);
}
