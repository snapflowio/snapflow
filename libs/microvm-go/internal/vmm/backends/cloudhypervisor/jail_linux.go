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
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	vmmOpenFileLimit   = 4096
	vmmTasksBase       = 64
	vmmTasksPerVCPU    = 4
	lockedMemoryMargin = 64 << 20
	vfioControlDevice  = "/dev/vfio/vfio"
	vfioGroupDirectory = "/dev/vfio"
	iommuGroupLink     = "iommu_group"
	createdLogFileMode = 0o600
)

func baseDevices() []string {
	return []string{"/dev/kvm", "/dev/net/tun", "/dev/urandom"}
}

func startJailed(ctx context.Context, cfg vmm.Config, spec launchSpec, output, apiSocket *os.File) (*exec.Cmd, error) {
	jailSpec, err := jailSpec(cfg, spec)
	if err != nil {
		return nil, err
	}
	command, err := jail.Command(ctx, jailSpec, output)
	if err != nil {
		return nil, err
	}
	launch, err := jail.Start(command, jailSpec, apiSocket)
	if err != nil {
		return nil, err
	}
	limits := vmmDiskLimits(cfg)
	limits.CPUs = cfg.VCPUs
	limits.OfferedCPUs = cfg.OfferedVCPUs
	limits.Share = cfg.CPUShare
	memoryThrottleBytes := uint64(cfg.MemoryBytes + admission.VMMemoryOverhead(cfg.MemoryBytes))
	limits.MemoryBytes = memoryThrottleBytes + vmm.PageCacheHeadroomBytes
	limits.MemoryThrottleBytes = memoryThrottleBytes
	limits.Tasks = uint64(vmmTasksBase + cfg.VCPUs*vmmTasksPerVCPU)
	if cfg.Background {
		limits.CPUWeight = vmm.BackgroundCPUWeight
	}
	if err := jail.Place(ctx, cfg.ID, command.Process.Pid, limits, cfg.Logger); err != nil {
		return nil, errors.Join(err, launch.Abandon(), killJailInit(command), command.Wait())
	}
	if err := launch.Exec(ctx, cfg.Logger); err != nil {
		return nil, errors.Join(err, killJailInit(command), command.Wait())
	}
	return command, nil
}

func killJailInit(command *exec.Cmd) error {
	if err := command.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return err
	}
	return nil
}

func vmmDiskLimits(cfg vmm.Config) jail.Limits {
	paths := []string{cfg.Jail.Root}
	for _, disk := range cfg.Disks {
		paths = append(paths, disk.Path)
	}
	return jail.Limits{
		DiskPaths:               paths,
		DiskBytesPerSecond:      cfg.DiskBytesPerSecond(),
		DiskOperationsPerSecond: cfg.DiskOperationsPerSecond(),
	}
}

func LiftDiskWriteLimits(ctx context.Context, id string) error {
	return jail.SetDiskWriteLimits(ctx, id, jail.Limits{})
}

func RestoreDiskWriteLimits(ctx context.Context, cfg vmm.Config) error {
	return jail.SetDiskWriteLimits(ctx, cfg.ID, vmmDiskLimits(cfg))
}

func jailSpec(cfg vmm.Config, spec launchSpec) (jail.Spec, error) {
	if err := ensureFiles(cfg.SerialLogPath); err != nil {
		return jail.Spec{}, err
	}
	readOnly := slices.Concat(cfg.Jail.ReadOnly, spec.ReadOnly, nonEmpty(cfg.KernelPath, cfg.InitrdPath))
	writable := slices.Concat(cfg.Jail.Writable, nonEmpty(cfg.SerialLogPath))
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
	scheduled, err := jail.CoreScheduling()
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
		ReadOnly: cleanPaths(readOnly), Writable: cleanPaths(writable),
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

func ensureFiles(paths ...string) error {
	for _, path := range nonEmpty(paths...) {
		file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, createdLogFileMode)
		if err != nil {
			return fmt.Errorf("create %s: %w", path, err)
		}
		if err := file.Close(); err != nil {
			return fmt.Errorf("close %s: %w", path, err)
		}
	}
	return nil
}

func nonEmpty(values ...string) []string {
	return slices.DeleteFunc(slices.Clone(values), func(value string) bool { return value == "" })
}

func cleanPaths(paths []string) []string {
	cleaned := make([]string, 0, len(paths))
	for _, path := range paths {
		cleaned = append(cleaned, filepath.Clean(path))
	}
	slices.Sort(cleaned)
	return slices.Compact(cleaned)
}
