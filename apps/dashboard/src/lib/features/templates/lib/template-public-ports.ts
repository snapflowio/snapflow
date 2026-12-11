/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type NetworkPortRange,
	type Template,
	TemplateExposureProtocol,
	TemplateExposurePublish,
	type TemplateExposureSummary,
	type TemplateInputValues,
	type TemplatePublicPorts,
} from '@snapflow/api-client';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import { parseWholeNumber } from '#lib/utils/format.ts';

const RANGE_SEPARATOR = '-';
const LIST_SEPARATOR = ', ';
const PROTOCOL_SEPARATOR = ' and ';
const HINT_SEPARATOR = ' ';

export type TemplatePublicPortValues = Record<string, string>;

type PortTemplate = Pick<Template, 'exposures' | 'publicPortRanges'>;

export interface TemplatePublicPortTarget {
	readonly exposure: TemplateExposureSummary;
	readonly followers: readonly TemplateExposureSummary[];
	readonly protocols: readonly TemplateExposureProtocol[];
}

export interface TemplatePublicPortIssue {
	readonly exposure: string;
	readonly message: string;
}

function isPublished(
	exposure: Pick<TemplateExposureSummary, 'publish'>,
	inputs: TemplateInputValues
): boolean {
	const { publish } = exposure;
	if (publish === TemplateExposurePublish.Always) return true;
	if (publish === TemplateExposurePublish.Never) return false;
	return inputs[publish.input] === true;
}

function protocolRanges(
	template: PortTemplate,
	protocol: TemplateExposureProtocol
): readonly NetworkPortRange[] {
	return protocol === TemplateExposureProtocol.Http
		? []
		: template.publicPortRanges[protocol];
}

function rangeText(ranges: readonly NetworkPortRange[]): string {
	return ranges
		.map(({ from, to }) =>
			from === to ? `${from}` : `${from}${RANGE_SEPARATOR}${to}`
		)
		.join(LIST_SEPARATOR);
}

export function templatePublicPortTargets(
	template: PortTemplate,
	inputs: TemplateInputValues
): TemplatePublicPortTarget[] {
	return template.exposures
		.filter((exposure) => exposure.pinnable && isPublished(exposure, inputs))
		.map((exposure) => {
			const followers = template.exposures.filter(
				(candidate) => candidate.follows === exposure.name
			);
			return {
				exposure,
				followers,
				protocols: [
					...new Set([exposure, ...followers].map(({ protocol }) => protocol)),
				],
			};
		});
}

export function templatePublicPortHint(
	template: PortTemplate,
	target: TemplatePublicPortTarget
): string {
	const protocols = target.protocols
		.map((protocol) => protocol.toUpperCase())
		.join(PROTOCOL_SEPARATOR);
	const ranges = [
		...new Set(
			target.protocols.map((protocol) =>
				rangeText(protocolRanges(template, protocol))
			)
		),
	].join(LIST_SEPARATOR);
	const followers = target.followers.map(({ label }) => `${label} follows it.`);
	return [
		`${protocols}. Leave empty for an assigned port, or pick a free reserved port from ${ranges}.`,
		...followers,
	].join(HINT_SEPARATOR);
}

export function defaultTemplatePublicPortValues(
	template: Pick<Template, 'exposures'>,
	publicPorts: TemplatePublicPorts = {}
): TemplatePublicPortValues {
	return Object.fromEntries(
		template.exposures
			.filter(({ pinnable }) => pinnable)
			.map(({ name }) => {
				const port = publicPorts[name];
				return [name, port === undefined ? '' : String(port)];
			})
	);
}

export function toTemplatePublicPorts(
	template: PortTemplate,
	values: TemplatePublicPortValues,
	inputs: TemplateInputValues
): TemplatePublicPorts {
	return Object.fromEntries(
		templatePublicPortTargets(template, inputs).flatMap(({ exposure }) => {
			const text = values[exposure.name]?.trim() ?? '';
			return text === '' ? [] : [[exposure.name, Number(text)]];
		})
	);
}

export function templatePublicPortIssues(
	template: PortTemplate,
	values: TemplatePublicPortValues,
	inputs: TemplateInputValues
): TemplatePublicPortIssue[] {
	const issues: TemplatePublicPortIssue[] = [];
	const chosen = new Set<string>();
	for (const target of templatePublicPortTargets(template, inputs)) {
		const name = target.exposure.name;
		const text = values[name]?.trim() ?? '';
		if (text === '') continue;
		const port = parseWholeNumber(
			text,
			NETWORKING_INPUT_LIMITS.minimumPort,
			NETWORKING_INPUT_LIMITS.maximumPort
		);
		const outside = target.protocols.find(
			(protocol) =>
				port === null ||
				!protocolRanges(template, protocol).some(
					({ from, to }) => port >= from && port <= to
				)
		);
		if (port === null || outside !== undefined) {
			issues.push({
				exposure: name,
				message: `Use a reserved port from ${rangeText(protocolRanges(template, outside ?? TemplateExposureProtocol.Tcp))}`,
			});
			continue;
		}
		const keys = target.protocols.map((protocol) => `${protocol}/${port}`);
		if (keys.some((key) => chosen.has(key))) {
			issues.push({
				exposure: name,
				message: 'Another port above already uses this number',
			});
		}
		for (const key of keys) chosen.add(key);
	}
	return issues;
}
