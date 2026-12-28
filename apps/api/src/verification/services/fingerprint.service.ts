/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineMarketplaceService } from '../../marketplace/services/machine-marketplace.service';
import { MachineFingerprintComponent } from '../entities/machine-fingerprint-component.entity';
import { VerificationReviewKind } from '../enums/verification-review-kind.enum';
import { bannedHardwareMatches } from '../queries/banned-hardware.query';
import { machinesSharingFingerprints } from '../queries/fingerprint.query';
import type { FingerprintDigest } from '../utils/inventory-digest.util';
import { VerificationReviewService } from './verification-review.service';

@Injectable()
export class FingerprintService {
	constructor(
		private readonly reviews: VerificationReviewService,
		private readonly machines: MachineMarketplaceService
	) {}

	async record(
		manager: EntityManager,
		machineId: string,
		fingerprints: readonly FingerprintDigest[],
		benchmarkId: string
	): Promise<boolean> {
		await this.replace(manager, machineId, fingerprints);
		await this.holdBannedHardware(
			manager,
			machineId,
			fingerprints,
			benchmarkId
		);
		const conflicting = await machinesSharingFingerprints(
			manager,
			machineId,
			fingerprints
		);
		const machine = await manager.findOneOrFail(
			Machine,
			{ id: machineId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const cleared = new Set(machine.fingerprintClearedMachineIds);
		machine.fingerprintConflict = conflicting.some((id) => !cleared.has(id));
		if (machine.fingerprintConflict) {
			await this.reviews.open(
				manager,
				machineId,
				VerificationReviewKind.FINGERPRINT_CONFLICT,
				benchmarkId
			);
		}
		await manager.flush();
		return machine.fingerprintConflict;
	}

	private async holdBannedHardware(
		manager: EntityManager,
		machineId: string,
		fingerprints: readonly FingerprintDigest[],
		benchmarkId: string
	): Promise<void> {
		const banned = await bannedHardwareMatches(manager, fingerprints);
		if (banned.every((ban) => ban.machineId === machineId)) return;
		const kind = VerificationReviewKind.BANNED_HARDWARE_REPORTED;
		await this.machines.restrict(manager, machineId, kind);
		await this.reviews.open(manager, machineId, kind, benchmarkId);
	}

	private async replace(
		manager: EntityManager,
		machineId: string,
		fingerprints: readonly FingerprintDigest[]
	): Promise<void> {
		await manager.nativeDelete(MachineFingerprintComponent, { machineId });
		const unique = new Map(
			fingerprints.map((fingerprint) => [
				`${fingerprint.kind}:${fingerprint.valueDigest}`,
				fingerprint,
			])
		);
		manager.persist(
			[...unique.values()].map(({ kind, valueDigest }) => {
				const component = new MachineFingerprintComponent();
				component.machineId = machineId;
				component.kind = kind;
				component.valueDigest = valueDigest;
				return component;
			})
		);
		await manager.flush();
	}
}
