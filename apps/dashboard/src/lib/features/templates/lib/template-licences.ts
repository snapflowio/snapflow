/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Template,
	TemplateLicence,
	TemplateLicenceAcceptance,
	TemplateLicenceAcceptanceRequest,
} from '@snapflow/api-client';

export type RequiredTemplateLicence = TemplateLicence & {
	acceptance: Extract<TemplateLicenceAcceptance, { required: true }>;
};

function isRequiredLicence(
	licence: TemplateLicence
): licence is RequiredTemplateLicence {
	return licence.acceptance.required;
}

export function requiredTemplateLicences(
	template: Template
): RequiredTemplateLicence[] {
	return template.licences.filter(isRequiredLicence);
}

export function optionalTemplateLicences(
	template: Template
): TemplateLicence[] {
	return template.licences.filter((licence) => !isRequiredLicence(licence));
}

export function templateLicenceAcceptances(
	template: Template
): TemplateLicenceAcceptanceRequest[] {
	return requiredTemplateLicences(template).map((licence) => ({
		id: licence.id,
		revision: licence.acceptance.revision,
	}));
}
