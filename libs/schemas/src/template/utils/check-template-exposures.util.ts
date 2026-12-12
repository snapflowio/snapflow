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

import { TEMPLATE_ADMIN_PORTS } from '../constants/template.constants.js';
import {
	TEMPLATE_EXPOSURE_PROTOCOL,
	type TemplateExposureProtocol,
} from '../enums/template-exposure-protocol.enum.js';
import { TEMPLATE_EXPOSURE_PUBLISH } from '../enums/template-exposure-publish.enum.js';
import { TEMPLATE_EXTERNAL_PROBE_KIND } from '../enums/template-external-probe-kind.enum.js';
import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import type { TemplateExposure } from '../schemas/template-exposure.schema.js';
import type { TemplateManifestFields } from '../schemas/template-manifest-fields.schema.js';
import type { TemplateExternalProbe } from '../schemas/template-workload.schema.js';
import { templateInputsByName } from './template-input.util.js';
import {
	reportDuplicates,
	type TemplateIssueReporter,
} from './template-issue.util.js';

type ExposureManifest = Pick<
	TemplateManifestFields,
	'exposures' | 'inputs' | 'externalProbe'
>;

const adminPorts: readonly number[] = TEMPLATE_ADMIN_PORTS;

const EXTERNAL_PROBE_PROTOCOLS: Readonly<
	Record<
		Exclude<
			TemplateExternalProbe['kind'],
			typeof TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE
		>,
		readonly TemplateExposureProtocol[]
	>
> = {
	[TEMPLATE_EXTERNAL_PROBE_KIND.TCP_CONNECT]: [TEMPLATE_EXPOSURE_PROTOCOL.TCP],
	[TEMPLATE_EXTERNAL_PROBE_KIND.HTTP]: [
		TEMPLATE_EXPOSURE_PROTOCOL.HTTP,
		TEMPLATE_EXPOSURE_PROTOCOL.TCP,
	],
};

export function isTemplateLayer4Exposure(exposure: TemplateExposure): boolean {
	return exposure.policy.protocol !== TEMPLATE_EXPOSURE_PROTOCOL.HTTP;
}

function checkPublishRule(
	manifest: ExposureManifest,
	exposure: TemplateExposure,
	index: number,
	report: TemplateIssueReporter
): void {
	const { publish } = exposure;
	if (typeof publish === 'object') {
		const input = templateInputsByName(manifest.inputs).get(publish.input);
		if (input?.kind !== TEMPLATE_INPUT_KIND.BOOLEAN) {
			report(
				['exposures', index, 'publish', 'input'],
				`Publishing must follow a boolean input; "${publish.input}" is not one`
			);
		}
	}
	if (
		adminPorts.includes(exposure.port) &&
		publish !== TEMPLATE_EXPOSURE_PUBLISH.NEVER
	) {
		report(
			['exposures', index, 'publish'],
			`Port ${exposure.port} is an admin port and must never be published`
		);
	}
	if (exposure.primary && publish === TEMPLATE_EXPOSURE_PUBLISH.NEVER) {
		report(
			['exposures', index, 'primary'],
			'The primary exposure must be publishable'
		);
	}
}

function checkExposureFlags(
	exposure: TemplateExposure,
	index: number,
	report: TemplateIssueReporter
): void {
	const layer4 = isTemplateLayer4Exposure(exposure);
	if (exposure.reservePort && !layer4) {
		report(
			['exposures', index, 'reservePort'],
			'Only TCP and UDP exposures reserve a public port'
		);
	}
	if (exposure.portBlock !== undefined && !exposure.reservePort) {
		report(['exposures', index, 'portBlock'], 'A port block needs reservePort');
	}
	if (exposure.firstRunClaim && layer4) {
		report(
			['exposures', index, 'firstRunClaim'],
			'Only HTTP exposures support a first-run claim'
		);
	}
}

function checkPortBlocks(
	exposures: readonly TemplateExposure[],
	report: TemplateIssueReporter
): void {
	const groups = new Map<
		string,
		{ exposure: TemplateExposure; index: number }[]
	>();
	exposures.forEach((exposure, index) => {
		if (exposure.portBlock === undefined) return;
		const members = groups.get(exposure.portBlock.group) ?? [];
		members.push({ exposure, index });
		groups.set(exposure.portBlock.group, members);
	});
	for (const [group, members] of groups) {
		const offsets = members.map(
			({ exposure }) => exposure.portBlock?.offset ?? 0
		);
		if (!offsets.includes(0)) {
			report(
				['exposures', members[0]?.index ?? 0, 'portBlock'],
				`Port block "${group}" needs a member at offset 0`
			);
		}
		reportDuplicates(
			members,
			({ exposure }) =>
				`${exposure.policy.protocol}/${exposure.portBlock?.offset}`,
			(member) => [
				'exposures',
				members[member]?.index ?? 0,
				'portBlock',
				'offset',
			],
			report,
			`offset in port block "${group}"`
		);
		const basePorts = new Set(
			members.map(
				({ exposure }) => exposure.port - (exposure.portBlock?.offset ?? 0)
			)
		);
		if (basePorts.size > 1) {
			report(
				['exposures', members[0]?.index ?? 0, 'portBlock'],
				`Port block "${group}" members must sit at their offset from one base port`
			);
		}
	}
}

function checkExternalProbe(
	manifest: ExposureManifest,
	report: TemplateIssueReporter
): void {
	const probe: TemplateExternalProbe = manifest.externalProbe;
	if (probe.kind === TEMPLATE_EXTERNAL_PROBE_KIND.ROUTE_ACTIVE) return;
	const exposure = manifest.exposures.find(
		(candidate) => candidate.name === probe.exposure
	);
	if (exposure === undefined) {
		report(
			['externalProbe', 'exposure'],
			`Unknown exposure "${probe.exposure}"`
		);
		return;
	}
	const protocols = EXTERNAL_PROBE_PROTOCOLS[probe.kind];
	if (!protocols.includes(exposure.policy.protocol)) {
		report(
			['externalProbe', 'exposure'],
			`A ${probe.kind} probe needs a ${protocols.join(' or ')} exposure`
		);
	}
	if (exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.NEVER) {
		report(
			['externalProbe', 'exposure'],
			'The external probe needs a publishable exposure'
		);
	}
}

export function checkTemplateExposures(
	manifest: ExposureManifest,
	report: TemplateIssueReporter
): void {
	const { exposures } = manifest;
	reportDuplicates(
		exposures,
		(exposure) => exposure.name,
		(index) => ['exposures', index, 'name'],
		report,
		'exposure'
	);
	reportDuplicates(
		exposures,
		(exposure) => `${exposure.policy.protocol}/${exposure.port}`,
		(index) => ['exposures', index, 'port'],
		report,
		'exposure port'
	);
	const primaries = exposures.filter((exposure) => exposure.primary).length;
	if (exposures.length > 0 && primaries !== 1) {
		report(['exposures'], 'Exactly one exposure must be primary');
	}
	exposures.forEach((exposure, index) => {
		checkPublishRule(manifest, exposure, index, report);
		checkExposureFlags(exposure, index, report);
	});
	checkPortBlocks(exposures, report);
	checkExternalProbe(manifest, report);
}
