/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SERVICE_MOUNT_LIMITS } from '@snapflow/schemas/service/constants/service-mount.constants';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import {
	type CreateServiceMountDto,
	mountSourceIssue,
	type UpdateServiceMountDto,
} from '../../dto/service-mount.dto';
import type { Service } from '../../entities/service.entity';
import { ServiceMount } from '../../entities/service-mount.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { OpenedServiceMount } from '../../types/service-mount.types';
import type { TextRenaming } from '../../utils/naming/app-name-renaming.util';
import {
	type LockedServiceChild,
	lockServiceChild,
} from '../../utils/service-child.util';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../configuration/service-secret-cipher.service';
import { ServiceService } from '../service.service';

const CONTENT_ENCODING = 'utf8';

@Injectable()
export class ServiceMountService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly cipher: ServiceSecretCipher
	) {}

	async list(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<OpenedServiceMount[]> {
		const mounts = await manager.find(
			ServiceMount,
			{ organizationId, serviceId },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		return mounts.map((mount) => this.opened(mount));
	}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<OpenedServiceMount[]> {
		return this.list(this.entityManager, organizationId, serviceId);
	}

	async copy(
		manager: EntityManager,
		source: Service,
		copy: Service,
		rename: TextRenaming
	): Promise<void> {
		const { organizationId } = copy;
		const mounts = await this.list(manager, source.organizationId, source.id);
		for (const mount of mounts) {
			const id = randomUUID();
			manager.create(ServiceMount, {
				id,
				organizationId,
				serviceId: copy.id,
				type: mount.type,
				volumeName: mount.volumeName,
				filePath: mount.filePath,
				encryptedContent: this.sealed(
					{ id, organizationId },
					rename(mount.content)
				),
				mountPath: mount.mountPath,
				serviceName: mount.serviceName,
				createdAt: mount.createdAt,
			});
		}
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateServiceMountDto
	): Promise<OpenedServiceMount> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			const mounts = await this.list(manager, organizationId, service.id);
			if (mounts.length >= SERVICE_MOUNT_LIMITS.MAXIMUM_MOUNTS_PER_SERVICE) {
				throw SERVICE_ERRORS.tooManyMounts();
			}
			assertMountPathFree(mounts, input);
			const id = randomUUID();
			const { content, ...location } = mountSource(input);
			assertFileMountsFit([...mounts, { content }]);
			const mount = manager.create(ServiceMount, {
				id,
				organizationId,
				serviceId: service.id,
				type: input.type,
				mountPath: input.mountPath,
				serviceName: input.serviceName ?? null,
				encryptedContent: this.sealed({ id, organizationId }, content),
				...location,
			});
			await manager.flush();
			return this.opened(mount);
		});
	}

	update(
		organizationId: string,
		mountId: string,
		input: UpdateServiceMountDto
	): Promise<OpenedServiceMount> {
		return this.entityManager.transactional(async (manager) => {
			const { child: mount } = await this.lock(
				manager,
				organizationId,
				mountId
			);
			const current = this.opened(mount);
			if (
				input.expectedContent !== undefined &&
				input.expectedContent !== current.content
			) {
				throw SERVICE_ERRORS.mountContentChanged();
			}
			const merged = {
				type: input.type ?? mount.type,
				volumeName: input.volumeName ?? mount.volumeName,
				filePath: input.filePath ?? mount.filePath,
				content: input.content ?? current.content,
			};
			const issue = mountSourceIssue(merged);
			if (issue) throw SERVICE_ERRORS.mountInvalid(issue.message);
			const { content, ...location } = mountSource(merged);
			const target = {
				mountPath: input.mountPath ?? mount.mountPath,
				serviceName:
					input.serviceName === undefined
						? mount.serviceName
						: input.serviceName,
			};
			const others = (
				await this.list(manager, organizationId, mount.serviceId)
			).filter(({ id }) => id !== mount.id);
			assertMountPathFree(others, target);
			assertFileMountsFit([...others, { content }]);
			Object.assign(mount, {
				type: merged.type,
				encryptedContent: this.sealed(mount, content),
				...target,
				...location,
			});
			await manager.flush();
			return this.opened(mount);
		});
	}

	remove(organizationId: string, mountId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const { child: mount } = await this.lock(
				manager,
				organizationId,
				mountId
			);
			await manager.remove(mount).flush();
		});
	}

	private opened({
		encryptedContent,
		...mount
	}: ServiceMount): OpenedServiceMount {
		return {
			...mount,
			content:
				mount.type === ServiceMountType.FILE
					? this.cipher.open(
							mount,
							ServiceSecretField.MOUNT_CONTENT,
							encryptedContent
						)
					: null,
		};
	}

	private sealed(
		mount: Pick<ServiceMount, 'id' | 'organizationId'>,
		content: string | null
	): string | null {
		return this.cipher.seal(
			mount,
			ServiceSecretField.MOUNT_CONTENT,
			content ?? ''
		);
	}

	private lock(
		manager: EntityManager,
		organizationId: string,
		mountId: string
	): Promise<LockedServiceChild<ServiceMount>> {
		return lockServiceChild(manager, this.services, {
			entity: ServiceMount,
			where: { id: mountId, organizationId },
			notFound: SERVICE_ERRORS.mountNotFound,
		});
	}
}

function mountSource(input: {
	type: ServiceMountType;
	volumeName?: string | null;
	filePath?: string | null;
	content?: string | null;
}): Pick<OpenedServiceMount, 'volumeName' | 'filePath' | 'content'> {
	if (input.type === ServiceMountType.VOLUME) {
		return {
			volumeName: input.volumeName ?? null,
			filePath: null,
			content: null,
		};
	}
	return {
		volumeName: null,
		filePath: input.filePath ?? null,
		content: input.content ?? '',
	};
}

function assertMountPathFree(
	mounts: readonly Pick<ServiceMount, 'mountPath' | 'serviceName'>[],
	{
		mountPath,
		serviceName,
	}: Pick<CreateServiceMountDto, 'mountPath'> & { serviceName?: string | null }
): void {
	const taken = mounts.some(
		(mount) =>
			mount.mountPath === mountPath &&
			mount.serviceName === (serviceName ?? null)
	);
	if (taken) throw SERVICE_ERRORS.mountPathTaken(mountPath);
}

function assertFileMountsFit(
	mounts: readonly Pick<OpenedServiceMount, 'content'>[]
): void {
	const bytes = mounts.reduce(
		(total, mount) =>
			total + Buffer.byteLength(mount.content ?? '', CONTENT_ENCODING),
		0
	);
	if (bytes > SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES) {
		throw SERVICE_ERRORS.fileMountsTooLarge();
	}
}
