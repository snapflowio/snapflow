/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ApiContext } from '../../core/api-resource';
import { type IdResolver, NamedHandle } from '../../core/scope';
import { ServiceBackup, ServiceBackups } from '../backups';
import { ServiceDomain, ServiceDomains } from '../domains';
import { ServiceSchedule, ServiceSchedules } from '../schedules';
import {
	ServiceVolumeArchive,
	ServiceVolumeArchives,
} from '../volume-archives';
import { ServiceApplication } from './applications';
import { ServiceBasicAuthUser, ServiceBasicAuthUsers } from './basic-auth';
import { ServiceCompose } from './compose';
import { ServiceContainer, ServiceContainers } from './containers';
import { ServiceDatabase } from './databases';
import { ServiceDeployments } from './deployments';
import { ServiceMetrics } from './metrics';
import { ServicePatch, ServicePatches } from './patches';
import { ServicePort, ServicePorts } from './ports';
import { ServicePreview, ServicePreviews } from './previews';
import { ServiceRedirect, ServiceRedirects } from './redirects';
import { ServiceRollback, ServiceRollbacks } from './rollbacks';
import { ServiceStorage } from './storage';

export abstract class ServiceResources extends NamedHandle {
	readonly deployments: ServiceDeployments;
	readonly metrics: ServiceMetrics;
	readonly domains: ServiceDomains;
	readonly ports: ServicePorts;
	readonly storage: ServiceStorage;
	readonly backups: ServiceBackups;
	readonly volumeBackups: ServiceVolumeArchives;
	readonly schedules: ServiceSchedules;
	readonly containers: ServiceContainers;
	readonly redirects: ServiceRedirects;
	readonly basicAuthUsers: ServiceBasicAuthUsers;
	readonly patches: ServicePatches;
	readonly previews: ServicePreviews;
	readonly rollbacks: ServiceRollbacks;
	readonly application: ServiceApplication;
	readonly compose: ServiceCompose;
	readonly database: ServiceDatabase;

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.deployments = new ServiceDeployments(context, scopeId);
		this.metrics = new ServiceMetrics(context, scopeId);
		this.domains = new ServiceDomains(context, scopeId);
		this.ports = new ServicePorts(context, scopeId);
		this.storage = new ServiceStorage(context, scopeId);
		this.backups = new ServiceBackups(context, scopeId);
		this.volumeBackups = new ServiceVolumeArchives(context, scopeId);
		this.schedules = new ServiceSchedules(context, scopeId);
		this.containers = new ServiceContainers(context, scopeId);
		this.redirects = new ServiceRedirects(context, scopeId);
		this.basicAuthUsers = new ServiceBasicAuthUsers(context, scopeId);
		this.patches = new ServicePatches(context, scopeId);
		this.previews = new ServicePreviews(context, scopeId);
		this.rollbacks = new ServiceRollbacks(context, scopeId);
		this.application = new ServiceApplication(context, scopeId);
		this.compose = new ServiceCompose(context, scopeId);
		this.database = new ServiceDatabase(context, scopeId);
	}

	domain(domainId: string): ServiceDomain {
		return new ServiceDomain(this.context, domainId);
	}

	port(portId: string): ServicePort {
		return new ServicePort(this.context, portId);
	}

	backup(backupId: string): ServiceBackup {
		return new ServiceBackup(this.context, backupId);
	}

	volumeBackup(volumeArchiveId: string): ServiceVolumeArchive {
		return new ServiceVolumeArchive(this.context, volumeArchiveId);
	}

	schedule(scheduleId: string): ServiceSchedule {
		return new ServiceSchedule(this.context, scheduleId);
	}

	container(name: string): ServiceContainer {
		return new ServiceContainer(this.context, this.scopeId, name);
	}

	redirect(redirectId: string): ServiceRedirect {
		return new ServiceRedirect(this.context, redirectId);
	}

	basicAuthUser(basicAuthId: string): ServiceBasicAuthUser {
		return new ServiceBasicAuthUser(this.context, basicAuthId);
	}

	patch(patchId: string): ServicePatch {
		return new ServicePatch(this.context, patchId);
	}

	preview(previewId: string): ServicePreview {
		return new ServicePreview(this.context, previewId);
	}

	rollback(rollbackId: string): ServiceRollback {
		return new ServiceRollback(this.context, rollbackId);
	}
}
