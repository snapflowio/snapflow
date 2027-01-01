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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const cgroupV2Root = "/sys/fs/cgroup"

const (
	kvmRemediation = "enable hardware virtualization (Intel VT-x or AMD-V) in the firmware and load KVM " +
		"with `sudo modprobe kvm_intel` or `sudo modprobe kvm_amd`"
	nestedRemediation = "ask the provider for nested virtualization or a plan that has it, or accept weaker isolation in gVisor containers " +
		"by enrolling with `--accept-container-isolation`"
	heldRemediation = "this machine holds workloads or volumes made for virtual machines; ask the provider to turn nested virtualization back on, " +
		"or delete them before you accept container isolation"
	architectureRemediation  = "use a machine whose kernel offers /dev/kvm; container isolation with gVisor runs on x86-64 machines only"
	networkPolicyRemediation = "load nftables support with `sudo modprobe nf_tables` and run Snapflow as root"
	ipv4Remediation          = "run `sudo sysctl --system` to apply /etc/sysctl.d/60-snapflow.conf, " +
		"or set net.ipv4.ip_forward=1"
	ext4ToolsRemediation = "install the ext4 tools: `sudo apt install e2fsprogs` (Debian/Ubuntu) " +
		"or `sudo dnf install e2fsprogs` (Fedora/RHEL)"
	cgroupRemediation = "boot with the unified cgroup v2 hierarchy (systemd.unified_cgroup_hierarchy=1) so the cpu, " +
		"memory and pids controllers are available; development containers must run with --cgroupns=host"
	systemdRemediation = "run Snapflow on a systemd machine with D-Bus; every workload runs in a transient systemd scope"
	reflinkRemediation = "place the runtime data directory on XFS (reflink=1) or Btrfs for faster workload starts and backups; " +
		"on other filesystems every volume backup pauses the writes of the workload while the whole volume is read, " +
		"which takes minutes for a large database"

	kvmDetail           = "/dev/kvm is readable and writable"
	networkPolicyDetail = "nftables is available for workload network isolation"
	ipv4Detail          = "net.ipv4.ip_forward=1 lets workload traffic reach the uplink"
	ext4ToolsDetail     = "mkfs.ext4 is installed"
	cgroupDetail        = "cgroup v2 can limit every workload's CPU, memory and processes"
	systemdDetail       = "systemd places every workload in its own resource-limited scope"
	reflinkDetail       = "copy-on-write clones are available for prepared workload templates and volume backups"
)

var errDataDirPending = errors.New("checked once the runtime data directory exists")

func (report *Report) checkMachine(ctx context.Context, config Config) {
	report.applyRequirements(machineRequirements(ctx, config))
	report.HypervisorAvailable = report.met(isolationRequirement(config).check)
	report.CgroupV2Available = report.passes(checkCgroupV2())
	report.warn(checkDataDirStorage(report.DataDir))
	report.warn(CheckTransparentHugePages())
	if config.Isolation == microvm.IsolationGVisor {
		return
	}
	report.SnapshotAvailable = report.passes(CheckSnapshots(report.DataDir))
	report.TemplateAvailable = report.SnapshotAvailable && report.met(RequirementReflink)
}

func isolationRequirement(config Config) requirementCheck {
	if config.Isolation == microvm.IsolationGVisor {
		return requirementCheck{
			check: RequirementGVisor, required: true, detail: gvisorDetail, remediation: gvisorRemediation, run: checkGVisor,
		}
	}
	return requirementCheck{check: RequirementKVM, required: true, detail: kvmDetail, remediation: virtualizationRemediation(config.DataDir), run: CheckKVM}
}

func virtualizationRemediation(dataDir string) string {
	if runtime.GOARCH != containerArchitecture {
		return architectureRemediation
	}
	if lacking, err := LacksNestedVirtualization(); err != nil || !lacking {
		return kvmRemediation
	}
	if held, err := HoldsWorkloads(dataDir); err == nil && held {
		return heldRemediation
	}
	return nestedRemediation
}

func HoldsWorkloads(dataDir string) (bool, error) {
	paths := datadir.New(dataDir)
	for _, directory := range []string{paths.InstancesDir(), paths.VolumesDir()} {
		entries, err := os.ReadDir(directory)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return false, fmt.Errorf("look for workloads: %w", err)
		}
		if len(entries) > 0 {
			return true, nil
		}
	}
	return false, nil
}

func machineRequirements(ctx context.Context, config Config) []Requirement {
	return evaluate([]requirementCheck{
		isolationRequirement(config),
		{check: RequirementKernel, required: true, detail: kernelDetail(), remediation: kernelRemediation(), run: CheckKernel},
		{
			check: RequirementNetworkPolicy, required: true, detail: networkPolicyDetail,
			remediation: networkPolicyRemediation, run: CheckNftables,
		},
		{
			check: RequirementIPv4Forwarding, required: true, detail: ipv4Detail,
			remediation: ipv4Remediation, run: CheckIPv4Forwarding,
		},
		{check: RequirementExt4Tools, required: true, detail: ext4ToolsDetail, remediation: ext4ToolsRemediation, run: CheckExt4Tools},
		{check: RequirementVMLimits, required: true, detail: cgroupDetail, remediation: cgroupRemediation, run: checkVMLimits},
		{
			check: RequirementSystemd, required: true, detail: systemdDetail, remediation: systemdRemediation,
			run: func() error { return CheckSystemd(ctx) },
		},
		{
			check: RequirementReflink, detail: reflinkDetail, remediation: reflinkRemediation,
			run: func() error { return checkExistingTemplateClones(config.DataDir) },
		},
	})
}

func kernelDetail() string {
	return fmt.Sprintf("Linux %d.%d+ runs the pinned workload engine", MinimumKernelMajor, MinimumKernelMinor)
}

func kernelRemediation() string {
	return fmt.Sprintf("upgrade the machine to Linux %d.%d or newer; the workload engine refuses older kernels",
		MinimumKernelMajor, MinimumKernelMinor)
}

func checkVMLimits() error {
	if err := checkCgroupV2(); err != nil {
		return err
	}
	return CheckJailCgroup()
}

func checkExistingTemplateClones(dataDir string) error {
	if err := existingDataDir(dataDir); err != nil {
		return err
	}
	return CheckTemplateClones(dataDir)
}

func CheckTemplateClones(dataDir string) error {
	if err := checkHardlinkSupport(dataDir); err != nil {
		return fmt.Errorf("prepared template cache requires hard-link support: %w", err)
	}
	if err := checkReflinkSupport(dataDir); err != nil {
		return fmt.Errorf("prepared templates require copy-on-write reflink support: %w", err)
	}
	return nil
}

func CheckSnapshots(dataDir string) error {
	if err := CheckKVM(); err != nil {
		return fmt.Errorf("snapshot restore requires KVM: %w", err)
	}
	info, err := os.Stat(strings.TrimSpace(dataDir))
	if err != nil {
		return fmt.Errorf("snapshot storage is unavailable: %w", err)
	}
	if !info.IsDir() {
		return fmt.Errorf("snapshot storage %s is not a directory", dataDir)
	}
	return nil
}

func checkHardlinkSupport(dataDir string) error {
	dataDir = strings.TrimSpace(dataDir)
	if dataDir == "" {
		return errors.New("microvm data dir is required")
	}
	probeDir := filepath.Join(dataDir, "system")
	if err := os.MkdirAll(probeDir, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create template probe directory: %w", err)
	}
	source, err := os.CreateTemp(probeDir, ".template-link-probe-*")
	if err != nil {
		return fmt.Errorf("create template clone probe: %w", err)
	}
	sourcePath := source.Name()
	targetPath := sourcePath + ".link"
	if err := source.Close(); err != nil {
		return errors.Join(fmt.Errorf("close template clone probe: %w", err), os.Remove(sourcePath))
	}
	linkErr := os.Link(sourcePath, targetPath)
	return errors.Join(linkErr, fileio.Remove(targetPath, "template clone probe link"), fileio.Remove(sourcePath, "template clone probe"))
}

func checkCgroupV2() error {
	if _, err := os.Stat(filepath.Join(cgroupV2Root, "cgroup.controllers")); err != nil {
		return fmt.Errorf("cgroup v2 is unavailable: %w", err)
	}
	return nil
}

func CheckJailCgroup() error {
	return validateJailCgroupAt(cgroupV2Root)
}

func jailControllers() []string { return []string{"cpu", "memory", "pids"} }

func validateJailCgroupAt(root string) error {
	controllers, err := os.ReadFile(filepath.Join(root, "cgroup.controllers"))
	if err != nil {
		return fmt.Errorf("read cgroup controllers: %w", err)
	}
	for _, controller := range jailControllers() {
		if !containsField(string(controllers), controller) {
			return fmt.Errorf("VM resource limits require the cgroup v2 %s controller", controller)
		}
	}
	return nil
}

func containsField(value, expected string) bool {
	for _, field := range strings.Fields(value) {
		if field == expected {
			return true
		}
	}
	return false
}

func existingDataDir(dataDir string) error {
	info, err := os.Stat(strings.TrimSpace(dataDir))
	if errors.Is(err, os.ErrNotExist) {
		return errDataDirPending
	}
	if err != nil {
		return fmt.Errorf("inspect the runtime data directory: %w", err)
	}
	if !info.IsDir() {
		return fmt.Errorf("the runtime data path %s is not a directory", dataDir)
	}
	return nil
}
