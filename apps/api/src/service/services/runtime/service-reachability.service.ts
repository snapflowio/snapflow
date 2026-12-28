/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { forEachConcurrently } from '../../../common/utils/concurrency/for-each-concurrently.util';
import {
	errorMessage,
	errorStack,
} from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { domainUrl } from '../../../domain/utils/domain-url.util';
import { OutboundHttpClient } from '../../../infra/outbound/utils/outbound-http-client.util';
import { SERVICE_REACHABILITY } from '../../constants/service-reachability.constants';
import { ServiceReachability } from '../../entities/service-reachability.entity';
import {
	deleteUntargetedReachability,
	dueReachabilityTargets,
	type ReachabilityTarget,
	untargetedReachabilityServiceIds,
} from '../../queries/service-reachability.query';
import {
	answered,
	type PublicUrlProbe,
	probePublicUrl,
} from '../../utils/public-url-probe.util';
import { ServiceRuntimeStateService } from './service-runtime-state.service';

interface ProbedTarget {
	target: ReachabilityTarget;
	url: string;
	probe: PublicUrlProbe;
}

const REACHABILITY_SHOWN: ReadonlySet<ServiceRuntimeState> = new Set([
	ServiceRuntimeState.RUNNING,
	ServiceRuntimeState.UNREACHABLE,
]);

function applyProbe(
	reachability: ServiceReachability,
	probe: NonNullable<PublicUrlProbe>,
	now: Date
): void {
	if (probe.reachable) {
		reachability.failures = 0;
		reachability.successes += 1;
		if (
			reachability.successes >= SERVICE_REACHABILITY.REACHABLE_AFTER_SUCCESSES
		) {
			reachability.unreachableSince = null;
			reachability.failure = null;
		}
		return;
	}
	reachability.successes = 0;
	reachability.failures += 1;
	reachability.failure = probe.failure;
	if (
		reachability.unreachableSince === null &&
		reachability.failures >= SERVICE_REACHABILITY.UNREACHABLE_AFTER_FAILURES
	) {
		reachability.unreachableSince = now;
	}
}

function retarget(reachability: ServiceReachability, url: string): void {
	reachability.url = url;
	reachability.failures = 0;
	reachability.successes = 0;
	reachability.unreachableSince = null;
	reachability.failure = null;
}

@Injectable()
export class ServiceReachabilityService implements OnApplicationShutdown {
	private readonly logger = new Logger(ServiceReachabilityService.name);
	private readonly client: OutboundHttpClient;
	private readonly vantageUrl: string | undefined;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly runtimeStates: ServiceRuntimeStateService,
		config: TypedConfigService
	) {
		this.client = new OutboundHttpClient({
			allowHttp: true,
			allowedCidrs: config.get('webhooks').allowedCidrs,
			totalTimeoutMilliseconds: SERVICE_REACHABILITY.TIMEOUT_MILLISECONDS,
		});
		this.vantageUrl = config.get('websiteUrl');
	}

	onApplicationShutdown(): Promise<void> {
		return this.client.close();
	}

	async checkDue(): Promise<void> {
		await this.dropUntargeted();
		const targets = await dueReachabilityTargets(this.entityManager.fork(), {
			recheckSeconds: SERVICE_REACHABILITY.RECHECK_SECONDS,
			limit: SERVICE_REACHABILITY.BATCH_SIZE,
		});
		const probed = await this.probe(targets);
		if (await this.vantageLost(probed)) {
			this.logger.error(
				`None of ${probed.length} public links answered and neither did ${this.vantageUrl}: the API cannot reach the internet, so no service was judged`
			);
			return;
		}
		await forEachConcurrently(
			probed,
			SERVICE_REACHABILITY.CONCURRENCY,
			async (result) => {
				try {
					await this.settle(result);
				} catch (error) {
					this.logger.error(
						`Could not check the public link of service ${result.target.serviceId}: ${errorMessage(error)}`,
						errorStack(error)
					);
				}
			}
		);
	}

	private async dropUntargeted(): Promise<void> {
		const serviceIds = await untargetedReachabilityServiceIds(
			this.entityManager.fork()
		);
		for (const serviceId of serviceIds) {
			await this.dropLogged(serviceId);
		}
	}

	private async probe(
		targets: readonly ReachabilityTarget[]
	): Promise<ProbedTarget[]> {
		const probed: ProbedTarget[] = [];
		await forEachConcurrently(
			targets,
			SERVICE_REACHABILITY.CONCURRENCY,
			async (target) => {
				const url = domainUrl(target);
				probed.push({
					target,
					url,
					probe: await probePublicUrl(this.client, url),
				});
			}
		);
		return probed;
	}

	private async vantageLost(probed: readonly ProbedTarget[]): Promise<boolean> {
		if (
			!this.vantageUrl ||
			probed.length === 0 ||
			probed.some(({ probe }) => answered(probe))
		) {
			return false;
		}
		return !answered(await probePublicUrl(this.client, this.vantageUrl));
	}

	private async settle({ target, url, probe }: ProbedTarget): Promise<void> {
		const reachable = await this.record(target.serviceId, url, probe);
		const shownReachable =
			target.runtimeState !== ServiceRuntimeState.UNREACHABLE;
		if (
			REACHABILITY_SHOWN.has(target.runtimeState) &&
			reachable !== shownReachable
		) {
			await this.runtimeStates.project(target.serviceId);
		}
	}

	private async dropLogged(serviceId: string): Promise<void> {
		try {
			await this.runtimeStates.project(serviceId, (manager) =>
				deleteUntargetedReachability(manager, serviceId)
			);
		} catch (error) {
			this.logger.error(
				`Could not update the runtime state of service ${serviceId} after its public link was removed: ${errorMessage(error)}`,
				errorStack(error)
			);
		}
	}

	private record(
		serviceId: string,
		url: string,
		probe: PublicUrlProbe
	): Promise<boolean> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = new Date();
			const reachability =
				(await manager.findOne(ServiceReachability, { serviceId })) ??
				manager.create(ServiceReachability, { serviceId, url, checkedAt: now });
			if (reachability.url !== url) retarget(reachability, url);
			reachability.checkedAt = now;
			if (probe) applyProbe(reachability, probe, now);
			await manager.flush();
			return reachability.unreachableSince === null;
		});
	}
}
