/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Deployment, PreviewDeployment } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	applicationPreviewsQueryOptions,
	deletePreviewMutationOptions,
	redeployPreviewMutationOptions,
} from '#lib/api/previews.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	deletePreviewCopy,
	latestPreviewDeployment,
	PREVIEW_PANEL_PARAM,
} from '#lib/features/previews/lib/preview.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { openNewTab } from '#lib/utils/open-new-tab.ts';
import { goto } from '$app/navigation';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import GitPullRequest from '~icons/keyline-icons/git-pull-request-two-tone';
import Hammer from '~icons/keyline-icons/hammer-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';

export class PreviewsList {
	readonly #detail: ServiceDetail;
	readonly query;
	readonly redeploy = createMutation(() => redeployPreviewMutationOptions());
	readonly #removal = createMutation(() => deletePreviewMutationOptions());

	readonly previews: readonly PreviewDeployment[] = $derived.by(
		() => this.query.data?.items ?? []
	);
	readonly panel = new OpenRowParam(
		() => this.previews,
		({ id }) => id,
		{ param: PREVIEW_PANEL_PARAM }
	);

	constructor(detail: ServiceDetail) {
		this.#detail = detail;
		this.query = createQuery(() =>
			applicationPreviewsQueryOptions(this.#detail.serviceId)
		);
	}

	#showLogs = ({ id }: Deployment): void => {
		void goto(this.#detail.deploymentHref(id));
	};

	openActions = ({ url }: PreviewDeployment): ResourceRowAction[] => [
		{
			icon: SquareArrowOutUpRight,
			label: 'Open preview',
			visible: url !== null,
			onSelect: () => {
				if (url) openNewTab(url);
			},
		},
	];

	menuActions = (preview: PreviewDeployment): ResourceRowAction[] => {
		const latest = latestPreviewDeployment(preview);
		return [
			{
				icon: GitPullRequest,
				label: 'Open pull request',
				onSelect: () => openNewTab(preview.pullRequestUrl),
			},
			{
				icon: Rocket,
				label: 'View deployments',
				onSelect: () => this.panel.open(preview.id),
			},
			{
				icon: Scroll,
				label: 'View latest logs',
				visible: latest !== null,
				onSelect: () => {
					if (latest) this.#showLogs(latest);
				},
			},
			{
				icon: Hammer,
				label: 'Redeploy',
				visible: this.#detail.canDeploy,
				disabled: this.redeploy.isPending,
				onSelect: () =>
					this.redeploy.mutate(preview, { onSuccess: this.#showLogs }),
			},
			{
				icon: Bin2,
				label: 'Delete',
				destructive: true,
				visible: this.#detail.canClearDeployments,
				onSelect: () => void this.confirmDelete(preview),
			},
		];
	};

	confirmDelete = async (preview: PreviewDeployment): Promise<void> => {
		const deleted = await confirm({
			...deletePreviewCopy(preview),
			tone: ConfirmTone.Danger,
			action: () => this.#removal.mutateAsync(preview),
		});
		if (deleted && this.panel.openId === preview.id) this.panel.close();
	};
}
