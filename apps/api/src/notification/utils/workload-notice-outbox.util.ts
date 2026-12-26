/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { Machine } from '../../machine/entities/machine.entity';
import { Service } from '../../service/entities/service.entity';
import { workloadDisplayName } from '../../usage/queries/usage-attribution.query';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { WorkloadStopCause } from '../../workload/enums/workload-stop-cause.enum';
import type { WorkloadPriceIncreaseScheduledEvent } from '../../workload/events/workload-price-increase-scheduled.event';
import {
	NOTICE_KEY_PREFIX,
	NOTICE_RECIPIENT_ROLES,
	SANDBOX_NOTICE_BATCH_SECONDS,
	SandboxNoticeEvents,
} from '../constants/notice.constants';
import { deliverNotice } from './notice-delivery.util';
import { noticeKey } from './notice-outbox.util';
import { enqueueRealtimeBroadcasts } from './realtime-broadcast.util';
import { enqueueRealtimeOutboxEvent } from './realtime-outbox.util';
import {
	sandboxMachineWithdrawnNoticeCopy,
	serviceMachineWithdrawnNoticeCopy,
	workloadStoppedNoticeCopy,
} from './service-notice-copy.util';
import {
	type VolumeMachineRetirement,
	volumeMachineRetiredNoticeCopy,
} from './volume-notice-copy.util';

export interface ServiceMachineWithdrawnNotice {
	organizationId: string;
	serviceId: string;
	machineId: string;
}

export interface WorkloadStoppedNotice {
	workload: Pick<
		Workload,
		'id' | 'organizationId' | 'name' | 'ownerKind' | 'ownerId'
	>;
	occurrence: string;
	cause: WorkloadStopCause;
}

export async function enqueueSandboxMachineUnavailableNotice(
	manager: EntityManager,
	sandbox: Pick<Workload, 'organizationId' | 'machineId' | 'state'>
): Promise<void> {
	if (
		sandbox.state !== WorkloadState.MACHINE_UNAVAILABLE ||
		!sandbox.machineId
	) {
		return;
	}
	const machine = await manager.findOne(
		Machine,
		{ id: sandbox.machineId },
		{ fields: ['lastHealthyAt', 'createdAt'] }
	);
	if (!machine) return;
	const unavailableSince = machine.lastHealthyAt ?? machine.createdAt;
	await enqueueRealtimeOutboxEvent(
		manager,
		{
			topic: SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK,
			organizationId: sandbox.organizationId,
			machineId: machine.id,
			unavailableSince: unavailableSince.toISOString(),
		},
		noticeKey(
			SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK,
			sandbox.organizationId,
			machine.id,
			unavailableSince.getTime()
		),
		SANDBOX_NOTICE_BATCH_SECONDS
	);
}

export async function enqueueVolumeMachineRetiredNotice(
	manager: EntityManager,
	organizationId: string,
	machineId: string,
	retirement: VolumeMachineRetirement
): Promise<void> {
	const [first, ...rest] = await manager.find(
		Volume,
		{
			organizationId,
			homeMachineId: machineId,
			state: { $ne: VolumeState.DELETED },
		},
		{
			fields: ['name', 'backupArtifactId', 'lastBackupAt'],
			orderBy: { name: QueryOrder.ASC },
			disableIdentityMap: true,
		}
	);
	if (!first) return;
	const machine = await manager.findOne(
		Machine,
		{ id: machineId },
		{ fields: ['withdrawnAt'], disableIdentityMap: true }
	);
	await deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.VOLUME_MACHINE_RETIRED,
			organizationId,
			machineId,
			retirement
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
		email: () => ({
			category: EMAIL_CATEGORY.SANDBOX_NOTICE,
			...volumeMachineRetiredNoticeCopy({
				retirement,
				withdrawnAt: machine?.withdrawnAt ?? null,
				volumes: [first, ...rest],
			}),
		}),
	});
}

export async function enqueueServiceMachineWithdrawnNotice(
	manager: EntityManager,
	{ organizationId, serviceId, machineId }: ServiceMachineWithdrawnNotice
): Promise<void> {
	const service = await manager.findOne(
		Service,
		{ id: serviceId, organizationId },
		{ fields: ['name'], disableIdentityMap: true }
	);
	if (!service) return;
	await deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.SERVICE_MACHINE_WITHDRAWN,
			serviceId,
			machineId
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
		email: () => ({
			category: EMAIL_CATEGORY.SANDBOX_NOTICE,
			...serviceMachineWithdrawnNoticeCopy(service.name),
		}),
	});
}

export async function enqueueSandboxMachineWithdrawnNotice(
	manager: EntityManager,
	sandbox: Pick<Workload, 'id' | 'organizationId' | 'name'>,
	{ id: machineId, withdrawnAt }: Pick<Machine, 'id' | 'withdrawnAt'>
): Promise<void> {
	await deliverNotice(manager, {
		organizationId: sandbox.organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.SANDBOX_MACHINE_WITHDRAWN,
			sandbox.id,
			machineId,
			withdrawnAt?.getTime() ?? 0
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
		email: () => ({
			category: EMAIL_CATEGORY.SANDBOX_NOTICE,
			...sandboxMachineWithdrawnNoticeCopy(sandbox),
		}),
	});
}

export async function enqueueWorkloadStoppedNotice(
	manager: EntityManager,
	{ workload, occurrence, cause }: WorkloadStoppedNotice
): Promise<void> {
	const workloadName = await workloadDisplayName(manager, workload);
	await deliverNotice(manager, {
		organizationId: workload.organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.WORKLOAD_STOPPED,
			workload.id,
			occurrence,
			cause
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
		email: () => ({
			category: EMAIL_CATEGORY.SANDBOX_NOTICE,
			...workloadStoppedNoticeCopy(workloadName, workload, cause),
		}),
	});
}

export async function enqueueSandboxPriceIncreaseNotice(
	manager: EntityManager,
	{
		workload: { id: sandboxId, organizationId },
		placementPriceId,
		priceIncreaseAt,
		currentHourlyMicroUsd,
		newHourlyMicroUsd,
	}: WorkloadPriceIncreaseScheduledEvent
): Promise<void> {
	const workload = await manager.findOne(
		Workload,
		{ id: sandboxId, organizationId },
		{ fields: ['name', 'ownerKind', 'ownerId'], disableIdentityMap: true }
	);
	if (!workload) return;
	const sandboxName = await workloadDisplayName(manager, workload);
	await deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.SANDBOX_PRICE_INCREASE,
			placementPriceId,
			priceIncreaseAt.getTime()
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
		email: () => ({
			category: EMAIL_CATEGORY.PRICE_INCREASE,
			sandboxName,
			currentHourlyUsd: MicroUsd.parse(currentHourlyMicroUsd).toUsd(),
			newHourlyUsd: MicroUsd.parse(newHourlyMicroUsd).toUsd(),
			effectiveAt: priceIncreaseAt.toISOString(),
		}),
		publishElsewhere: (transaction) =>
			enqueueRealtimeBroadcasts(transaction, organizationId, [
				{
					topic: REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED,
					data: { sandboxId },
				},
			]),
	});
}
