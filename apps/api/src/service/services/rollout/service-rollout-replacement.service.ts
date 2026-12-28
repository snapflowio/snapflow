/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import { VolumeState } from '../../../volume/enums/volume-state.enum';
import { grownSizeGiB } from '../../../volume/utils/volume-size.util';
import {
	DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
	SERVICE_ROLLOUT_LOG,
} from '../../constants/service.constants';
import { DataMoveSource } from '../../enums/data-move-source.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { Rollout } from '../../types/service-rollout.types';
import { podImages } from '../../utils/rollout/service-release.util';
import { ServiceDataCheckpointService } from '../data/service-data-checkpoint.service';
import { ServiceDataVolumeService } from '../data/service-data-volume.service';
import { ServiceImageDownloadService } from '../data/service-image-download.service';
import { ServicePlacementService } from '../relocation/service-placement.service';
import { ServiceReplicaService } from '../runtime/service-replica.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';

@Injectable()
export class ServiceRolloutReplacementService {
	constructor(
		private readonly workloads: ServiceWorkloadService,
		private readonly replicas: ServiceReplicaService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly placements: ServicePlacementService,
		private readonly images: ServiceImageDownloadService,
		private readonly dataCheckpoints: ServiceDataCheckpointService,
		private readonly dataVolumes: ServiceDataVolumeService
	) {}

	async choosePlacement(rollout: Rollout): Promise<Rollout> {
		const { service, placement, plan, dataMove, record, run } = rollout;
		if (dataMove) {
			await this.dataVolumes.assertRecoverable(dataMove, run.deploymentId);
		}
		const untouched = await this.workloads.areLive(
			service.id,
			record.previousWorkloadIds
		);
		const unsettled = dataMove !== null && placement.machineId === null;
		if (!untouched && !unsettled) return rollout;
		const machineId = await this.assertReplaceable(rollout);
		if (!unsettled) {
			await this.downloadImages(rollout);
			return rollout;
		}
		const settledPlacement = await this.placements.settle(
			service,
			placement,
			record,
			machineId
		);
		const staysHome =
			dataMove.source === DataMoveSource.LIVE &&
			dataMove.volume.homeMachineId === settledPlacement.machineId;
		const settled = {
			...rollout,
			placement: settledPlacement,
			plan: { ...plan, placement: settledPlacement },
			dataMove: staysHome ? null : dataMove,
		};
		if (settledPlacement.machineId !== machineId) {
			await this.assertReplaceable(settled);
		}
		await this.downloadImages(settled);
		return settled;
	}

	private assertReplaceable({
		service,
		replicas,
		plan,
		previous,
		dataMove,
	}: Rollout): Promise<string> {
		return dataMove
			? this.replicas.assertReplaceable(
					service,
					replicas,
					{ ...plan, dataVolume: null },
					previous,
					{
						newVolumeGiB: grownSizeGiB(dataMove.volume),
						movedVolumeId: dataMove.volume.id,
					}
				)
			: this.replicas.assertReplaceable(service, replicas, plan, previous);
	}

	async moveData(rollout: Rollout): Promise<Rollout> {
		const { dataVolume, dataMove, placement, record, run } = rollout;
		if (dataMove && placement.machineId) {
			await this.dataCheckpoints.move(
				record,
				dataMove,
				placement.machineId,
				run
			);
		} else if (dataVolume) {
			if (dataVolume.state !== VolumeState.READY) {
				await run.log([SERVICE_ROLLOUT_LOG.awaitingData]);
			}
			await this.dataCheckpoints.awaitReady(dataVolume.id, run);
		}
		return rollout;
	}

	async stopPrevious({ dataVolume, previous, run }: Rollout): Promise<void> {
		const targetSizeGiB = dataVolume?.targetSizeGiB;
		await run.log([
			SERVICE_ROLLOUT_LOG.stoppingPrevious(previous.length),
			...(targetSizeGiB
				? [SERVICE_ROLLOUT_LOG.growingData(targetSizeGiB)]
				: []),
		]);
		await this.lifecycle.destroyAndWait(
			previous,
			dataVolume?.id ?? null,
			DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			run.signal
		);
		await run.log([SERVICE_ROLLOUT_LOG.previousStopped]);
		if (dataVolume && targetSizeGiB) {
			await this.dataVolumes.assertGrown(dataVolume.id, targetSizeGiB);
		}
	}

	private async downloadImages({
		release,
		placement,
		previous,
		run,
	}: Rollout): Promise<void> {
		const machineId = placement.machineId ?? previous[0]?.machineId;
		if (!machineId) return;
		const missing = await this.images.missing(
			machineId,
			podImages(release.pod)
		);
		for (const image of missing) {
			await run.log([SERVICE_ROLLOUT_LOG.downloadingImageAhead(image)]);
			await this.images.download(
				{ machineId, image, registryId: release.registries[image] ?? null },
				run.signal
			);
			await run.log([SERVICE_ROLLOUT_LOG.imageDownloaded]);
		}
	}

	async saveData({
		release,
		plan,
		dataMove,
		record,
		run,
	}: Rollout): Promise<void> {
		if (dataMove || !release.changesDataFormat || !plan.dataVolume) return;
		await run.log([SERVICE_ROLLOUT_LOG.savingData]);
		try {
			await this.dataCheckpoints.save(record, plan.dataVolume.id, run);
		} catch (error) {
			if (isDeploymentResumable(error, run.interruption)) throw error;
			run.signal.throwIfAborted();
			throw SERVICE_ERRORS.dataNotSaved(errorMessage(error));
		}
	}
}
