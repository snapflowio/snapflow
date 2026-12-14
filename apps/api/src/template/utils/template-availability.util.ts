/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_AVAILABILITY } from '@snapflow/schemas/template/enums/template-availability.enum';
import { TEMPLATE_HOST_ADDRESS_ADVERTISING } from '@snapflow/schemas/template/enums/template-host-address-advertising.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import {
	TEMPLATE_UNAVAILABLE_REASON,
	type TemplateUnavailableReason,
} from '../enums/template-unavailable-reason.enum';

export interface TemplateAvailabilityStatus {
	readonly available: boolean;
	readonly reasons: TemplateUnavailableReason[];
}

export function templateAvailability(
	manifest: Pick<TemplateManifest, 'presentation' | 'network'>
): TemplateAvailabilityStatus {
	const reasons: TemplateUnavailableReason[] = [];
	if (manifest.presentation.availability === TEMPLATE_AVAILABILITY.HIDDEN) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.HIDDEN);
	}
	if (
		manifest.network.hostAddressAdvertising ===
		TEMPLATE_HOST_ADDRESS_ADVERTISING.REQUIRES_EDGE_EGRESS
	) {
		reasons.push(TEMPLATE_UNAVAILABLE_REASON.EDGE_EGRESS_REQUIRED);
	}
	return { available: reasons.length === 0, reasons };
}
