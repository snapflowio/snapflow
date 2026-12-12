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

package vm

import (
	"fmt"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
)

func WriteConfigDrive(spec Spec, image guestconfig.Image, imageStopSignal string) error {
	if err := spec.validateIdentity(); err != nil {
		return fmt.Errorf("validate instance identity before writing config drive: %w", err)
	}
	volumeMounts, err := spec.volumeMounts()
	if err != nil {
		return fmt.Errorf("configure persistent volume mounts: %w", err)
	}
	configRequest := guestconfig.BootRequest{
		OSUser:             spec.OSUser,
		Image:              image,
		RuntimeEnv:         spec.Request.Env,
		Entrypoint:         spec.Request.Entrypoint,
		InstanceID:         spec.ID,
		GenerationID:       spec.GenerationID,
		Hostname:           Hostname(spec.ID),
		MachineID:          MachineID(spec.ID),
		GuestServiceTokens: spec.GuestServiceTokens,
		ControlAuthToken:   spec.ControlAuthToken,
		RequireSecretEnv:   spec.RequiresSecretEnv,
		DeferredWorkload:   spec.TemplateSeed,
		Hosts:              spec.Hosts,
		PlatformBundles:    spec.PlatformBundles,
		VolumeMounts:       volumeMounts,
	}
	if allocation := spec.Network; allocation != nil {
		configRequest.Network = &guestconfig.Network{
			Mode:    guestconfig.NetworkModeStatic,
			IP:      allocation.IP,
			Netmask: allocation.Netmask,
			Gateway: allocation.Gateway,
			DNS:     allocation.DNS,
		}
	}
	boot := guestconfig.NewBoot(configRequest)
	boot.Workload = spec.Request.Workload
	boot.StopSignal = spec.WorkloadStopSignal(imageStopSignal)
	return guestconfig.WriteDrive(spec.ConfigDisk, boot)
}

func (s Spec) volumeMounts() ([]guestconfig.VolumeMount, error) {
	mounts := make([]guestconfig.VolumeMount, 0, len(s.Volumes))
	for index, volume := range s.Volumes {
		device, err := VirtioBlockDevice(index + ReservedVirtioDisks)
		if err != nil {
			return nil, err
		}
		mode := mountReadWrite
		if volume.ReadOnly {
			mode = mountReadOnly
		}
		mounts = append(mounts, guestconfig.VolumeMount{
			Device: device, Path: volume.MountPath, Subpath: volume.Subpath, Mode: mode,
		})
	}
	return mounts, nil
}

const (
	ReservedVirtioDisks = 3
	maxVirtioDisks      = 26
	mountReadWrite      = "rw"
	mountReadOnly       = "ro"
)

func VirtioBlockDevice(index int) (string, error) {
	if index < 0 || index >= maxVirtioDisks {
		return "", fmt.Errorf("virtio disk index %d exceeds supported device range", index)
	}
	return fmt.Sprintf("/dev/vd%c", 'a'+rune(index)), nil
}

func (s Spec) WorkloadStopSignal(imageStopSignal string) string {
	specStopSignal := ""
	if s.Request.Workload != nil {
		specStopSignal = s.Request.Workload.StopSignal
	}
	return guest.ResolveStopSignal(specStopSignal, imageStopSignal)
}
