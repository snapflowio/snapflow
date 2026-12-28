/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	archiveSandbox,
	type CreateSandboxSnapshot,
	createBackup,
	createSandboxSnapshot,
	deleteSandbox,
	type ForkSandbox,
	forkSandbox,
	type MoveSandbox,
	moveSandbox,
	pauseSandbox,
	type ResizeSandbox,
	recoverSandbox,
	replaceLabels,
	resizeSandbox,
	type SandboxLabels,
	type SandboxListItem,
	type SetSandboxEnvironment,
	type StartSandbox,
	type StopSandboxData,
	setAutoArchiveInterval,
	setAutoDeleteInterval,
	setAutostopInterval,
	setSandboxEnvironment,
	startSandbox,
	stopSandbox,
	type UpdateSandboxNetworkSettings,
	updateNetworkSettings,
	WhenMachineUnavailable,
} from '@snapflow/api-client';
import {
	createSandboxMutation,
	listSandboxesQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { type SettledEach, settleEach } from '#lib/api/client/settle-each.ts';
import { sandboxForksScopeKey } from '#lib/api/sandboxes/sandbox-forks.ts';
import {
	SANDBOX_LIST_KEYS,
	sandboxChangeQueryKeys,
	sandboxQueryOptions,
} from '#lib/api/sandboxes/sandboxes.ts';
import { sshAccessChangeQueryKeys } from '#lib/api/sandboxes/ssh-access.ts';

export type SandboxLifecycleAction =
	| 'archive'
	| 'pause'
	| 'recover'
	| 'start'
	| 'stop';

export type SandboxBulkAction = SandboxLifecycleAction | 'delete';

export type SandboxReference = Pick<SandboxListItem, 'id' | 'name'>;

export interface SandboxBulkResult extends SettledEach<SandboxReference> {
	action: SandboxBulkAction;
}

export type SandboxStopOptions = Pick<
	NonNullable<StopSandboxData['query']>,
	'gracePeriodSeconds'
>;

export interface SandboxLifecycleRequest {
	action: SandboxLifecycleAction;
	stop?: SandboxStopOptions;
}

const LIFECYCLE_REQUESTS = {
	archive: (sandboxIdOrName) => archiveSandbox({ path: { sandboxIdOrName } }),
	pause: (sandboxIdOrName) => pauseSandbox({ path: { sandboxIdOrName } }),
	recover: (sandboxIdOrName) => recoverSandbox({ path: { sandboxIdOrName } }),
	start: (sandboxIdOrName) =>
		startSandbox({
			path: { sandboxIdOrName },
			body: { whenMachineUnavailable: WhenMachineUnavailable.Fail },
		}),
	stop: (sandboxIdOrName, stop) =>
		stopSandbox({ path: { sandboxIdOrName }, query: stop }),
} satisfies Record<
	SandboxLifecycleAction,
	(sandboxIdOrName: string, stop?: SandboxStopOptions) => Promise<unknown>
>;

function runLifecycleRequest(
	sandboxId: string,
	{ action, stop }: SandboxLifecycleRequest
): Promise<unknown> {
	return LIFECYCLE_REQUESTS[action](sandboxId, stop);
}

export function deleteSandboxById(sandboxId: string) {
	return deleteSandbox({ path: { sandboxIdOrName: sandboxId } });
}

function runBulkAction(
	action: SandboxBulkAction,
	sandboxId: string,
	stop: SandboxStopOptions | undefined
) {
	return action === 'delete'
		? deleteSandboxById(sandboxId)
		: runLifecycleRequest(sandboxId, { action, stop });
}

const SANDBOX_ACTION_MUTATION_SCOPE = ['sandboxes', 'action'] as const;
const SANDBOX_ACTION_FAILURE = 'Sandbox action failed';

export interface SandboxLifecyclePolicy {
	autoArchive: number;
	autoDelete: number;
	autoStop: number;
}

export const sandboxActionMutationFilters = {
	mutationKey: SANDBOX_ACTION_MUTATION_SCOPE,
};

function sandboxActionOptions<TVariables, TData>(
	sandboxId: string,
	mutationFn: (variables: TVariables) => Promise<TData>,
	success?: string
) {
	return mutationOptions({
		mutationKey: [...SANDBOX_ACTION_MUTATION_SCOPE, sandboxId],
		mutationFn,
		meta: {
			failure: SANDBOX_ACTION_FAILURE,
			invalidates: sandboxChangeQueryKeys(sandboxId),
			success,
		},
	});
}

export function sandboxActionMutationOptions(sandboxId: string) {
	return sandboxActionOptions(sandboxId, (request: SandboxLifecycleRequest) =>
		runLifecycleRequest(sandboxId, request)
	);
}

export function resizeSandboxMutationOptions(sandboxId: string) {
	return sandboxActionOptions(
		sandboxId,
		(body: ResizeSandbox) =>
			resizeSandbox({ path: { sandboxIdOrName: sandboxId }, body }),
		'Sandbox resize requested'
	);
}

type SandboxLifecycleInterval = keyof SandboxLifecyclePolicy;

const LIFECYCLE_INTERVAL_REQUESTS = {
	autoStop: (sandboxIdOrName, interval) =>
		setAutostopInterval({ path: { sandboxIdOrName, interval } }),
	autoArchive: (sandboxIdOrName, interval) =>
		setAutoArchiveInterval({ path: { sandboxIdOrName, interval } }),
	autoDelete: (sandboxIdOrName, interval) =>
		setAutoDeleteInterval({ path: { sandboxIdOrName, interval } }),
} as const satisfies Record<
	SandboxLifecycleInterval,
	(sandboxIdOrName: string, interval: number) => Promise<unknown>
>;

const INDEPENDENT_LIFECYCLE_INTERVALS = [
	'autoStop',
	'autoArchive',
] as const satisfies readonly SandboxLifecycleInterval[];

export interface SandboxLifecycleChange {
	interval: SandboxLifecycleInterval;
	minutes: number;
}

export function sandboxLifecyclePolicyMutationOptions(sandboxId: string) {
	return sandboxActionOptions(
		sandboxId,
		async (
			changes: Partial<SandboxLifecyclePolicy>
		): Promise<SettledEach<SandboxLifecycleChange>> => {
			if (changes.autoDelete !== undefined) {
				await LIFECYCLE_INTERVAL_REQUESTS.autoDelete(
					sandboxId,
					changes.autoDelete
				);
			}
			const independent = INDEPENDENT_LIFECYCLE_INTERVALS.flatMap(
				(interval) => {
					const minutes = changes[interval];
					return minutes === undefined ? [] : [{ interval, minutes }];
				}
			);
			return settleEach(independent, ({ interval, minutes }) =>
				LIFECYCLE_INTERVAL_REQUESTS[interval](sandboxId, minutes)
			);
		}
	);
}

export function sandboxLabelsMutationOptions(sandboxId: string) {
	return sandboxActionOptions(
		sandboxId,
		(body: SandboxLabels) =>
			replaceLabels({ path: { sandboxIdOrName: sandboxId }, body }),
		'Sandbox labels updated'
	);
}

export function sandboxNetworkPolicyMutationOptions(sandboxId: string) {
	return sandboxActionOptions(
		sandboxId,
		(body: UpdateSandboxNetworkSettings) =>
			updateNetworkSettings({ path: { sandboxIdOrName: sandboxId }, body }),
		'Network policy updated'
	);
}

export function forkSandboxMutationOptions(
	sandboxId: string,
	submission: IdempotentSubmission
) {
	return sandboxActionOptions(
		sandboxId,
		(body: ForkSandbox) => {
			const request = { path: { sandboxIdOrName: sandboxId }, body };
			return submission.send(request, (headers) =>
				forkSandbox({ ...request, headers })
			);
		},
		'Sandbox fork created'
	);
}

export function sandboxSnapshotMutationOptions(
	sandboxId: string,
	submission: IdempotentSubmission
) {
	return sandboxActionOptions(sandboxId, (body: CreateSandboxSnapshot) => {
		const request = { path: { sandboxIdOrName: sandboxId }, body };
		return submission.send(request, (headers) =>
			createSandboxSnapshot({ ...request, headers })
		);
	});
}

export function sandboxBackupMutationOptions(
	sandboxId: string,
	submission: IdempotentSubmission
) {
	return sandboxActionOptions(
		sandboxId,
		() => {
			const path = { sandboxIdOrName: sandboxId };
			return submission.send(path, (headers) =>
				createBackup({ path, headers })
			);
		},
		'Backup creation started'
	);
}

export interface SandboxEnvironmentChange {
	sandboxId: string;
	body: SetSandboxEnvironment;
}

export function moveSandboxMutationOptions(sandboxId: string) {
	return mutationOptions({
		mutationFn: (body: MoveSandbox) =>
			moveSandbox({ path: { sandboxIdOrName: sandboxId }, body }),
		meta: {
			invalidates: sandboxChangeQueryKeys(sandboxId),
			success: 'Sandbox move requested',
		},
	});
}

export function setSandboxEnvironmentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ sandboxId, body }: SandboxEnvironmentChange) =>
			(
				await setSandboxEnvironment({
					path: { sandboxIdOrName: sandboxId },
					body,
				})
			).data,
		onSuccess: (_sandbox, { sandboxId }, _result, context) =>
			Promise.all(
				[
					sandboxQueryOptions(sandboxId).queryKey,
					...sshAccessChangeQueryKeys(sandboxId),
				].map((queryKey) => context.client.invalidateQueries({ queryKey }))
			),
		meta: {
			invalidates: SANDBOX_LIST_KEYS,
			success: 'Environment of the sandbox changed',
			failure: 'Failed to change the environment',
		},
	});
}

export interface SandboxStartRequest {
	sandboxId: string;
	body: StartSandbox;
}

export function startSandboxMutationOptions() {
	return mutationOptions({
		mutationFn: ({ sandboxId, body }: SandboxStartRequest) =>
			startSandbox({ path: { sandboxIdOrName: sandboxId }, body }),
		meta: { success: 'Sandbox start requested' },
	});
}

export function sandboxLifecycleMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			sandbox,
			...request
		}: SandboxLifecycleRequest & { sandbox: SandboxReference }) => {
			await runLifecycleRequest(sandbox.id, request);
			return request.action;
		},
		meta: {
			invalidates: [listSandboxesQueryKey()],
			failure: 'Failed to update sandbox',
		},
	});
}

export function sandboxBulkMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			action,
			sandboxes,
			stop,
		}: {
			action: SandboxBulkAction;
			sandboxes: readonly SandboxReference[];
			stop?: SandboxStopOptions;
		}): Promise<SandboxBulkResult> => {
			const settled = await settleEach(sandboxes, (sandbox) =>
				runBulkAction(action, sandbox.id, stop)
			);
			return { action, ...settled };
		},
		meta: {
			invalidates: [...SANDBOX_LIST_KEYS, sandboxForksScopeKey],
			failure: 'Failed to update sandboxes',
		},
	});
}

export function deleteSandboxMutationOptions() {
	return mutationOptions({
		mutationFn: async (sandbox: SandboxReference) => {
			await deleteSandboxById(sandbox.id);
			return sandbox;
		},
		meta: {
			invalidates: [...SANDBOX_LIST_KEYS, sandboxForksScopeKey],
			failure: 'Failed to delete sandbox',
		},
	});
}

export function createSandboxMutationOptions() {
	return mutationOptions({
		...createSandboxMutation(),
		meta: {
			success: 'Sandbox creation started',
			failure: 'Failed to create sandbox',
			invalidates: SANDBOX_LIST_KEYS,
		},
	});
}
