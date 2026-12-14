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
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
	"golang.org/x/sys/unix"
)

const (
	CheckGPUDiscovery  = "gpu-discovery"
	CheckIOMMU         = "iommu"
	CheckNvidiaModeset = "nvidia-drm-modeset"
	CheckPersistenced  = "nvidia-persistenced"
	CheckVFIO          = "vfio-pci"
	CheckGPUScrubTools = "gpu-scrub-tools"
)

const (
	modesetPath            = "module/nvidia_drm/parameters/modeset"
	kernelBoolOn           = "Y"
	kernelBoolOff          = "N"
	kernelBoolOne          = "1"
	kernelBoolZero         = "0"
	vfioDriverPath         = "bus/pci/drivers/vfio-pci"
	vfioModulePath         = "module/vfio_pci"
	kernelModulesPath      = "lib/modules"
	vfioModuleFile         = "/vfio-pci.ko"
	modulesBuiltinIndex    = "modules.builtin"
	modulesDependencyIndex = "modules.dep"
	processCommandFile     = "comm"
	persistencedCommand    = "nvidia-persiste"
	nvidiaSMICommand       = "nvidia-smi"
	cudaLibrary            = "libcuda.so.1"
	ldconfigCommand        = "ldconfig"
	ldconfigPrintCache     = "-p"
	libDirectory           = "lib"
	usrLibDirectory        = "usr/lib"
	lib64Directory         = "lib64"
	usrLib64Directory      = "usr/lib64"

	gpuDiscoveryRemediation = "make sure /sys/bus/pci is readable; GPU isolation checks run only once PCI devices can be listed"
	iommuDetail             = "every NVIDIA GPU sits in an IOMMU group that holds only its own functions and PCI bridges"
	iommuRemediation        = "enable VT-d or AMD-Vi in the firmware, boot with `intel_iommu=on iommu=pt` or `amd_iommu=on iommu=pt`, " +
		"and move the GPU to a slot whose IOMMU group holds no other endpoint device, since every endpoint in the group is handed to the guest"
	modesetDetail      = "nvidia-drm kernel modesetting is off, so the machine can release the GPU"
	modesetRemediation = "set `options nvidia-drm modeset=0` in /etc/modprobe.d, remove `nvidia-drm.modeset=1` from the kernel " +
		"command line, rebuild the initramfs and reboot"
	persistencedDetail      = "nvidia-persistenced is not holding the GPUs open"
	persistencedRemediation = "run `sudo systemctl disable --now nvidia-persistenced`; it keeps the GPUs open so they cannot move to vfio-pci"
	vfioDetail              = "the vfio-pci driver is available for GPU passthrough"
	vfioRemediation         = "install the kernel's vfio-pci module (the linux-modules-extra package on Ubuntu) and run `sudo modprobe vfio-pci`"
	scrubToolsDetail        = "nvidia-smi and libcuda.so.1 are installed to check and scrub GPUs between tenants"
	scrubToolsRemediation   = "install the NVIDIA driver's user-space utilities and CUDA driver library " +
		"(nvidia-utils and libnvidia-compute on Ubuntu); Snapflow scrubs GPU memory with them before reuse"
)

func (report *Diagnosis) checkGPUIsolation(ctx context.Context, release string, releaseErr error, gpus []microvm.GPU) {
	if len(gpus) == 0 {
		return
	}
	report.add(CheckIOMMU, true, preflight.CheckIOMMUGroups(gpus), iommuDetail, iommuRemediation)
	report.add(CheckNvidiaModeset, true, checkNvidiaModeset(), modesetDetail, modesetRemediation)
	report.add(CheckPersistenced, true, checkPersistenced(), persistencedDetail, persistencedRemediation)
	vfioErr := releaseErr
	if vfioErr == nil {
		vfioErr = checkVFIO(release)
	}
	report.add(CheckVFIO, true, vfioErr, vfioDetail, vfioRemediation)
	report.add(CheckGPUScrubTools, true, checkGPUScrubTools(ctx), scrubToolsDetail, scrubToolsRemediation)
}

func checkNvidiaModeset() error {
	value, err := os.ReadFile(filepath.Join(sysfsRoot, modesetPath))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read nvidia-drm modeset: %w", err)
	}
	switch setting := strings.TrimSpace(string(value)); setting {
	case kernelBoolOff, kernelBoolZero:
		return nil
	case kernelBoolOn, kernelBoolOne:
		return errors.New("nvidia-drm modeset is on")
	default:
		return fmt.Errorf("unrecognized nvidia-drm modeset value %q", setting)
	}
}

func checkPersistenced() error {
	entries, err := os.ReadDir(procfsRoot)
	if err != nil {
		return fmt.Errorf("list processes: %w", err)
	}
	for _, entry := range entries {
		if _, err := strconv.Atoi(entry.Name()); err != nil {
			continue
		}
		command, err := os.ReadFile(filepath.Join(procfsRoot, entry.Name(), processCommandFile))
		if errors.Is(err, os.ErrNotExist) || errors.Is(err, unix.ESRCH) {
			continue
		}
		if err != nil {
			return fmt.Errorf("read process %s name: %w", entry.Name(), err)
		}
		if strings.TrimSpace(string(command)) == persistencedCommand {
			return fmt.Errorf("nvidia-persistenced is running as process %s", entry.Name())
		}
	}
	return nil
}

func checkVFIO(release string) error {
	for _, path := range []string{vfioDriverPath, vfioModulePath} {
		if _, err := os.Stat(filepath.Join(sysfsRoot, path)); err == nil {
			return nil
		}
	}
	if release == "" {
		return errors.New("vfio-pci is not loaded and the kernel release is unknown")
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

func checkGPUScrubTools(ctx context.Context) error {
	var failures []error
	if _, err := exec.LookPath(nvidiaSMICommand); err != nil {
		failures = append(failures, fmt.Errorf("find %s: %w", nvidiaSMICommand, err))
	}
	return errors.Join(append(failures, findLibrary(ctx, cudaLibrary))...)
}

func findLibrary(ctx context.Context, library string) error {
	for _, directory := range []string{libDirectory, usrLibDirectory, lib64Directory, usrLib64Directory} {
		if _, err := os.Stat(filepath.Join(filesystemRoot, directory, library)); err == nil {
			return nil
		}
	}
	cache, err := ldconfigCache(ctx)
	if err != nil {
		return fmt.Errorf("find %s: %w", library, err)
	}
	if !cacheListsLibrary(cache, library) {
		return fmt.Errorf("%s is not installed", library)
	}
	return nil
}

func ldconfigCache(ctx context.Context) ([]byte, error) {
	output, err := exec.CommandContext(ctx, ldconfigCommand, ldconfigPrintCache).Output()
	if err != nil {
		return nil, fmt.Errorf("list the dynamic loader cache: %w", err)
	}
	return output, nil
}

func cacheListsLibrary(cache []byte, library string) bool {
	for line := range strings.Lines(string(cache)) {
		if fields := strings.Fields(line); len(fields) > 0 && fields[0] == library {
			return true
		}
	}
	return false
}
