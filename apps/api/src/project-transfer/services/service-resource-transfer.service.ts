/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { HttpException, Injectable } from '@nestjs/common';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { domainRouteTaken } from '../../domain/queries/domain-route.query';
import { DomainService } from '../../domain/services/domain.service';
import { toServiceMaintenanceDto } from '../../service/dto/service-maintenance.dto';
import type { Service } from '../../service/entities/service.entity';
import { ServiceBasicAuthService } from '../../service/services/configuration/service-basic-auth.service';
import { ServiceMaintenanceService } from '../../service/services/configuration/service-maintenance.service';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import { ServicePortService } from '../../service/services/configuration/service-port.service';
import { ServiceRedirectService } from '../../service/services/configuration/service-redirect.service';
import { ServiceTagService } from '../../service/services/configuration/service-tag.service';
import { ServiceMountService } from '../../service/services/data/service-mount.service';
import { PROJECT_TRANSFER_WARNING } from '../constants/project-transfer.constants';
import type {
	ImportedServiceResources,
	ServiceResourceBundle,
} from '../dto/project-bundle.dto';
import { exportedTags } from '../utils/exported-tag.util';

type ServiceOwner = readonly [organizationId: string, serviceId: string];

@Injectable()
export class ServiceResourceTransferService {
	constructor(
		private readonly tags: ServiceTagService,
		private readonly mounts: ServiceMountService,
		private readonly ports: ServicePortService,
		private readonly redirects: ServiceRedirectService,
		private readonly basicAuth: ServiceBasicAuthService,
		private readonly patches: ServicePatchService,
		private readonly maintenance: ServiceMaintenanceService,
		private readonly domains: DomainService
	) {}

	async export({
		organizationId,
		id,
		kind,
	}: Service): Promise<ServiceResourceBundle> {
		const owner: ServiceOwner = [organizationId, id];
		const [
			tags,
			mounts,
			ports,
			redirects,
			basicAuth,
			patches,
			maintenance,
			domains,
		] = await Promise.all([
			this.tags.list(id),
			this.mounts.listForService(...owner),
			this.ports.listForService(...owner),
			this.redirects.listForService(...owner),
			this.basicAuth.listForService(...owner),
			this.patches.listForService(...owner),
			this.maintenance.find(...owner),
			this.domains.listForService(...owner),
		]);
		const ownPorts =
			kind === ServiceKind.DATABASE
				? []
				: ports.filter(({ declared }) => !declared);
		return {
			tags: exportedTags(tags),
			mounts: mounts.map((mount) => ({
				type: mount.type,
				volumeName: mount.volumeName ?? undefined,
				filePath: mount.filePath ?? undefined,
				content: mount.content ?? undefined,
				mountPath: mount.mountPath,
				serviceName: mount.serviceName ?? undefined,
			})),
			ports: ownPorts.map((port) => ({
				publishedPort: port.publishedPort,
				targetPort: port.targetPort,
				protocol: port.protocol,
				serviceName: port.serviceName ?? undefined,
			})),
			redirects: redirects.map(({ regex, replacement, permanent }) => ({
				regex,
				replacement,
				permanent,
			})),
			basicAuth: basicAuth.map(({ username, passwordHash }) => ({
				username,
				passwordHash,
			})),
			patches: patches.map(({ type, filePath, content, enabled }) => ({
				file: { type, filePath, content },
				enabled,
			})),
			maintenance: toServiceMaintenanceDto(maintenance),
			domains: domains.map((domain) => ({
				route: {
					host: domain.host,
					path: domain.path,
					internalPath: domain.internalPath,
					stripPath: domain.stripPath,
					port: domain.port,
					https: domain.https,
					noIndex: domain.noIndex,
					serviceName: domain.serviceName ?? undefined,
				},
				generated: domain.certificateType === DomainCertificateType.PLATFORM,
				enabled: domain.enabled,
			})),
		};
	}

	async import(
		manager: EntityManager,
		service: Service,
		resources: ImportedServiceResources,
		tagIds: ReadonlyMap<string, string>,
		warnings: string[]
	): Promise<void> {
		const { organizationId } = service;
		const owner: ServiceOwner = [organizationId, service.id];
		const serviceTagIds = resources.tags.flatMap(
			({ name }) => tagIds.get(name) ?? []
		);
		if (serviceTagIds.length > 0) {
			await this.tags.replace(...owner, serviceTagIds);
		}
		await this.importMounts(owner, resources.mounts);
		for (const port of resources.ports) {
			const { publishedPort } = await this.ports.create(...owner, port);
			if (port.publishedPort && publishedPort !== port.publishedPort) {
				warnings.push(
					PROJECT_TRANSFER_WARNING.portChanged(
						port.publishedPort,
						service.name,
						publishedPort
					)
				);
			}
		}
		for (const redirect of resources.redirects) {
			await this.redirects.create(...owner, redirect);
		}
		for (const credential of resources.basicAuth) {
			await this.basicAuth.createHashed(...owner, credential);
		}
		for (const { file, enabled } of resources.patches) {
			const { id } = await this.patches.create(...owner, file);
			if (!enabled) await this.patches.update(organizationId, id, { enabled });
		}
		if (resources.maintenance.enabled || resources.maintenance.html) {
			await this.maintenance.save(...owner, resources.maintenance);
		}
		for (const domain of resources.domains) {
			await this.importDomain(manager, service, domain, warnings);
		}
	}

	private async importMounts(
		owner: ServiceOwner,
		mounts: ImportedServiceResources['mounts']
	): Promise<void> {
		const [organizationId] = owner;
		const created = await this.mounts.listForService(...owner);
		for (const mount of mounts) {
			const existing = created.find(
				({ volumeName }) =>
					volumeName !== null && volumeName === mount.volumeName
			);
			if (existing) {
				await this.mounts.update(organizationId, existing.id, {
					mountPath: mount.mountPath,
				});
			} else {
				await this.mounts.create(...owner, mount);
			}
		}
	}

	private async importDomain(
		manager: EntityManager,
		{ organizationId, id, name }: Service,
		{ route, enabled }: ImportedServiceResources['domains'][number],
		warnings: string[]
	): Promise<void> {
		const taken =
			enabled && (await domainRouteTaken(manager, route.host, route.path));
		try {
			await this.domains.add(organizationId, id, route, enabled && !taken);
		} catch (error) {
			if (!(error instanceof HttpException)) throw error;
			warnings.push(
				PROJECT_TRANSFER_WARNING.domainSkipped(
					route.host,
					name,
					errorMessage(error)
				)
			);
			return;
		}
		if (taken) {
			warnings.push(PROJECT_TRANSFER_WARNING.domainDisabled(route.host, name));
		}
	}
}
