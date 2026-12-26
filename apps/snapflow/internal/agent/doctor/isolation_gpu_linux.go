// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/preflight"
)

const (
	vfioDriverPath         = "bus/pci/drivers/vfio-pci"
	vfioModulePath         = "module/vfio_pci"
	kernelModulesPath      = "lib/modules"
	vfioModuleFile         = "/vfio-pci.ko"
	modulesBuiltinIndex    = "modules.builtin"
	modulesDependencyIndex = "modules.dep"

	gpuDiscoveryRemediation = "make sure /sys/bus/pci is readable; the GPU checks run only once PCI devices can be listed"
	iommuDetail             = "every NVIDIA GPU sits in an IOMMU group that holds only its own functions and PCI bridges"
	iommuRemediation        = "turn on VT-d or AMD-Vi in the firmware, start Linux with `intel_iommu=on` on an Intel CPU, and move the GPU to " +
		"a slot whose IOMMU group holds no other device; the machine rents out without its GPU until then"
	gpuReservedDetail      = "this computer's own drivers do not use an NVIDIA GPU"
	gpuReservedRemediation = "turn on `Rent my GPU` with `sudo snapflow gpu on`, then restart the computer; without that the GPU stays yours"
	vfioDetail             = "the vfio-pci driver is available to hand GPUs to workloads"
	vfioRemediation        = "install the kernel's vfio-pci module (the linux-modules-extra package on Ubuntu) and run `sudo modprobe vfio-pci`"
)

func (report *Diagnosis) checkGPUs(ctx context.Context) {
	gpus, err := preflight.DetectGPUs(ctx, slog.Default())
	if err != nil {
		report.add(CheckGPUDiscovery, false, err, "", gpuDiscoveryRemediation)
		return
	}
	if len(gpus) == 0 {
		return
	}
	report.add(CheckIOMMU, false, preflight.CheckGPUIsolation(gpus), iommuDetail, iommuRemediation)
	report.add(CheckVFIO, false, checkVFIO(), vfioDetail, vfioRemediation)
	report.add(CheckGPUReserved, false, preflight.CheckGPUReserved(gpus), gpuReservedDetail, gpuReservedRemediation)
}

func checkVFIO() error {
	for _, path := range []string{vfioDriverPath, vfioModulePath} {
		if _, err := os.Stat(filepath.Join(sysfsRoot, path)); err == nil {
			return nil
		}
	}
	release, err := preflight.KernelRelease()
	if err != nil {
		return fmt.Errorf("vfio-pci is not loaded and the kernel release is unknown: %w", err)
	}
	for _, index := range []string{modulesBuiltinIndex, modulesDependencyIndex} {
		listing, err := os.ReadFile(filepath.Join(filesystemRoot, kernelModulesPath, release, index))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return fmt.Errorf("read kernel module index %s: %w", index, err)
		}
		if bytes.Contains(listing, []byte(vfioModuleFile)) {
			return nil
		}
	}
	return fmt.Errorf("vfio-pci is neither loaded nor installed for kernel %s", release)
}
