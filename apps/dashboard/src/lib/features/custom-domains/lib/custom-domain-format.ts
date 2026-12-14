/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CustomDomainState } from '@snapflow/api-client';
import { MINIMUM_HOSTNAME_LENGTH } from '@snapflow/schemas/custom-domain/constants/custom-domain.constants';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import * as z from 'zod';
import type { SandboxCustomDomain } from '#lib/api/sandboxes/custom-domains.ts';
import type { StatusBadge } from '#lib/components/ui/status-badge.ts';
import { formatDateTime } from '#lib/utils/format.ts';

const SUMMARY_SEPARATOR = ' · ';

export const CUSTOM_DOMAIN_STATE_BADGE = {
	[CustomDomainState.Pending]: { label: 'Waiting for DNS', variant: 'warning' },
	[CustomDomainState.Validating]: { label: 'Verifying', variant: 'neutral' },
	[CustomDomainState.Active]: { label: 'Active', variant: 'success' },
	[CustomDomainState.Failed]: { label: 'Failed', variant: 'error' },
	[CustomDomainState.Deleting]: { label: 'Removing', variant: 'neutral' },
} as const satisfies Record<CustomDomainState, StatusBadge>;

const hostnameSchema = z
	.string()
	.trim()
	.min(MINIMUM_HOSTNAME_LENGTH, 'Enter a hostname such as app.example.com');

export const addCustomDomainSchema = z.object({
	exposureId: z.string(),
	port: z.string().refine((value) => {
		const port = Number(value);
		return (
			Number.isInteger(port) &&
			port >= NETWORKING_INPUT_LIMITS.minimumPort &&
			port <= NETWORKING_INPUT_LIMITS.maximumPort
		);
	}, `Port must be between ${NETWORKING_INPUT_LIMITS.minimumPort} and ${NETWORKING_INPUT_LIMITS.maximumPort}`),
	hostname: hostnameSchema,
});

export const addExposureCustomDomainSchema = z.object({
	exposureId: z.string().min(1, 'Choose what the domain serves'),
	port: z.string(),
	hostname: hostnameSchema,
});

export function customDomainSummary(
	domain: SandboxCustomDomain,
	target = `Port ${domain.port}`
): string {
	const parts = [target];
	if (domain.verificationExpiresAt) {
		parts.push(`Verify by ${formatDateTime(domain.verificationExpiresAt)}`);
	}
	if (domain.lastError) parts.push(domain.lastError);
	return parts.join(SUMMARY_SEPARATOR);
}

export function needsDnsRecords(domain: SandboxCustomDomain): boolean {
	return (
		domain.state === CustomDomainState.Pending ||
		domain.state === CustomDomainState.Validating ||
		domain.state === CustomDomainState.Failed
	);
}
