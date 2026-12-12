/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_AVAILABILITY } from '@snapflow/schemas/template/enums/template-availability.enum';
import { TEMPLATE_EXPOSURE_PROTOCOL } from '@snapflow/schemas/template/enums/template-exposure-protocol.enum';
import { TEMPLATE_EXPOSURE_PUBLISH } from '@snapflow/schemas/template/enums/template-exposure-publish.enum';
import { TEMPLATE_EXPOSURE_VISIBILITY } from '@snapflow/schemas/template/enums/template-exposure-visibility.enum';
import { TEMPLATE_HOST_ADDRESS_ADVERTISING } from '@snapflow/schemas/template/enums/template-host-address-advertising.enum';
import type { TemplateExposure } from '@snapflow/schemas/template/schemas/template-exposure.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import {
	TEMPLATE_UNAVAILABLE_REASON,
	type TemplateUnavailableReason,
} from '../enums/template-unavailable-reason.enum';

export interface TemplateAvailabilityStatus {
	readonly available: boolean;
	readonly reasons: TemplateUnavailableReason[];
}

export interface TemplateAvailabilityInput {
	readonly current: Pick<TemplateManifest, 'presentation'>;
	readonly presented: Pick<TemplateManifest, 'exposures' | 'network'>;
	readonly deployable: boolean;
	readonly publicIngressEnabled: boolean;
}

function isAlwaysPublic(exposure: TemplateExposure): boolean {
	return (
		exposure.publish === TEMPLATE_EXPOSURE_PUBLISH.ALWAYS &&
		(exposure.policy.protocol !== TEMPLATE_EXPOSURE_PROTOCOL.HTTP ||
			exposure.policy.visibility === TEMPLATE_EXPOSURE_VISIBILITY.PUBLIC)
	);
}

export function templateRequiresPublicIngress(
	manifest: Pick<TemplateManifest, 'exposures'>
): boolean {
	return manifest.exposures.some(isAlwaysPublic);
}

export function templateAvailability(
	input: TemplateAvailabilityInput
): TemplateAvailabilityStatus {
	const reasons: TemplateUnavailableReason[] = [];
	if (!input.deployable) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.IMAGE_PREPARING);
	}
	if (
		!input.publicIngressEnabled &&
		templateRequiresPublicIngress(input.presented)
	) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.PUBLIC_INGRESS_DISABLED);
	}
	if (
		input.current.presentation.availability === TEMPLATE_AVAILABILITY.HIDDEN
	) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.HIDDEN);
	}
	if (
		input.presented.network.hostAddressAdvertising ===
		TEMPLATE_HOST_ADDRESS_ADVERTISING.REQUIRES_EDGE_EGRESS
	) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.EDGE_EGRESS_REQUIRED);
	}
	return { available: reasons.length === 0, reasons };
}
