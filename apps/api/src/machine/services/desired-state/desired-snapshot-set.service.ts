/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Registry } from '../../../registry/entities/registry.entity';
import { RegistryLookupService } from '../../../registry/services/registry-lookup.service';
import { findRegistryByUrlMatch } from '../../../registry/utils/registry-match.util';
import { Snapshot } from '../../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../../snapshot/enums/snapshot-state.enum';
import { Workload } from '../../../workload/entities/workload.entity';
import { workloadImages } from '../../../workload/utils/runtime/workload-images.util';
import { MACHINE_QUALIFICATION_CANARY_SNAPSHOT } from '../../constants/machine-qualification.constants';
import type { DesiredImage } from '../../dto/contract/desired-image.dto';
import type { Machine } from '../../entities/machine.entity';
import { MachineSnapshotTarget } from '../../entities/machine-snapshot-target.entity';
import { MachineSnapshotTargetReason } from '../../enums/machine-snapshot-target-reason.enum';
import {
	type DesiredSnapshotSource,
	mergeDesiredSnapshots,
	type SnapshotDemand,
} from '../../utils/desired-state/desired-snapshot-set.util';
import { snapshotTemplatePreparation } from '../../utils/desired-state/snapshot-template.util';

const ANONYMOUS_SOURCE: DesiredSnapshotSource = { registry: {} };
const LOCAL_SOURCE: DesiredSnapshotSource = { local: {} };

type DesiredImageWorkload = Pick<
	Workload,
	'id' | 'runtimeSpec' | 'runtimeRegistries' | 'sourceImage'
>;

@Injectable()
export class DesiredSnapshotSetService {
	constructor(private readonly registryLookup: RegistryLookupService) {}

	machineWorkloads(
		manager: EntityManager,
		machineId: string
	): Promise<DesiredImageWorkload[]> {
		return manager.find(
			Workload,
			{ machineId, runtimeLifecycle: { $ne: null } },
			{ fields: ['id', 'runtimeSpec', 'runtimeRegistries', 'sourceImage'] }
		);
	}

	async forMachine(
		manager: EntityManager,
		machine: Pick<Machine, 'id'>,
		workloads: readonly DesiredImageWorkload[]
	): Promise<DesiredImage[]> {
		const demands = [
			...workloadDemands(workloads),
			...(await this.targetDemands(manager, machine)),
			{
				ref: MACHINE_QUALIFICATION_CANARY_SNAPSHOT,
				source: ANONYMOUS_SOURCE,
				template: null,
			},
		];
		const merged = mergeDesiredSnapshots(demands);
		const snapshots = await this.snapshotsByRef(manager, [...merged.keys()]);
		return [...merged.values()].map((demand) => {
			const snapshot = snapshots.get(demand.ref);
			const template =
				demand.template ??
				(snapshot ? snapshotTemplatePreparation(snapshot) : null);
			return {
				ref: demand.ref,
				digest: snapshot?.digest ?? undefined,
				...demand.source,
				template: template ?? undefined,
			};
		});
	}

	async refsForMachine(
		manager: EntityManager,
		machine: Pick<Machine, 'id'>
	): Promise<Set<string>> {
		const snapshots = await this.forMachine(
			manager,
			machine,
			await this.machineWorkloads(manager, machine.id)
		);
		return new Set(snapshots.map(({ ref }) => ref));
	}

	private async targetDemands(
		manager: EntityManager,
		machine: Pick<Machine, 'id'>
	): Promise<SnapshotDemand[]> {
		const targets = await manager.find(MachineSnapshotTarget, {
			machineId: machine.id,
		});
		const distributed = targets
			.filter(({ reason }) => reason === MachineSnapshotTargetReason.ORIGIN)
			.map(({ snapshotRef }) => snapshotRef);
		const registries =
			distributed.length > 0
				? await this.registryLookup.internalRegistries()
				: [];
		const published =
			distributed.length > 0
				? new Set((await this.snapshotsByRef(manager, distributed)).keys())
				: new Set<string>();
		const demands: SnapshotDemand[] = [];
		for (const target of targets) {
			const source = targetSource(target, registries, published);
			if (source) {
				demands.push({
					ref: target.snapshotRef,
					source,
					template: target.template,
				});
			}
		}
		return demands;
	}

	private async snapshotsByRef(
		manager: EntityManager,
		refs: readonly string[]
	): Promise<Map<string, Snapshot>> {
		const snapshots = await manager.find(
			Snapshot,
			{ ref: { $in: [...refs] }, state: { $ne: SnapshotState.REMOVING } },
			{ orderBy: { createdAt: 'ASC', id: 'ASC' } }
		);
		const byRef = new Map<string, Snapshot>();
		for (const snapshot of snapshots) {
			if (!snapshot.ref) continue;
			const current = byRef.get(snapshot.ref);
			if (current?.state === SnapshotState.ACTIVE && current.digest) continue;
			if (!current || snapshot.state === SnapshotState.ACTIVE) {
				byRef.set(snapshot.ref, snapshot);
			}
		}
		return byRef;
	}
}

function workloadSource(
	workload: DesiredImageWorkload,
	ref: string
): DesiredSnapshotSource {
	const registryId = workload.runtimeRegistries?.[ref];
	if (registryId) return { registry: { registryId } };
	return workload.sourceImage ? ANONYMOUS_SOURCE : LOCAL_SOURCE;
}

function workloadDemands(
	workloads: readonly DesiredImageWorkload[]
): SnapshotDemand[] {
	return workloads.flatMap((workload) =>
		workloadImages(workload.runtimeSpec).map((ref) => ({
			ref,
			source: workloadSource(workload, ref),
			template: null,
		}))
	);
}

function targetSource(
	target: MachineSnapshotTarget,
	registries: readonly Registry[],
	published: ReadonlySet<string>
): DesiredSnapshotSource | null {
	if (target.reason === MachineSnapshotTargetReason.BUILD_CACHE) {
		return LOCAL_SOURCE;
	}
	if (target.reason === MachineSnapshotTargetReason.ROLLOUT) {
		return target.registryId
			? { registry: { registryId: target.registryId } }
			: ANONYMOUS_SOURCE;
	}
	const registry = findRegistryByUrlMatch(registries, target.snapshotRef);
	return registry && published.has(target.snapshotRef)
		? { registry: { registryId: registry.id } }
		: null;
}
