/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { STOP_CAUSE_REASON } from '../../workload/constants/workload-stop.constants';
import type { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { WorkloadStopCause } from '../../workload/enums/workload-stop-cause.enum';
import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeCopy } from '../types/notice.types';

export function serviceMachineWithdrawnNoticeCopy(
	serviceName: string
): NoticeCopy {
	return {
		subject: `${serviceName} was stopped: its machine is being withdrawn`,
		heading: `${serviceName} was stopped`,
		paragraphs: [
			`The machine that ran ${serviceName} is being withdrawn from Snapflow. Snapflow did not move the service, because it is set to run on this machine or no other machine could take it.`,
			'The service and its settings are kept. Its data volume gets a final backup while the machine is online.',
		],
		note: 'Choose another machine or the automatic target, then deploy the service again.',
		action: { label: 'View projects', path: DASHBOARD_NOTICE_PATH.PROJECTS },
	};
}

export function sandboxMachineWithdrawnNoticeCopy({
	id,
	name,
}: Pick<Workload, 'id' | 'name'>): NoticeCopy {
	return {
		subject: `${name} was stopped: its machine is being withdrawn`,
		heading: `${name} was stopped`,
		paragraphs: [
			`The machine that ran ${name} is being withdrawn from Snapflow, so the sandbox was stopped.`,
			'Its disk is archived to Snapflow storage while the machine is online. Start the sandbox again to restore it on another machine, at the price of that machine.',
		],
		note: 'CPU and memory are not billed while it is stopped.',
		action: {
			label: 'View sandbox',
			path: `${DASHBOARD_NOTICE_PATH.SANDBOXES}/${encodeURIComponent(id)}`,
		},
	};
}

export function workloadStoppedNoticeCopy(
	workloadName: string,
	{ id, ownerKind }: Pick<Workload, 'id' | 'ownerKind'>,
	cause: WorkloadStopCause
): NoticeCopy {
	return {
		subject: `${workloadName} was stopped`,
		heading: `${workloadName} was stopped`,
		paragraphs: [STOP_CAUSE_REASON[cause]],
		note: 'CPU and memory are not billed while it is stopped.',
		action:
			ownerKind === WorkloadOwnerKind.SANDBOX
				? {
						label: 'View sandbox',
						path: `${DASHBOARD_NOTICE_PATH.SANDBOXES}/${encodeURIComponent(id)}`,
					}
				: { label: 'View projects', path: DASHBOARD_NOTICE_PATH.PROJECTS },
	};
}
