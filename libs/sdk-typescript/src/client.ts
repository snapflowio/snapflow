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

import { ApiKey } from './account/api-keys';
import { AuditLogs } from './account/audit-logs';
import {
	NotificationChannel,
	NotificationChannels,
} from './account/notification-channels';
import { Organization } from './account/organization';
import { Users } from './account/users';
import { Billing } from './billing/billing';
import type { ApiContext } from './core/api-resource';
import { type ClientOptions, createApiContext } from './core/client-options';
import { knownId } from './core/scope';
import { Host } from './marketplace/host';
import { Listing, Listings } from './marketplace/listings';
import { Machine, Machines } from './marketplace/machines';
import { Backups } from './paas/backups';
import { Deployment, Deployments } from './paas/deployments';
import { Destination, Destinations } from './paas/destinations';
import { Domains } from './paas/domains';
import { GitProvider, GitProviders } from './paas/git-providers';
import { type Project, Projects, projectByName } from './paas/projects';
import { Service } from './paas/services/service';
import { Services } from './paas/services/services';
import { SshKey, SshKeys, SshKnownHost, SshKnownHosts } from './paas/ssh-keys';
import { Tag, Tags } from './paas/tags';
import { Template, Templates } from './paas/templates';
import { VolumeArchives } from './paas/volume-archives';
import { Registries, Registry } from './registries';
import { type Sandbox, sandboxByName } from './sandbox/sandbox';
import { Sandboxes } from './sandbox/sandboxes';
import { Secret, Secrets } from './secrets';
import { SettlementService } from './settlement/settlement';
import { type Snapshot, Snapshots, snapshotByName } from './snapshot/snapshots';
import { type Volume, Volumes, volumeByName } from './volumes';
import { Webhook, Webhooks } from './webhooks/webhooks';

export class Snapflow {
	readonly sandboxes: Sandboxes;
	readonly snapshots: Snapshots;
	readonly volumes: Volumes;
	readonly secrets: Secrets;
	readonly registries: Registries;
	readonly projects: Projects;
	readonly services: Services;
	readonly deployments: Deployments;
	readonly domains: Domains;
	readonly backups: Backups;
	readonly volumeArchives: VolumeArchives;
	readonly destinations: Destinations;
	readonly templates: Templates;
	readonly gitProviders: GitProviders;
	readonly sshKeys: SshKeys;
	readonly sshKnownHosts: SshKnownHosts;
	readonly tags: Tags;
	readonly webhooks: Webhooks;
	readonly notificationChannels: NotificationChannels;
	readonly machines: Machines;
	readonly listings: Listings;
	readonly host: Host;
	readonly billing: Billing;
	readonly settlement: SettlementService;
	readonly organization: Organization;
	readonly users: Users;
	readonly auditLogs: AuditLogs;

	private readonly context: ApiContext;

	constructor(options: ClientOptions = {}) {
		const context = createApiContext(options);
		this.context = context;
		this.sandboxes = new Sandboxes(context);
		this.snapshots = new Snapshots(context);
		this.volumes = new Volumes(context);
		this.secrets = new Secrets(context);
		this.registries = new Registries(context);
		this.projects = new Projects(context);
		this.services = new Services(context);
		this.deployments = new Deployments(context);
		this.domains = new Domains(context);
		this.backups = new Backups(context);
		this.volumeArchives = new VolumeArchives(context);
		this.destinations = new Destinations(context);
		this.templates = new Templates(context);
		this.gitProviders = new GitProviders(context);
		this.sshKeys = new SshKeys(context);
		this.sshKnownHosts = new SshKnownHosts(context);
		this.tags = new Tags(context);
		this.webhooks = new Webhooks(context);
		this.notificationChannels = new NotificationChannels(context);
		this.machines = new Machines(context);
		this.listings = new Listings(context);
		this.host = new Host(context);
		this.billing = new Billing(context);
		this.settlement = new SettlementService(context);
		this.organization = new Organization(context);
		this.users = new Users(context);
		this.auditLogs = new AuditLogs(context);
	}

	sandbox(nameOrId: string): Sandbox {
		return sandboxByName(this.context, nameOrId);
	}

	snapshot(nameOrId: string): Snapshot {
		return snapshotByName(this.context, nameOrId);
	}

	volume(nameOrId: string): Volume {
		return volumeByName(this.context, nameOrId);
	}

	secret(secretId: string): Secret {
		return new Secret(this.context, secretId);
	}

	registry(registryId: string): Registry {
		return new Registry(this.context, registryId);
	}

	project(nameOrId: string): Project {
		return projectByName(this.context, nameOrId);
	}

	service(serviceId: string): Service {
		return new Service(this.context, knownId(serviceId));
	}

	deployment(deploymentId: string): Deployment {
		return new Deployment(this.context, deploymentId);
	}

	destination(destinationId: string): Destination {
		return new Destination(this.context, destinationId);
	}

	template(templateId: string): Template {
		return new Template(this.context, templateId);
	}

	gitProvider(gitProviderId: string): GitProvider {
		return new GitProvider(this.context, gitProviderId);
	}

	sshKey(sshKeyId: string): SshKey {
		return new SshKey(this.context, sshKeyId);
	}

	sshKnownHost(knownHostId: string): SshKnownHost {
		return new SshKnownHost(this.context, knownHostId);
	}

	tag(tagId: string): Tag {
		return new Tag(this.context, tagId);
	}

	webhook(endpointId: string): Webhook {
		return new Webhook(this.context, endpointId);
	}

	notificationChannel(channelId: string): NotificationChannel {
		return new NotificationChannel(this.context, channelId);
	}

	machine(machineId: string): Machine {
		return new Machine(this.context, machineId);
	}

	listing(machineId: string): Listing {
		return new Listing(this.context, machineId);
	}

	apiKey(apiKeyId: string): ApiKey {
		return new ApiKey(this.context, apiKeyId);
	}
}
