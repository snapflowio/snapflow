/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { Machine } from '../../machine/entities/machine.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	HostNoticeEvents,
	HostNoticeKind,
	MACHINE_NOTICE_KIND,
	NOTICE_KEY_PREFIX,
	NOTICE_RECIPIENT_ROLES,
	SandboxNoticeEvents,
} from '../constants/notice.constants';
import { HostNoticeEvent } from '../events/host-notice.event';
import type { MachineNoticeCheckEvent } from '../events/machine-notice-check.event';
import type { SandboxMachineUnavailableCheckEvent } from '../events/sandbox-machine-unavailable-check.event';
import { deliverNotice } from '../utils/notice-delivery.util';
import { enqueueHostNotice, noticeKey } from '../utils/notice-outbox.util';
import { machineUnavailableNoticeCopy } from '../utils/sandbox-notice-copy.util';

@Injectable()
export class DelayedNoticeListener {
	constructor(private readonly entityManager: EntityManager) {}

	@OnAsyncEvent({ event: SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK })
	@IsolatedEntityManagerContext()
	async handleSandboxMachineUnavailableCheck({
		organizationId,
		machineId,
		unavailableSince,
	}: SandboxMachineUnavailableCheckEvent) {
		const [first, ...rest] = await this.entityManager.find(
			Workload,
			{
				organizationId,
				machineId,
				ownerKind: WorkloadOwnerKind.SANDBOX,
				state: WorkloadState.MACHINE_UNAVAILABLE,
			},
			{
				fields: ['name', 'backupState', 'lastBackupAt'],
				orderBy: { name: QueryOrder.ASC },
			}
		);
		if (!first) return;
		await deliverNotice(this.entityManager, {
			organizationId,
			noticeId: noticeKey(
				NOTICE_KEY_PREFIX.MACHINE_UNAVAILABLE,
				organizationId,
				machineId,
				unavailableSince.getTime()
			),
			audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
			email: () => ({
				category: EMAIL_CATEGORY.SANDBOX_NOTICE,
				...machineUnavailableNoticeCopy({
					unavailableSince,
					sandboxes: [first, ...rest],
				}),
			}),
		});
	}

	@OnAsyncEvent({ event: HostNoticeEvents.MACHINE_CHECK })
	@IsolatedEntityManagerContext()
	async handleMachineNoticeCheck(event: MachineNoticeCheckEvent) {
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: event.machineId, state: event.state },
			{ fields: ['name', 'readinessReason', 'lastHealthyAt', 'createdAt'] }
		);
		if (!machine) return;
		const kind = MACHINE_NOTICE_KIND[event.state];
		const machineNotice = { machineId: machine.id, machineName: machine.name };
		await enqueueHostNotice(
			this.entityManager,
			new HostNoticeEvent(
				event.organizationId,
				noticeKey(
					kind,
					machine.id,
					(machine.lastHealthyAt ?? machine.createdAt).getTime()
				),
				kind === HostNoticeKind.MACHINE_FAILED
					? { kind, ...machineNotice, reason: machine.readinessReason }
					: { kind, ...machineNotice },
				await databaseNow(this.entityManager)
			)
		);
	}
}
