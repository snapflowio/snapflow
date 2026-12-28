// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package instances

import (
	"context"
	"fmt"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	dockerDiskStorageDivisor = 2
	minimumDockerStorageGiB  = 2
)

func multiContainerCapabilities() []guest.Feature {
	return []guest.Feature{guest.FeatureDocker, guest.FeatureGPU}
}

func validatePodCapabilities(request microvm.CreateRequest) error {
	if len(request.Pod.Containers) > 1 {
		for _, capability := range request.Capabilities {
			if !slices.Contains(multiContainerCapabilities(), capability) {
				return microvm.Errorf(
					microvm.CodeInvalidRequest, operationCreate,
					"guest capability %q needs a pod of one container, the pod has %d", capability, len(request.Pod.Containers),
				)
			}
		}
	}
	docker := slices.Contains(request.Capabilities, guest.FeatureDocker)
	if docker && request.StorageQuota < minimumDockerStorageGiB {
		return microvm.Errorf(
			microvm.CodeInvalidRequest, operationCreate,
			"the Docker engine needs at least %d GiB of storage, the request has %d GiB", minimumDockerStorageGiB, request.StorageQuota,
		)
	}
	if !docker && podMountsDockerSocket(request.Pod) {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "a Docker socket mount needs the %q guest capability", guest.FeatureDocker)
	}
	return nil
}

func podMountsDockerSocket(pod microvm.PodSpec) bool {
	return slices.ContainsFunc(pod.Containers, func(container microvm.ContainerSpec) bool {
		return slices.ContainsFunc(container.Mounts, func(mount microvm.ContainerMount) bool {
			return mount.Kind == microvm.ContainerMountDockerSocket
		})
	})
}

type writableDisk struct {
	path    string
	sizeGiB int64
}

func writableDisks(metadata instancestore.Record, storageGiB int64) []writableDisk {
	if metadata.DockerDisk == "" {
		return []writableDisk{{path: metadata.OverlayDisk, sizeGiB: storageGiB}}
	}
	dockerGiB := storageGiB / dockerDiskStorageDivisor
	return []writableDisk{
		{path: metadata.OverlayDisk, sizeGiB: storageGiB - dockerGiB},
		{path: metadata.DockerDisk, sizeGiB: dockerGiB},
	}
}

func (m *Manager) createWritableDisks(ctx context.Context, metadata instancestore.Record) error {
	for _, disk := range writableDisks(metadata, metadata.StorageQuota) {
		if err := m.volumes.CreateOverlay(ctx, disk.path, disk.sizeGiB); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) growWritableDisks(ctx context.Context, metadata instancestore.Record, storageGiB int64) error {
	current := writableDisks(metadata, metadata.StorageQuota)
	for index, disk := range writableDisks(metadata, storageGiB) {
		if disk.sizeGiB == current[index].sizeGiB {
			continue
		}
		if err := m.volumes.GrowOverlay(ctx, disk.path, disk.sizeGiB); err != nil {
			return fmt.Errorf("expand the writable disk %s: %w", disk.path, err)
		}
	}
	return nil
}
