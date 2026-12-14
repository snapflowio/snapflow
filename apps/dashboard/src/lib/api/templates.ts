/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type DeployTemplate,
	deleteTemplateDeployment,
	deployTemplate,
	listTemplateDeployments,
	quoteTemplate,
	retryTemplateDeployment,
	rollbackTemplateDeployment,
	TemplateDeploymentPhase,
	type TemplateQuoteRequest,
	type UpdateTemplateDeployment,
	type UpgradeTemplateDeployment,
	updateTemplateDeployment,
	upgradeTemplateDeployment,
} from '@snapflow/api-client';
import {
	getTemplateDeploymentCredentialsOptions,
	getTemplateDeploymentOptions,
	getTemplateDeploymentQueryKey,
	getTemplateOptions,
	listTemplateDeploymentsQueryKey,
	listTemplatesOptions,
} from '@snapflow/api-client/svelte-query';
import {
	executeCommand,
	getEntrypointLogs,
} from '@snapflow/toolbox-api-client';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import type { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import {
	type SandboxToolboxClient,
	shouldRetryToolboxRequest,
	withRenewedAccess,
} from '#lib/api/sandboxes/toolbox.ts';

const TEMPLATE_QUOTE_QUERY_SCOPE = 'template-quote';
const SETTLED_PHASE_REFRESH_MILLISECONDS = 15_000;
const CHANGING_PHASE_REFRESH_MILLISECONDS = 3_000;
const ENTRYPOINT_LOGS_QUERY_SCOPE = 'template-entrypoint-logs';
const CONSOLE_COMMAND_TIMEOUT_SECONDS = 30;

const CHANGING_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Provisioning,
	TemplateDeploymentPhase.Starting,
	TemplateDeploymentPhase.Respecifying,
	TemplateDeploymentPhase.Deleting,
]);

export interface TemplateDeployRequest {
	templateId: string;
	body: DeployTemplate;
}

export interface TemplateDeploymentDeletion {
	deleteData: boolean;
}

export interface TemplateQuoteKey {
	templateId: string;
	body: TemplateQuoteRequest;
}

export function isChangingDeploymentPhase(
	phase: TemplateDeploymentPhase
): boolean {
	return CHANGING_PHASES.has(phase);
}

export function templatesQueryOptions() {
	return listTemplatesOptions();
}

export function templateQueryOptions(templateId: string) {
	return getTemplateOptions({ path: { templateId } });
}

export function templateQuoteQueryOptions(key: TemplateQuoteKey | null) {
	return queryOptions({
		queryKey: [TEMPLATE_QUOTE_QUERY_SCOPE, key] as const,
		queryFn: async ({ queryKey: [, request], signal }) => {
			if (!request) throw new Error('Template quote request is not ready');
			return (
				await quoteTemplate({
					path: { templateId: request.templateId },
					body: request.body,
					signal,
				})
			).data;
		},
		enabled: Boolean(key),
		retry: false,
	});
}

export function templateDeploymentsQueryOptions() {
	return allPagesOptions(
		listTemplateDeploymentsQueryKey(),
		async (cursor, signal) =>
			(await listTemplateDeployments({ query: { cursor }, signal })).data
	);
}

export function templateDeploymentQueryOptions(deploymentId: string) {
	return queryOptions({
		...getTemplateDeploymentOptions({ path: { deploymentId } }),
		refetchInterval: (query) => {
			const phase = query.state.data?.phase;
			return phase && isChangingDeploymentPhase(phase)
				? CHANGING_PHASE_REFRESH_MILLISECONDS
				: SETTLED_PHASE_REFRESH_MILLISECONDS;
		},
	});
}

export function templateDeploymentCredentialsQueryOptions(
	deploymentId: string,
	enabled: boolean
) {
	return queryOptions({
		...getTemplateDeploymentCredentialsOptions({ path: { deploymentId } }),
		enabled,
		staleTime: 0,
		gcTime: 0,
		retry: false,
	});
}

export function templateDeploymentQueryKeys(
	deploymentId: string
): readonly QueryKey[] {
	return [
		listTemplateDeploymentsQueryKey(),
		getTemplateDeploymentQueryKey({ path: { deploymentId } }),
	];
}

export function deployTemplateMutationOptions(
	submission: IdempotentSubmission
) {
	return mutationOptions({
		mutationFn: ({ templateId, body }: TemplateDeployRequest) =>
			submission.send(
				{ templateId, body },
				async (headers) =>
					(
						await deployTemplate({
							path: { templateId },
							body,
							headers,
						})
					).data
			),
		meta: {
			invalidates: [listTemplateDeploymentsQueryKey()],
			success: 'Deployment started',
			failure: 'Failed to deploy',
		},
	});
}

export function updateTemplateDeploymentMutationOptions(deploymentId: string) {
	return mutationOptions({
		mutationFn: async (body: UpdateTemplateDeployment) =>
			(await updateTemplateDeployment({ path: { deploymentId }, body })).data,
		meta: {
			invalidates: templateDeploymentQueryKeys(deploymentId),
			success: 'Deployment updated',
			failure: 'Failed to update the deployment',
		},
	});
}

export function upgradeTemplateDeploymentMutationOptions(deploymentId: string) {
	return mutationOptions({
		mutationFn: async (body: UpgradeTemplateDeployment) =>
			(await upgradeTemplateDeployment({ path: { deploymentId }, body })).data,
		meta: {
			invalidates: templateDeploymentQueryKeys(deploymentId),
			success: 'Upgrade started',
			failure: 'Failed to start the upgrade',
		},
	});
}

export function rollbackTemplateDeploymentMutationOptions(
	deploymentId: string
) {
	return mutationOptions({
		mutationFn: async () =>
			(await rollbackTemplateDeployment({ path: { deploymentId } })).data,
		meta: {
			invalidates: templateDeploymentQueryKeys(deploymentId),
			success: 'Rollback started',
			failure: 'Failed to roll back',
		},
	});
}

export function retryTemplateDeploymentMutationOptions(deploymentId: string) {
	return mutationOptions({
		mutationFn: async () =>
			(await retryTemplateDeployment({ path: { deploymentId } })).data,
		meta: {
			invalidates: templateDeploymentQueryKeys(deploymentId),
			success: 'Retry started',
			failure: 'Failed to retry',
		},
	});
}

export function deleteTemplateDeploymentMutationOptions(deploymentId: string) {
	return mutationOptions({
		mutationFn: async ({ deleteData }: TemplateDeploymentDeletion) =>
			(
				await deleteTemplateDeployment({
					path: { deploymentId },
					query: { deleteData: String(deleteData) },
				})
			).data,
		meta: {
			invalidates: templateDeploymentQueryKeys(deploymentId),
			success: 'Deletion started',
			failure: 'Failed to delete the deployment',
		},
	});
}

export function templateEntrypointLogsQueryOptions(
	toolbox: SandboxToolboxClient
) {
	return queryOptions({
		queryKey: [ENTRYPOINT_LOGS_QUERY_SCOPE, toolbox.sandboxId] as const,
		queryFn: ({ signal }) =>
			withRenewedAccess(
				toolbox,
				async () =>
					(await getEntrypointLogs({ client: toolbox.client, signal })).data
			),
		retry: shouldRetryToolboxRequest,
	});
}

export function templateConsoleMutationOptions(toolbox: SandboxToolboxClient) {
	return mutationOptions({
		mutationFn: (command: string) =>
			withRenewedAccess(
				toolbox,
				async () =>
					(
						await executeCommand({
							client: toolbox.client,
							body: { command, timeout: CONSOLE_COMMAND_TIMEOUT_SECONDS },
						})
					).data
			),
	});
}
