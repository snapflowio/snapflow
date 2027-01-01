/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type DatabaseEngine,
	type Deployment,
	type DeploymentListItem,
	DeploymentStatus,
	type Domain,
	type MachineFull,
	type Service,
	ServiceKind,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { latestServiceDeploymentsQueryOptions } from '#lib/api/deployments.ts';
import { serviceDomainsQueryOptions } from '#lib/api/domains.ts';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import {
	deployServiceMutationOptions,
	redeployServiceMutationOptions,
	reloadServiceMutationOptions,
	startServiceMutationOptions,
	stopServiceMutationOptions,
} from '#lib/api/services/runtime.ts';
import {
	serviceChangesQueryOptions,
	serviceQueryOptions,
} from '#lib/api/services/services.ts';
import {
	type EnvReferenceSources,
	EnvScope,
} from '#lib/components/env-editor/env-completion.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import {
	type SidebarHint,
	SidebarHintTone,
	type SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	DEPLOYMENT_PANEL_PARAM,
	RECENT_DEPLOYMENTS_LIMIT,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { domainsHint } from '#lib/features/domains/lib/domains-hint.ts';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import DeleteServicesModal from '#lib/features/services/components/modals/delete-services-modal.svelte';
import DeployCommitModal from '#lib/features/services/components/modals/deploy-commit-modal.svelte';
import MoveServicesModal from '#lib/features/services/components/modals/move-services-modal.svelte';
import { servicePaneGroups } from '#lib/features/services/lib/navigation/service-navigation.ts';
import {
	type ServiceLocation,
	ServicePage,
	servicePageHref,
	servicePageRoute,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { serviceMachineId } from '#lib/features/services/lib/service-details.ts';
import {
	isServiceDeploying,
	isServiceStopped,
	LIFECYCLE_TOOLTIP,
	stopServiceCopy,
} from '#lib/features/services/lib/service-lifecycle.ts';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FolderArrowRight from '~icons/keyline-icons/folder-arrow-right-two-tone';
import GitCommitHorizontal from '~icons/keyline-icons/git-commit-horizontal-two-tone';
import Hammer from '~icons/keyline-icons/hammer-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import Rocket from '~icons/keyline-icons/rocket-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';
import { ServiceBreadcrumbs } from './service-breadcrumbs.svelte.ts';

interface ServiceDetailArgs {
	kind: ServiceKind;
	databaseEngine?: DatabaseEngine;
	hasRepository: boolean;
	projectId: string;
	environmentId: string;
	serviceId: string;
}

export class ServiceDetail {
	readonly #permission = getOrganizationPermission();
	readonly #args: () => ServiceDetailArgs;
	readonly query;
	readonly projectQuery;
	readonly environmentQuery;
	readonly latestDeploymentsQuery;
	readonly machinesQuery;
	readonly domainsQuery;
	readonly changesQuery;
	readonly #crumbs: ServiceBreadcrumbs;

	readonly deploy = createMutation(() => deployServiceMutationOptions());
	readonly redeploy = createMutation(() => redeployServiceMutationOptions());
	readonly reload = createMutation(() => reloadServiceMutationOptions());
	readonly start = createMutation(() => startServiceMutationOptions());
	readonly stop = createMutation(() => stopServiceMutationOptions());

	readonly canWrite = $derived(this.#permission.can({ services: ['write'] }));
	readonly canDeploy = $derived(this.#permission.can({ services: ['deploy'] }));
	readonly canReadDomains = $derived(
		this.#permission.can({ domains: ['read'] })
	);
	readonly canReadEnv = $derived(this.#permission.can({ env_vars: ['read'] }));
	readonly canMove = $derived(
		this.#permission.can({ services: ['write'], environments: ['read'] })
	);
	readonly canUseTerminal = $derived(
		this.#permission.can({ terminal: ['use'] })
	);
	readonly canDelete = $derived(this.#permission.can({ services: ['delete'] }));
	readonly canReadDeployments = $derived(
		this.#permission.can({ deployments: ['read'] })
	);
	readonly canClearDeployments = $derived(
		this.#permission.can({ deployments: ['cancel'] })
	);
	readonly canRollback = $derived(
		this.#permission.can({ deployments: ['rollback'] })
	);
	readonly canReadMachines = $derived(
		this.#permission.can({ machines: ['read'] })
	);
	readonly kind = $derived.by(() => this.#args().kind);
	readonly isCompose = $derived(this.kind === ServiceKind.Compose);
	readonly projectId = $derived.by(() => this.#args().projectId);
	readonly environmentId = $derived.by(() => this.#args().environmentId);
	readonly serviceId = $derived.by(() => this.#args().serviceId);
	readonly name = $derived.by(() => this.query.data?.name ?? 'Service');
	readonly environmentName = $derived.by(
		() => this.environmentQuery.data?.name ?? 'Environment'
	);
	readonly envReferences: EnvReferenceSources = $derived.by(() => ({
		[EnvScope.Project]: this.projectQuery.data?.env,
		[EnvScope.Environment]: this.environmentQuery.data?.env,
	}));
	readonly #location: ServiceLocation = $derived.by(() => {
		const { kind, serviceId: id, environmentId } = this.#args();
		return { kind, id, environmentId };
	});
	readonly hasDomains = $derived.by(
		() =>
			this.canReadDomains &&
			servicePageRoute(this.#args().kind, ServicePage.Domains) !== undefined
	);
	readonly domains: readonly Domain[] = $derived.by(
		() => this.domainsQuery.data ?? []
	);
	readonly breadcrumbs: readonly ResourceCrumb[] = $derived.by(
		() => this.#crumbs.items
	);
	readonly paneGroups: readonly SidebarPaneGroup[] = $derived.by(() =>
		servicePaneGroups({
			service: this.#location,
			projectId: this.projectId,
			routeId: page.route.id,
			canOpen: this.canOpen,
			hint: this.#hint,
		})
	);
	readonly latestDeployments: readonly DeploymentListItem[] = $derived.by(
		() => this.latestDeploymentsQuery.data?.items ?? []
	);
	readonly lastDeployment = $derived(this.latestDeployments.at(0) ?? null);
	readonly deploying = $derived.by(
		() => this.query.data !== undefined && isServiceDeploying(this.query.data)
	);
	readonly stopped = $derived.by(
		() => this.query.data !== undefined && isServiceStopped(this.query.data)
	);
	readonly #startable = $derived.by(
		() => this.stopped && this.changesQuery.data?.deployed !== false
	);
	readonly actions: readonly HeaderAction[] = $derived.by(() => [
		{
			id: 'start',
			label: 'Start',
			icon: Play,
			tooltip: LIFECYCLE_TOOLTIP.start,
			visible: this.canDeploy && this.#startable,
			pending: this.start.isPending,
			onSelect: () => this.start.mutate(this.serviceId),
		},
		{
			id: 'stop',
			label: 'Stop',
			icon: Square,
			tooltip: LIFECYCLE_TOOLTIP.stop,
			visible: this.canDeploy && !this.stopped,
			pending: this.stop.isPending,
			onSelect: () => this.confirmStop(),
		},
		{
			id: 'deploy',
			kind: 'primary',
			label: 'Deploy',
			icon: Rocket,
			tooltip: LIFECYCLE_TOOLTIP.deploy,
			visible: this.canDeploy,
			pending: this.deploy.isPending || this.deploying,
			onSelect: () => this.startDeployment(),
		},
	]);
	readonly machineId: string | null = $derived.by(() =>
		this.query.data
			? serviceMachineId(this.query.data, this.environmentQuery.data)
			: null
	);
	readonly machine: MachineFull | null = $derived.by(
		() =>
			this.machinesQuery.data?.find(({ id }) => id === this.machineId) ?? null
	);
	readonly deleted: boolean = $derived.by(
		() => this.query.isRefetchError && isNotFoundError(this.query.error)
	);
	readonly moreActions: readonly ResourceRowAction[] = $derived.by(() => [
		{
			icon: RefreshCw,
			label: 'Reload',
			visible: this.canDeploy && !this.stopped && !this.isCompose,
			disabled: this.reload.isPending,
			onSelect: () => this.reload.mutate(this.serviceId),
		},
		{
			icon: GitCommitHorizontal,
			label: 'Deploy a commit',
			visible: this.canDeploy && this.#args().hasRepository,
			disabled: this.deploying,
			onSelect: () => {
				void modals.open(DeployCommitModal, { detail: this });
			},
		},
		{
			icon: Hammer,
			label: 'Redeploy',
			visible: this.canDeploy && this.lastDeployment !== null,
			onSelect: () =>
				this.redeploy.mutate(this.serviceId, {
					onSuccess: this.showDeployment,
				}),
		},
		{
			icon: Copy,
			label: 'Copy service ID',
			onSelect: () => {
				if (this.query.data) {
					void copyWithToast(this.query.data.id, 'service ID');
				}
			},
		},
		{
			icon: FolderArrowRight,
			label: 'Move',
			visible: this.canMove,
			onSelect: () => this.openMove(),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: this.canDelete,
			onSelect: () => this.openDelete(),
		},
	]);

	constructor(args: () => ServiceDetailArgs) {
		this.#args = args;
		this.query = createQuery(() => serviceQueryOptions(this.#args().serviceId));
		this.projectQuery = createQuery(() =>
			projectQueryOptions(this.#args().projectId)
		);
		this.environmentQuery = createQuery(() =>
			environmentQueryOptions(this.#args().environmentId)
		);
		this.latestDeploymentsQuery = createQuery(() => ({
			...latestServiceDeploymentsQueryOptions(
				this.#args().serviceId,
				RECENT_DEPLOYMENTS_LIMIT
			),
			enabled: this.canReadDeployments,
		}));
		this.domainsQuery = createQuery(() => ({
			...serviceDomainsQueryOptions(this.#args().serviceId),
			enabled: this.hasDomains,
		}));
		this.changesQuery = createQuery(() =>
			serviceChangesQueryOptions(this.#args().serviceId)
		);
		this.#crumbs = new ServiceBreadcrumbs(() => ({
			projectId: this.projectId,
			projectName: this.projectQuery.data?.name ?? 'Project',
			environmentId: this.environmentId,
			environmentName: this.environmentName,
			serviceId: this.serviceId,
			serviceName: this.name,
			kind: this.kind,
			databaseEngine: this.#args().databaseEngine,
			icon: this.query.data?.icon ?? null,
		}));
		this.machinesQuery = createQuery(() => ({
			...allMachinesQueryOptions(),
			enabled: this.canReadMachines && this.machineId !== null,
		}));
	}

	canOpen = (target: ServicePage): boolean => {
		switch (target) {
			case ServicePage.Environment:
				return this.canReadEnv;
			case ServicePage.Domains:
				return this.canReadDomains;
			case ServicePage.Terminal:
			case ServicePage.Files:
				return this.canUseTerminal;
			case ServicePage.Backups:
			case ServicePage.VolumeBackups:
				return this.#permission.can({ backups: ['read'] });
			case ServicePage.Schedules:
				return this.#permission.can({ schedules: ['read'] });
			case ServicePage.Deployments:
			case ServicePage.Previews:
				return this.canReadDeployments;
			default:
				return true;
		}
	};

	#hint = (target: ServicePage): SidebarHint | undefined => {
		switch (target) {
			case ServicePage.Deployments:
				return this.#deploymentHint();
			case ServicePage.Domains:
				return domainsHint(this.domains);
			default:
				return undefined;
		}
	};

	#deploymentHint = (): SidebarHint | undefined => {
		if (this.deploying) {
			return { tone: SidebarHintTone.Active, label: 'Deployment running' };
		}
		return this.lastDeployment?.status === DeploymentStatus.Error
			? { tone: SidebarHintTone.Error, label: 'Last deployment failed' }
			: undefined;
	};

	showDeployment = ({ id }: Deployment): void => {
		if (this.canReadDeployments) void goto(this.deploymentHref(id));
	};

	get service(): Service {
		const service = this.query.data;
		if (!service) {
			throw new Error('The service detail was read before the service loaded');
		}
		return service;
	}

	startDeployment = (): void => {
		this.deploy.mutate(
			{ serviceId: this.serviceId },
			{ onSuccess: this.showDeployment }
		);
	};

	confirmStop = (): void => {
		const { serviceId } = this;
		void confirm({
			...stopServiceCopy(this.name),
			tone: ConfirmTone.Danger,
			action: () => this.stop.mutateAsync(serviceId),
		});
	};

	openMove = (): void => {
		void modals
			.open(MoveServicesModal, {
				services: [this.service],
				currentEnvironmentId: this.environmentId,
			})
			.then(this.#leaveIfDone);
	};

	openDelete = (): void => {
		void modals
			.open(DeleteServicesModal, { services: [this.service] })
			.then(this.#leaveIfDone);
	};

	#leaveIfDone = (failedIds: readonly string[] | undefined): void => {
		if (failedIds?.length === 0) {
			void goto(environmentHref(this.projectId, this.environmentId));
		}
	};

	deploymentHref = (deploymentId: string): string => {
		const params = new URLSearchParams({
			[DEPLOYMENT_PANEL_PARAM]: deploymentId,
		});
		const href = servicePageHref(
			this.service,
			this.projectId,
			ServicePage.Deployments
		);
		return `${href}?${params}`;
	};
}

export const [getServiceDetail, setServiceDetail] =
	createContext<ServiceDetail>();
