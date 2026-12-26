/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { AdministratorBootstrapService } from '../../auth/services/administrator-bootstrap.service';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { AcceptableLegalAcceptanceKind } from '../../legal/constants/legal-acceptance.constants';
import { LegalAcceptanceService } from '../../legal/services/legal-acceptance.service';
import { NETWORK_PROTOCOL } from '../../networking/enums/network-protocol.enum';
import { EdgeService } from '../../networking/services/edge/edge.service';
import { RegistryService } from '../../registry/services/registry.service';
import { SettingsService } from '../../settings/services/settings.service';
import { UserService } from '../../user/services/user.service';
import {
	DEVELOPMENT_EDGE,
	DEVELOPMENT_REGISTRY,
	DEVELOPMENT_SEED_SETTINGS,
} from '../constants/development-seed.constants';
import { developmentAdministrator } from '../utils/development-administrator.util';

const DEVELOPMENT_EDGE_PROTOCOLS = [
	NETWORK_PROTOCOL.HTTP,
	NETWORK_PROTOCOL.TCP,
	NETWORK_PROTOCOL.UDP,
];

@Injectable()
export class DevelopmentSeedService {
	private readonly logger = new Logger(DevelopmentSeedService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly edges: EdgeService,
		private readonly registries: RegistryService,
		private readonly config: TypedConfigService,
		private readonly administrators: AdministratorBootstrapService,
		private readonly users: UserService,
		private readonly legalAcceptances: LegalAcceptanceService
	) {}

	async apply(): Promise<void> {
		const administrator = developmentAdministrator(
			this.config.get('development').administratorEmail
		);
		if (await this.administrators.createFirst(administrator)) {
			this.logger.log(
				`Development administrator ${administrator.email} created`
			);
		}
		await this.acceptAdministratorTerms(administrator.email);
		await this.ensureRegistry();
		if (await this.settings.applyFirstRun(DEVELOPMENT_SEED_SETTINGS)) {
			this.logger.log('Development settings applied');
		}
		const { edgeEnrollmentSecret } = this.config.get('development');
		if (!edgeEnrollmentSecret) {
			throw new Error(
				'apps/api/.env must set SNAPFLOW_DEVELOPMENT_EDGE_ENROLLMENT_SECRET'
			);
		}
		await this.enrollEdge(edgeEnrollmentSecret);
	}

	private async acceptAdministratorTerms(email: string): Promise<void> {
		const administrator = await this.users.findOneByEmail(email);
		if (
			administrator &&
			(await this.legalAcceptances.ensureCurrent(
				administrator.id,
				AcceptableLegalAcceptanceKind.TERMS,
				null
			))
		) {
			this.logger.log('Development administrator accepted the current Terms');
		}
	}

	private async ensureRegistry(): Promise<void> {
		const registries = await this.registries.findPlatformRegistries();
		if (
			registries.some(
				({ registryUrl }) => registryUrl === DEVELOPMENT_REGISTRY.registryUrl
			)
		)
			return;
		await this.entityManager.transactional((manager) =>
			this.registries.createPlatformRegistry(DEVELOPMENT_REGISTRY, manager)
		);
		this.logger.log(
			`Development registry ${DEVELOPMENT_REGISTRY.registryUrl} added`
		);
	}

	private async enrollEdge(enrollmentSecret: string): Promise<void> {
		const awaitingEnrollment = await this.edges.ensureDevelopmentEnrollment({
			id: DEVELOPMENT_EDGE.id,
			enrollmentSecret,
			name: DEVELOPMENT_EDGE.name,
			publicHost: DEVELOPMENT_EDGE.publicHost,
			tunnelAddress: DEVELOPMENT_EDGE.tunnelAddress,
			publicAddresses: [
				{
					host: DEVELOPMENT_EDGE.publicHost,
					address: DEVELOPMENT_EDGE.loopbackAddress,
					protocols: DEVELOPMENT_EDGE_PROTOCOLS,
				},
			],
			portInventory: {
				tcp: [DEVELOPMENT_EDGE.portRange],
				udp: [DEVELOPMENT_EDGE.portRange],
			},
			supportedProtocols: DEVELOPMENT_EDGE_PROTOCOLS,
		});
		this.logger.log(
			awaitingEnrollment
				? `Development Edge ${DEVELOPMENT_EDGE.id} is ready for enrollment`
				: `Development Edge ${DEVELOPMENT_EDGE.id} is already enrolled`
		);
	}
}
