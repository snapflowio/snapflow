/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Exposure,
	ExposureObservedState,
	ExposureVisibility,
	NetworkProtocol,
} from '@snapflow/api-client';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import * as z from 'zod';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';
import { wholeNumberText } from '#lib/utils/format.ts';

const { minimumPort, maximumPort } = NETWORKING_INPUT_LIMITS;

export const DEFAULT_PREVIEW_PORT = '3000';

export const previewSchema = z.object({
	port: wholeNumberText({
		minimum: minimumPort,
		maximum: maximumPort,
		message: `Port must be between ${minimumPort} and ${maximumPort}`,
	}),
});

export const PORT_PROTOCOL_LABEL: Readonly<Record<NetworkProtocol, string>> = {
	[NetworkProtocol.Http]: 'HTTP',
	[NetworkProtocol.Tcp]: 'TCP',
	[NetworkProtocol.Udp]: 'UDP',
};

interface PortState {
	label: string;
	variant: BadgeVariant;
}

const PORT_STATE: Readonly<Record<ExposureObservedState, PortState>> = {
	[ExposureObservedState.Pending]: { label: 'Opening', variant: 'neutral' },
	[ExposureObservedState.Active]: { label: 'Open', variant: 'success' },
	[ExposureObservedState.Degraded]: { label: 'Degraded', variant: 'warning' },
	[ExposureObservedState.Failed]: { label: 'Failed', variant: 'error' },
	[ExposureObservedState.Deleting]: { label: 'Closing', variant: 'neutral' },
	[ExposureObservedState.Deleted]: { label: 'Closed', variant: 'neutral' },
};

const WAITING_PORT_STATE: PortState = {
	label: 'Sandbox not running',
	variant: 'neutral',
};

export function portState(
	{ observedState }: Pick<Exposure, 'observedState'>,
	running: boolean
): PortState {
	return observedState === ExposureObservedState.Pending && !running
		? WAITING_PORT_STATE
		: PORT_STATE[observedState];
}

export function isPortProtected({
	visibility,
}: Pick<Exposure, 'visibility'>): boolean {
	return visibility === ExposureVisibility.Protected;
}

export function portAddress({
	endpoint,
	platformHostname,
	policy,
}: Pick<Exposure, 'endpoint' | 'platformHostname' | 'policy'>): string | null {
	if (policy.protocol === NetworkProtocol.Http) {
		return platformHostname
			? domainUrl({ https: true, host: platformHostname, path: policy.path })
			: null;
	}
	return endpoint ? `${endpoint.host}:${endpoint.port}` : null;
}

export function closePortCopy(exposure: Exposure): ConfirmCopy {
	return {
		title: 'Close port',
		text: [
			'Connections to port ',
			{ text: String(exposure.targetPort), bold: true },
			' from outside the sandbox drop, and its address stops working.',
		],
		confirmLabel: 'Close port',
	};
}
