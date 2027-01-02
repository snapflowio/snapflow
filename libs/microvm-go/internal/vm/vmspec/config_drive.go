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

package vmspec

import (
	"fmt"

	"github.com/snapflowio/microvm-go/internal/guest/config"
)

func WriteConfigDrive(spec Spec, images []guestconfig.Image) error {
	if err := spec.validateIdentity(); err != nil {
		return fmt.Errorf("validate instance identity before writing config drive: %w", err)
	}
	pod, err := guestconfig.ResolvePod(spec.Request.Pod, images)
	if err != nil {
		return fmt.Errorf("resolve the pod from its images: %w", err)
	}
	configRequest := guestconfig.BootRequest{
		Pod:                guestconfig.NewPodConfig(pod),
		InstanceID:         spec.ID,
		GenerationID:       spec.GenerationID,
		Hostname:           Hostname(spec.ID),
		MachineID:          MachineID(spec.ID),
		GuestServiceTokens: spec.GuestServiceTokens,
		ControlAuthToken:   spec.ControlAuthToken,
		RequireSecretEnv:   spec.RequiresSecretEnv,
		DeferredWorkload:   spec.TemplateSeed,
		PlatformBundles:    spec.PlatformBundles,
		GPUConnection:      spec.GPUConnection,
		VolumeMounts:       spec.volumeMounts(),
	}
	if allocation := spec.Network; allocation != nil {
		configRequest.Network = &guestconfig.Network{
			Mode:    GuestNetworkMode,
			IP:      allocation.IP,
			Netmask: allocation.Netmask,
			Gateway: allocation.Gateway,
			DNS:     allocation.DNS,
		}
	}
	return guestconfig.WriteDrive(spec.ConfigDisk, guestconfig.NewBoot(configRequest))
}

func (s Spec) volumeMounts() []guestconfig.VolumeMount {
	mounts := make([]guestconfig.VolumeMount, 0, len(s.Volumes))
	for index, volume := range s.Volumes {
		mode := guestconfig.VolumeReadWrite
		if volume.ReadOnly {
			mode = guestconfig.VolumeReadOnly
		}
		mounts = append(mounts, guestconfig.VolumeMount{
			Serial: guestconfig.VolumeDiskSerial(index), Path: volume.MountPath, Subpath: volume.Subpath, Mode: mode,
		})
	}
	return mounts
}
