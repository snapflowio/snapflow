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
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
)

func (m *Manager) resolveCreateImages(ctx context.Context, request microvm.CreateRequest) ([]images.Record, imageref.Platform, error) {
	references := request.Pod.Images()
	records := make([]images.Record, 0, len(references))
	var platform imageref.Platform
	for index, reference := range references {
		record, recordPlatform, err := m.resolveCreateImage(ctx, request, reference)
		if err != nil {
			return nil, imageref.Platform{}, err
		}
		if index > 0 && !recordPlatform.Matches(platform) {
			return nil, imageref.Platform{}, microvm.Errorf(
				microvm.CodeImageIncompatible,
				operationCreate,
				"the image %s is for %s in a %s pod",
				reference, recordPlatform, platform,
			)
		}
		platform = recordPlatform
		records = append(records, record)
	}
	if err := checkContainerUsers(request.Pod, records, m.launcher.Features().IdentitySpan); err != nil {
		return nil, imageref.Platform{}, err
	}
	return records, platform, nil
}

func checkContainerUsers(pod microvm.PodSpec, records []images.Record, identitySpan uint32) error {
	if identitySpan == jail.SingleIdentity {
		return nil
	}
	for index, container := range pod.Containers {
		user := records[index].ConfigDriveImage().ResolveUser(container.User)
		for identifier := range strings.SplitSeq(user, ":") {
			number, err := strconv.ParseUint(identifier, 10, 64)
			if err == nil && number >= uint64(identitySpan) {
				return microvm.Errorf(
					microvm.CodeInvalidRequest, operationCreate,
					"container %q runs as user %q, but this machine runs containers with gVisor, where user and group IDs go up to %d",
					container.Name, user, identitySpan-1,
				)
			}
		}
	}
	return nil
}

func (m *Manager) resolveCreateImage(
	ctx context.Context,
	request microvm.CreateRequest,
	reference string,
) (images.Record, imageref.Platform, error) {
	record, err := m.images.Ensure(ctx, reference, request.Registry, request.Platform, request.ImagePullPolicy)
	if err != nil {
		if errors.Is(err, imageref.ErrInvalidReference) || errors.Is(err, imageref.ErrInvalidPlatform) {
			return images.Record{}, imageref.Platform{}, microvm.WithCause(
				microvm.CodeImageIncompatible,
				operationCreate,
				"the workload image is incompatible with its requested platform",
				err,
			)
		}
		return images.Record{}, imageref.Platform{}, err
	}
	platform, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		return images.Record{}, imageref.Platform{}, err
	}
	if err := platform.RequireNative(); err != nil {
		return images.Record{}, imageref.Platform{}, err
	}
	return record, platform, nil
}

func (m *Manager) containerImageRecords(pod microvm.PodSpec, records []images.Record) []instancestore.ContainerImage {
	containerImages := make([]instancestore.ContainerImage, 0, len(records))
	for _, record := range records {
		containerImages = append(containerImages, instancestore.ContainerImage{
			ResolvedImage: record.DigestReference(),
			Disk:          m.paths.ImageDisk(record.Repository, record.DigestHex()),
		})
	}
	nameContainerImages(containerImages, pod)
	return containerImages
}

func nameContainerImages(containerImages []instancestore.ContainerImage, pod microvm.PodSpec) {
	for index, reference := range pod.Images() {
		containerImages[index].Image = reference
	}
	for index, container := range pod.Containers {
		containerImages[index].Container = container.Name
	}
}

func (m *Manager) instanceImageRecords(metadata instancestore.Record) ([]images.Record, error) {
	records := make([]images.Record, 0, len(metadata.ContainerImages))
	for _, containerImage := range metadata.ContainerImages {
		record, err := m.images.ReadReference(containerImage.ResolvedImage)
		if err != nil {
			return nil, fmt.Errorf("read the metadata of the image %s: %w", containerImage.Image, err)
		}
		records = append(records, record)
	}
	return records, nil
}

func configDriveImages(records []images.Record) []guestconfig.Image {
	configs := make([]guestconfig.Image, 0, len(records))
	for _, record := range records {
		configs = append(configs, record.ConfigDriveImage())
	}
	return configs
}

func (m *Manager) writeInstanceConfigDrive(spec vmspec.Spec, metadata instancestore.Record) error {
	records, err := m.instanceImageRecords(metadata)
	if err != nil {
		return err
	}
	return vmspec.WriteConfigDrive(spec, configDriveImages(records))
}
