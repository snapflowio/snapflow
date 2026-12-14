// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/preflight"
)

const (
	CheckKernel         = "kernel"
	CheckHugePageDefrag = "hugepage-defrag"
	CheckLandlock       = "landlock"
	CheckKSM            = "ksm"
	CheckCPUMitigations = "cpu-mitigations"
)

const (
	minimumLandlockABI = 3

	ksmRunPath  = "kernel/mm/ksm/run"
	ksmStopped  = "0"
	ksmUnmerged = "2"

	vulnerabilitiesPath = "devices/system/cpu/vulnerabilities"
	vulnerablePrefix    = "Vulnerable"

	landlockDetail       = "Linux 6.2+ with Landlock enabled confines every Cloud Hypervisor process"
	ksmDetail            = "KSM is off, so microVMs never share merged memory pages"
	mitigationsDetail    = "the kernel reports every CPU vulnerability as mitigated or not affected"
	hugePageDefragDetail = "guest page faults never wait for synchronous memory compaction"
	landlockRemediation  = "boot Linux 6.2 or newer with Landlock enabled (add landlock to the `lsm=` kernel parameter " +
		"if it is built but inactive); Cloud Hypervisor refuses to start without it"
	ksmRemediation = "stop KSM with `echo 2 | sudo tee /sys/kernel/mm/ksm/run` and disable ksmtuned or the ksm service; " +
		"merged pages let one guest observe another's memory through timing"
	mitigationsRemediation = "install the latest CPU microcode and kernel, and do not boot with `mitigations=off`"
)

const (
	sysfsRoot      = "/sys"
	procfsRoot     = "/proc"
	filesystemRoot = "/"
)

func (report *Diagnosis) checkMachineIsolation(ctx context.Context) {
	report.add(CheckKernel, true, preflight.CheckKernel(), kernelDetail(), kernelRemediation())
	report.add(CheckHugePageDefrag, false, preflight.CheckTransparentHugePages(), hugePageDefragDetail, hugePageDefragRemediation())
	report.add(CheckLandlock, true, checkLandlock(), landlockDetail, landlockRemediation)
	report.add(CheckKSM, true, checkKSM(), ksmDetail, ksmRemediation)
	report.add(CheckCPUMitigations, true, checkCPUMitigations(), mitigationsDetail, mitigationsRemediation)
	gpus, err := preflight.NvidiaGPUs()
	if err != nil {
		report.add(CheckGPUDiscovery, false, err, "", gpuDiscoveryRemediation)
		return
	}
	release, releaseErr := preflight.KernelRelease()
	report.checkGPUIsolation(ctx, release, releaseErr, gpus)
}

func kernelDetail() string {
	return fmt.Sprintf("Linux %d.%d+ runs the pinned Cloud Hypervisor release",
		preflight.MinimumKernelMajor, preflight.MinimumKernelMinor)
}

func kernelRemediation() string {
	return fmt.Sprintf("upgrade the machine to Linux %d.%d or newer; Cloud Hypervisor refuses older kernels",
		preflight.MinimumKernelMajor, preflight.MinimumKernelMinor)
}

func hugePageDefragRemediation() string {
	return fmt.Sprintf("run `echo %s | sudo tee %s` and persist it across reboots; the default modes stall microVM page faults on memory compaction",
		preflight.TransparentHugePageDefragDefer, preflight.TransparentHugePageDefragPath)
}

func checkLandlock() error {
	abi, err := landlockABIVersion()
	if err != nil {
		return err
	}
	if abi < minimumLandlockABI {
		return fmt.Errorf("the kernel offers Landlock ABI v%d; Cloud Hypervisor needs v%d (Linux 6.2+)", abi, minimumLandlockABI)
	}
	return nil
}

func checkKSM() error {
	value, err := os.ReadFile(filepath.Join(sysfsRoot, ksmRunPath))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read KSM state: %w", err)
	}
	state := strings.TrimSpace(string(value))
	if state != ksmStopped && state != ksmUnmerged {
		return fmt.Errorf("KSM is merging pages (run=%s)", state)
	}
	return nil
}

func checkCPUMitigations() error {
	directory := filepath.Join(sysfsRoot, vulnerabilitiesPath)
	entries, err := os.ReadDir(directory)
	if err != nil {
		return fmt.Errorf("read CPU vulnerability status: %w", err)
	}
	var vulnerable []string
	for _, entry := range entries {
		status, err := os.ReadFile(filepath.Join(directory, entry.Name()))
		if err != nil {
			return fmt.Errorf("read CPU vulnerability %s: %w", entry.Name(), err)
		}
		if text := strings.TrimSpace(string(status)); strings.HasPrefix(text, vulnerablePrefix) {
			vulnerable = append(vulnerable, entry.Name()+": "+text)
		}
	}
	if len(vulnerable) > 0 {
		return fmt.Errorf("unmitigated CPU vulnerabilities: %s", strings.Join(vulnerable, "; "))
	}
	return nil
}
