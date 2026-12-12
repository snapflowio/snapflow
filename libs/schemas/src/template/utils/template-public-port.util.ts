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
import { TEMPLATE_EXPOSURE_PUBLISH } from '../enums/template-exposure-publish.enum.js';
import type { TemplateExposure } from '../schemas/template-exposure.schema.js';
import { isTemplateLayer4Exposure } from './check-template-exposures.util.js';

const adminPorts: readonly number[] = TEMPLATE_ADMIN_PORTS;

export function templatePortBlockMembers(
	exposure: TemplateExposure,
	exposures: readonly TemplateExposure[]
): TemplateExposure[] {
	const group = exposure.portBlock?.group;
	if (group === undefined) return [exposure];
	return exposures.filter((member) => member.portBlock?.group === group);
}

export function templatePortBlockLead(
	exposure: TemplateExposure,
	exposures: readonly TemplateExposure[]
): TemplateExposure {
	return (
		templatePortBlockMembers(exposure, exposures).find(
			(member) => member.portBlock?.offset === 0
		) ?? exposure
	);
}

export function isTemplatePublicPortPinnable(
	exposure: TemplateExposure,
	exposures: readonly TemplateExposure[]
): boolean {
	return (
		isTemplateLayer4Exposure(exposure) &&
		exposure.publish !== TEMPLATE_EXPOSURE_PUBLISH.NEVER &&
		!adminPorts.includes(exposure.port) &&
		templatePortBlockLead(exposure, exposures) === exposure
	);
}

export function templatePublicPortOffset(exposure: TemplateExposure): number {
	return exposure.portBlock?.offset ?? 0;
}
