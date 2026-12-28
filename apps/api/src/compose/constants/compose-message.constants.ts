/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { WORKLOAD_POD_LIMITS } from '../../workload/constants/workload-pod.constants';

export const COMPOSE_PROBLEMS = {
	secretsChanged:
		'it was prepared with a secret that its variables no longer use. Deploy again to read it with the current variables.',
	noServices: 'it defines no services',
	tooManyServices: (count: number) =>
		`it runs ${count} services and a project can run ${WORKLOAD_POD_LIMITS.maximumContainers}`,
	noImage: (service: string) => `${service} has no image and no build section`,
	buildNeedsRepository: (service: string) =>
		`${service} builds an image from files. Use a git source, or put the Dockerfile in dockerfile_inline`,
	buildContext: (service: string, context: string) =>
		`${service} builds from ${context}, which is not inside the repository`,
	buildReference: (service: string, url: string, reference: string) =>
		`${service} builds from ${reference} of ${url}, which is not a branch, tag or full commit of the repository`,
	hostBind: (service: string, source: string) =>
		`${service} mounts the system path ${source} of the host, which is not available`,
	hostFile: (service: string, source: string) =>
		`${service} mounts the file ${source} of the host. Add it as a file mount and mount it from ../files/ instead`,
	sourceFileMissing: (service: string, path: string) =>
		`${service} mounts the file ${path}, which does not exist. Add it to the repository, or add it as a file mount and mount it from ../files/`,
	volumeDriver: (volume: string) =>
		`the volume ${volume} uses driver options, which are not available`,
	externalReference: (kind: string, name: string) =>
		`the external ${kind} ${name} is not available`,
	referenceUnknown: (service: string, kind: string, name: string) =>
		`${service} uses the ${kind} ${name}, which has no content`,
	fileMissing: (kind: string, name: string) =>
		`the file of the ${kind} ${name} does not exist`,
	fileNotText: (path: string) => `${path} is not a text file`,
	buildSecretNotText: (service: string, name: string) =>
		`the build of ${service} uses the secret ${name}, which is not a text file`,
	mountTarget: (service: string, target: string) =>
		`${service} mounts something on ${target}, which is not an absolute path below /`,
	mountKind: (service: string, kind: string) =>
		`${service} uses a ${kind} mount, which is not available`,
	devices: (service: string) =>
		`${service} uses host devices, which are not available`,
	gpu: (service: string) =>
		`${service} asks for a GPU, add one to the project under Resources`,
	gpuPrivileges: (service: string) =>
		`${service} asks for privileged mode or a capability such as SYS_ADMIN, which a project with a GPU cannot have`,
	gpuDocker: (service: string) =>
		`${service} mounts the Docker socket, which a project with a GPU cannot have`,
	networkMode: (service: string, mode: string) =>
		`${service} uses network_mode ${mode}, which is not available`,
	processNamespace: (service: string) =>
		`${service} uses the process list of the host, which is not available`,
	replicas: (service: string) =>
		`${service} runs several replicas, a project runs each service once`,
	portProtocol: (service: string, protocol: string) =>
		`${service} publishes a ${protocol} port, only tcp and udp are available`,
	tooManyPorts: `its services listen on more than ${WORKLOAD_POD_LIMITS.maximumPorts} ports, shorten the port ranges`,
	tooManyPublishedPorts: (count: number) =>
		`it needs ${count} public ports together with the ports you added and a project can have ${SERVICE_PORT_LIMITS.MAXIMUM_PORTS_PER_SERVICE}`,
	stopSignal: (service: string, signal: string) =>
		`${service} uses the stop signal ${signal}, which is not available`,
	dependencyUnhealthy: (service: string, dependency: string) =>
		`${service} waits until ${dependency} is healthy, but ${dependency} has no health check`,
	setting: (path: string, message: string) => `${path}: ${message}`,
} as const;

export const COMPOSE_WARNINGS = {
	ignoredKeys: (service: string, keys: readonly string[]) =>
		`${service}: ${keys.join(', ')} ${keys.length === 1 ? 'is' : 'are'} not supported and ignored`,
	networks:
		'The services share one private network. The separate networks of the file are ignored',
	pullPolicy: (service: string) =>
		`${service}: pull_policy is ignored. Every deployment uses the newest image of the tag`,
	resourceLimits: (service: string) =>
		`${service}: resource limits are ignored. Set the size of the project under Resources`,
	tmpfsSize: (service: string, target: string) =>
		`${service}: the size of the temporary directory ${target} is ignored`,
	timeZone: (service: string, path: string) =>
		`${service}: ${path} is not mounted from the host. Set the TZ variable to change the time zone`,
	hostFolder: (service: string, source: string) =>
		`${service}: ${source} is not mounted from the host. It is a volume of the project that starts empty`,
	hostNetwork: (service: string) =>
		`${service}: network_mode host is not available, the service uses the network of the project`,
	externalVolume: (volume: string) =>
		`The external volume ${volume} is created for this project`,
	hostGateway: (service: string, name: string) =>
		`${service}: the host name ${name} is ignored because there is no Docker host`,
	mountWithoutService: (path: string) =>
		`The mount on ${path} is ignored. Choose the service it belongs to`,
	mountUnknownService: (path: string, service: string) =>
		`The mount on ${path} is ignored because the file has no service ${service}`,
	routeUnknownService: (service: string, port: number) =>
		`Port ${port} of ${service} gets no traffic because the file has no service ${service}`,
	portPublishedAgain: (service: string, port: number) =>
		`${service}: port ${port} is published more than once. Only the first public port is opened`,
	writableFile: (service: string, target: string) =>
		`${service}: changes the app makes to ${target} are lost when the project restarts. Mount its directory to keep them`,
	variableUnset: (name: string) =>
		`The variable ${name} is not set, so \${${name}} in the variables became empty`,
	stopsWhenDone:
		'No service has a restart policy, so the project stays stopped after it ends. Add restart: unless-stopped to keep it running',
} as const;
