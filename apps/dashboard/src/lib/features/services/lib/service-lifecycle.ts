/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Service,
	ServiceKind,
	ServiceRuntimeState,
	ServiceStatus,
} from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

const STOPPED_STATES: ReadonlySet<ServiceRuntimeState> = new Set([
	ServiceRuntimeState.Stopped,
	ServiceRuntimeState.StoppedForFunds,
]);

export const LIFECYCLE_TOOLTIP = {
	deploy: 'Pulls the source image and rolls out a new release',
	reload: 'Re-applies the saved settings without a new deployment',
	redeploy: 'Deploys the same source again',
	start: 'Start the service (requires a previous successful deployment)',
	stop: 'Stop the currently running service',
} as const;

const DELETED_WITH_SERVICE: Readonly<Record<ServiceKind, string>> = {
	[ServiceKind.Application]: 'the service, its domains and its deployments',
	[ServiceKind.Compose]: 'the project, its domains and its deployments',
	[ServiceKind.Database]: 'the database, its public port and its deployments',
};

export function deleteServiceDescription(kind: ServiceKind): string {
	return `Removes ${DELETED_WITH_SERVICE[kind]}. You choose whether its data volume goes too.`;
}

export function isServiceStopped({
	runtimeState,
}: Pick<Service, 'runtimeState'>): boolean {
	return STOPPED_STATES.has(runtimeState);
}

export function isServiceDeploying({
	status,
}: Pick<Service, 'status'>): boolean {
	return status === ServiceStatus.Running;
}

export function stopServiceCopy(name: string): ConfirmCopy {
	return {
		title: 'Stop service',
		text: [
			'Are you sure you want to stop ',
			{ text: name, bold: true },
			'? It stops answering requests until you start it again. Its data volume is kept.',
		],
		confirmLabel: 'Stop service',
	};
}

export function deployFreshCopy(name: string): ConfirmCopy {
	return {
		title: 'Deploy with empty volumes',
		text: [
			'This stops ',
			{ text: name, bold: true },
			' and starts it again with empty volumes. ',
			{ text: 'Everything stored in its volumes is deleted.', error: true },
		],
		confirmLabel: 'Delete data and deploy',
	};
}
