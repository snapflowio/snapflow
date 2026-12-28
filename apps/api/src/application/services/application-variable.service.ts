/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { DOMAIN_DEFAULTS } from '@snapflow/schemas/domain/constants/domain.constants';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { Domain } from '../../domain/entities/domain.entity';
import { domainUrl } from '../../domain/utils/domain-url.util';
import { SERVICE_VARIABLE } from '../../service/constants/service.constants';
import type { Service } from '../../service/entities/service.entity';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import { parseDotenv } from '../../service/utils/env/env-resolution.util';
import { Application } from '../entities/application.entity';
import { portVariables } from '../utils/application-port.util';

type Variables = Readonly<Record<string, string>>;

const DOMAIN_ORDER = { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } as const;

@Injectable()
export class ApplicationVariableService implements OnModuleInit {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly kinds: ServiceKindRegistry,
		private readonly cipher: ServiceSecretCipher
	) {}

	onModuleInit(): void {
		this.kinds.registerRuntime(ServiceKind.APPLICATION, async (service) => ({
			defaults: await this.port(service.id),
			env: this.definesUrl(service) ? {} : await this.url(service.id),
		}));
	}

	async domainPort(serviceId: string): Promise<number | null> {
		const domain = await this.entityManager
			.fork()
			.findOne(Domain, { serviceId, enabled: true }, { orderBy: DOMAIN_ORDER });
		return domain?.port ?? null;
	}

	private async port(serviceId: string): Promise<Variables> {
		const application = await this.entityManager
			.fork()
			.findOneOrFail(Application, { service: serviceId });
		return portVariables(
			application,
			(await this.domainPort(serviceId)) ?? DOMAIN_DEFAULTS.PORT
		);
	}

	async url(serviceId: string): Promise<Variables> {
		const domain = await this.entityManager.fork().findOne(
			Domain,
			{
				serviceId,
				enabled: true,
				verificationState: DomainVerificationState.ACTIVE,
			},
			{ orderBy: DOMAIN_ORDER }
		);
		return domain ? { [SERVICE_VARIABLE.URL]: domainUrl(domain) } : {};
	}

	private definesUrl(service: Service): boolean {
		return Object.hasOwn(
			parseDotenv(
				this.cipher.open(service, ServiceSecretField.ENV, service.encryptedEnv)
			),
			SERVICE_VARIABLE.URL
		);
	}
}
