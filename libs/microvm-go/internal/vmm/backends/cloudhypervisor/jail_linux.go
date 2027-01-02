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

//go:build linux

package cloudhypervisor

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/jail/topology"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/jailed"
)

const (
	vmmOpenFileLimit   = 4096
	vmmTasksBase       = 64
	vmmTasksPerVCPU    = 4
	lockedMemoryMargin = 64 << 20
	vfioControlDevice  = "/dev/vfio/vfio"
	vfioGroupDirectory = "/dev/vfio"
	iommuGroupLink     = "iommu_group"
	apiSocketFDPrefix  = "fd="
)

type launchSpec struct {
	Arguments  []string
	ReadOnly   []string
	Sysfs      bool
	Initialize func() error
}

func baseDevices() []string {
	return []string{"/dev/kvm", "/dev/net/tun", "/dev/urandom"}
}

func launch(ctx context.Context, cfg vmm.Config, spec launchSpec) (vmm.Process, error) {
	jailSpec, err := jailSpec(cfg, spec)
	if err != nil {
		return vmm.Process{}, err
	}
	return jailed.Launch(ctx, jailed.Request{
		Name: vmmName, Config: cfg, Jail: jailSpec,
		Tasks: uint64(vmmTasksBase + cfg.VCPUs*vmmTasksPerVCPU), OwnKernel: true, Initialize: spec.Initialize,
	})
}

func apiSocketArgument() string {
	return apiSocketFDPrefix + strconv.Itoa(jail.APISocketFileDescriptor)
}

func jailSpec(cfg vmm.Config, spec launchSpec) (jail.Spec, error) {
	if err := jailed.EnsureFiles(cfg.SerialLogPath); err != nil {
		return jail.Spec{}, err
	}
	readOnly := slices.Concat(cfg.Jail.ReadOnly, spec.ReadOnly, jailed.NonEmpty(cfg.KernelPath, cfg.InitrdPath))
	writable := slices.Concat(cfg.Jail.Writable, jailed.NonEmpty(cfg.SerialLogPath))
	for _, disk := range cfg.Disks {
		if disk.Readonly && !disk.Private {
			readOnly = append(readOnly, disk.Path)
		} else {
			writable = append(writable, disk.Path)
		}
	}
	devices, err := vfioDevices(cfg.PCIDevices)
	if err != nil {
		return jail.Spec{}, err
	}
	scheduled, err := topology.CoreScheduling()
	if err != nil {
		return jail.Spec{}, err
	}
	var lockedMemory uint64
	if len(cfg.PCIDevices) > 0 {
		lockedMemory = uint64(cfg.MemoryBytes) + lockedMemoryMargin
	}
	return jail.Spec{
		ID: cfg.ID, Root: cfg.Jail.Root, UID: cfg.Jail.UID, GID: cfg.Jail.GID,
		Executable: cfg.Binary, Arguments: spec.Arguments,
		ReadOnly: jailed.CleanPaths(readOnly), Writable: jailed.CleanPaths(writable),
		Devices: append(baseDevices(), devices...), Sysfs: spec.Sysfs,
		NetworkNamespace:  cfg.NetworkNamespace,
		OpenFiles:         vmmOpenFileLimit,
		LockedMemoryBytes: lockedMemory,
		IsolateSiblings:   scheduled && cfg.CPUShare != nil,
		Expendable:        cfg.Expendable,
	}, nil
}

func vfioDevices(pciDevices []string) ([]string, error) {
	if len(pciDevices) == 0 {
		return nil, nil
	}
	devices := []string{vfioControlDevice}
	for _, device := range pciDevices {
		group, err := os.Readlink(filepath.Join(device, iommuGroupLink))
		if err != nil {
			return nil, fmt.Errorf("resolve IOMMU group of %s: %w", device, err)
		}
		path := filepath.Join(vfioGroupDirectory, filepath.Base(group))
		if !slices.Contains(devices, path) {
			devices = append(devices, path)
		}
	}
	return devices, nil
}
