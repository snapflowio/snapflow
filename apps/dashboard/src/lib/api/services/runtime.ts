/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type DeployService,
	deployService,
	getService,
	openServiceFiles,
	openServiceLiveLogs,
	openServiceTerminal,
	redeployService,
	reloadService,
	restartServiceContainer,
	type Service,
	type ServiceContainer,
	startService,
	stopService,
} from '@snapflow/api-client';
import {
	getServiceLogsOptions,
	getServiceLogsQueryKey,
	getServiceMetricsOptions,
	getServiceQueryKey,
	getServiceRequestMetricsOptions,
	listServiceContainersOptions,
	listServiceContainersQueryKey,
	listServicesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { LOG_LINE_SEPARATOR } from '@snapflow/schemas/log/constants/log.constants';
import { logStreamSchema } from '@snapflow/schemas/log/enums/log-stream.enum';
import type { ServiceLogQuery } from '@snapflow/schemas/log/schemas/log-query.schema';
import {
	LogLineAssembler,
	type LogRecord,
	type LogRecordLine,
} from '@snapflow/schemas/log/utils/log-lines.util';
import {
	METRIC_SAMPLE_INTERVAL_SECONDS,
	REQUEST_METRIC_INTERVAL_SECONDS,
} from '@snapflow/schemas/metric/constants/metric.constants';
import type {
	MetricQuery,
	RequestMetricQuery,
} from '@snapflow/schemas/metric/schemas/metric-query.schema';
import {
	keepPreviousData,
	type MutationFunctionContext,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import * as z from 'zod';
import {
	idempotencyHeaders,
	rolloutFetch,
	stateChangeFetch,
} from '#lib/api/client/api-client.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { DEPLOYMENT_LIST_KEYS } from '#lib/api/deployments.ts';
import { ClientErrorCode } from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { pausedLogRefresh } from '#lib/api/logs.ts';
import { serviceChangesQueryKey } from '#lib/api/services/services.ts';
import {
	openWorkloadSession,
	redeemWorkloadAccess,
	type WorkloadAccess,
	workloadAccess,
} from '#lib/api/workloads/access.ts';

const UNREADABLE_LOG_MESSAGE = 'A log line could not be read.';
const LIVE_LOGS_REFUSED_MESSAGE = 'The machine refused the live logs.';

const liveLogRecordSchema: z.ZodType<LogRecord> = z.object({
	source: z.string(),
	seq: z.number(),
	container: z.string(),
	stream: logStreamSchema,
	time: z.coerce.date(),
	data: z.string(),
});

export interface LiveLogUpdate {
	finished: readonly LogRecordLine[];
	unfinished: readonly LogRecordLine[];
}

interface ServiceReload {
	service: Service;
	finished: boolean;
}

export interface ServiceContainerRestart {
	serviceId: string;
	workloadId: ServiceContainer['workloadId'];
	containerName: ServiceContainer['name'];
}

export interface ServiceDeployment extends DeployService {
	serviceId: string;
}

export const CONTAINER_RESTART_MUTATION_KEY = ['service-container-restart'];

export function serviceContainersQueryKey(serviceId: string): QueryKey {
	return listServiceContainersQueryKey({ path: { serviceId } });
}

export function serviceContainersQueryOptions(serviceId: string) {
	return listServiceContainersOptions({ path: { serviceId } });
}

export function serviceLogsQueryKey(serviceId: string): QueryKey {
	return getServiceLogsQueryKey({ path: { serviceId } });
}

export function serviceLogsQueryOptions(
	serviceId: string,
	query: ServiceLogQuery,
	following: boolean
) {
	return {
		...getServiceLogsOptions({ path: { serviceId }, query }),
		placeholderData: keepPreviousData,
		...pausedLogRefresh(following),
	};
}

export function serviceMetricsQueryOptions(
	serviceId: string,
	query: MetricQuery
) {
	return {
		...getServiceMetricsOptions({ path: { serviceId }, query }),
		placeholderData: keepPreviousData,
		refetchInterval: METRIC_SAMPLE_INTERVAL_SECONDS * MILLISECONDS_PER_SECOND,
	};
}

export function serviceRequestMetricsQueryOptions(
	serviceId: string,
	query: RequestMetricQuery
) {
	return {
		...getServiceRequestMetricsOptions({ path: { serviceId }, query }),
		placeholderData: keepPreviousData,
		refetchInterval: REQUEST_METRIC_INTERVAL_SECONDS * MILLISECONDS_PER_SECOND,
	};
}

function parseLiveLogRecords(text: string): LogRecord[] {
	try {
		return text
			.split(LOG_LINE_SEPARATOR)
			.filter((record) => record.trim() !== '')
			.map((record) => liveLogRecordSchema.parse(JSON.parse(record)));
	} catch (cause) {
		throw new SnapflowError(UNREADABLE_LOG_MESSAGE, { cause });
	}
}

export async function* followServiceLogs(
	serviceId: string,
	signal: AbortSignal,
	onConnected: () => void
): AsyncGenerator<LiveLogUpdate> {
	const { data: grant } = await openServiceLiveLogs({
		path: { serviceId },
		body: {},
		headers: idempotencyHeaders(),
		signal,
	});
	const response = await fetch(await redeemWorkloadAccess(grant.url), {
		credentials: 'include',
		signal,
	});
	if (!response.ok || !response.body) {
		throw new SnapflowError(LIVE_LOGS_REFUSED_MESSAGE, {
			status: response.status,
		});
	}
	onConnected();
	const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
	const assembler = new LogLineAssembler();
	let pending = '';
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) return;
			const text = pending + value;
			const end = text.lastIndexOf(LOG_LINE_SEPARATOR) + 1;
			pending = text.slice(end);
			if (end === 0) continue;
			const finished = parseLiveLogRecords(text.slice(0, end)).flatMap(
				(record) => assembler.push(record)
			);
			yield { finished, unfinished: assembler.unfinished() };
		}
	} finally {
		await reader.cancel();
	}
}

export interface ServiceReplicaReference {
	serviceId: string;
	workloadId: string;
	container: string | null;
}

const CONTAINER_PARAM = 'container';

function inContainer(
	access: WorkloadAccess,
	container: string | null
): WorkloadAccess {
	if (container === null) return access;
	const url = new URL(access.url);
	url.searchParams.set(CONTAINER_PARAM, container);
	return { ...access, url: url.toString() };
}

export async function requestServiceTerminalAccess({
	serviceId,
	workloadId,
	container,
}: ServiceReplicaReference): Promise<WorkloadAccess> {
	const { data, response } = await openServiceTerminal({
		path: { serviceId },
		body: { workloadId },
	});
	return inContainer(workloadAccess(data, response), container);
}

export async function openServiceTerminalSession(
	replica: ServiceReplicaReference
): Promise<WorkloadAccess> {
	return inContainer(
		await openWorkloadSession(await requestServiceTerminalAccess(replica)),
		replica.container
	);
}

export async function openServiceFilesSession({
	serviceId,
	workloadId,
}: ServiceReplicaReference): Promise<WorkloadAccess> {
	const { data, response } = await openServiceFiles({
		path: { serviceId },
		body: { workloadId },
	});
	return openWorkloadSession(workloadAccess(data, response));
}

function storeService(
	service: Service,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	client.setQueryData(
		getServiceQueryKey({ path: { serviceId: service.id } }),
		service
	);
	return Promise.all([
		client.invalidateQueries({
			queryKey: serviceContainersQueryKey(service.id),
		}),
		client.invalidateQueries({ queryKey: serviceChangesQueryKey(service.id) }),
	]);
}

export function deployServiceMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ serviceId, ...body }: ServiceDeployment) =>
			(await deployService({ path: { serviceId }, body })).data,
		meta: {
			invalidates: [...DEPLOYMENT_LIST_KEYS, listServicesQueryKey()],
			success: 'Deployment queued',
			failure: 'Failed to deploy',
		},
	});
}

export function redeployServiceMutationOptions() {
	return mutationOptions({
		mutationFn: async (serviceId: string) =>
			(await redeployService({ path: { serviceId }, body: {} })).data,
		meta: {
			invalidates: [...DEPLOYMENT_LIST_KEYS, listServicesQueryKey()],
			success: 'Redeploy queued',
			failure: 'Failed to redeploy',
		},
	});
}

async function reload(serviceId: string): Promise<ServiceReload> {
	const path = { serviceId };
	try {
		const { data } = await reloadService({ path, fetch: rolloutFetch });
		return { service: data, finished: true };
	} catch (error) {
		if (
			!(error instanceof SnapflowError) ||
			error.code !== ClientErrorCode.TIMEOUT
		) {
			throw error;
		}
		return { service: (await getService({ path })).data, finished: false };
	}
}

export function reloadServiceMutationOptions() {
	return appMutationOptions({
		mutationFn: reload,
		onSuccess: ({ service }, _serviceId, _result, context) =>
			storeService(service, context),
		meta: {
			invalidates: [listServicesQueryKey()],
			success: ({ finished }) =>
				finished ? 'Service reloaded' : 'The reload is still running',
			failure: 'Failed to reload',
		},
	});
}

export function startServiceMutationOptions() {
	return mutationOptions({
		mutationFn: async (serviceId: string) =>
			(await startService({ path: { serviceId }, fetch: stateChangeFetch }))
				.data,
		onSuccess: (service, _serviceId, _result, context) =>
			storeService(service, context),
		meta: {
			invalidates: [listServicesQueryKey()],
			success: 'Service started',
			failure: 'Failed to start',
		},
	});
}

export function stopServiceMutationOptions() {
	return mutationOptions({
		mutationFn: async (serviceId: string) =>
			(await stopService({ path: { serviceId }, fetch: stateChangeFetch }))
				.data,
		onSuccess: (service, _serviceId, _result, context) =>
			storeService(service, context),
		meta: {
			invalidates: [listServicesQueryKey()],
			success: 'Service stopped',
			failure: 'Failed to stop',
		},
	});
}

export function restartServiceContainerMutationOptions() {
	return mutationOptions({
		mutationKey: CONTAINER_RESTART_MUTATION_KEY,
		mutationFn: ({
			serviceId,
			workloadId,
			containerName,
		}: ServiceContainerRestart) =>
			restartServiceContainer({
				path: { serviceId, container: containerName },
				body: { workloadId },
				fetch: rolloutFetch,
			}),
		onSettled: (_data, _error, { serviceId }, _result, context) =>
			context.client.invalidateQueries({
				queryKey: serviceContainersQueryKey(serviceId),
			}),
		meta: {
			success: 'Container restarted',
			failure: 'Failed to restart the container',
		},
	});
}
