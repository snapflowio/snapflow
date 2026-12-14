/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateInputValues,
	TemplatePublicPorts,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import { ExposureService } from '../../networking/services/exposure/exposure.service';
import { PublicPortReservationService } from '../../networking/services/exposure/public-port-reservation.service';
import { formatPortRanges } from '../../networking/utils/port-range.util';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateConflictException } from '../exceptions/template-conflict.exception';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';
import { templatePublicPortRequests } from '../utils/template-public-port.util';

export interface TemplatePublicPortOwner {
	readonly organizationId: string;
	readonly sandboxId: string;
}

@Injectable()
export class TemplatePublicPortService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly reservations: PublicPortReservationService,
		private readonly exposures: ExposureService
	) {}

	async assertChoosable(
		manifest: Pick<TemplateManifest, 'exposures'>,
		inputs: TemplateInputValues,
		publicPorts: TemplatePublicPorts,
		owner?: TemplatePublicPortOwner
	): Promise<void> {
		const requests = templatePublicPortRequests(manifest, inputs, publicPorts);
		if (requests.length === 0) return;
		const outside = requests.find(
			({ protocol, port }) => !this.reservations.isReservable(protocol, port)
		);
		if (outside) {
			throw new TemplateUnprocessableException(
				TemplateErrorCode.PUBLIC_PORTS_INVALID,
				`Public port ${outside.port} is outside the reserved ${outside.protocol.toUpperCase()} ports ${formatPortRanges(this.reservations.reservedRanges[outside.protocol])}.`
			);
		}
		const holders = await this.reservations.findHolders(
			this.entityManager,
			requests
		);
		const own = await this.ownExposureIds(owner);
		const taken = holders.find(({ exposureId }) => !own.has(exposureId));
		if (taken) {
			throw new TemplateConflictException(
				TemplateErrorCode.PUBLIC_PORT_UNAVAILABLE,
				`Public ${taken.protocol.toUpperCase()} port ${taken.port} is already in use. Choose another port.`
			);
		}
	}

	private async ownExposureIds(
		owner: TemplatePublicPortOwner | undefined
	): Promise<Set<string>> {
		if (!owner) return new Set();
		const exposures = await this.exposures.findAll(
			owner.organizationId,
			owner.sandboxId
		);
		return new Set(exposures.map(({ id }) => id));
	}
}
