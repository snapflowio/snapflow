// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"fmt"
	"strings"

	"github.com/snapflowio/microvm-go/host"
)

const preflightWarningSeparator = "; "

func requireMicroVMSupport(report host.PreflightReport) error {
	requirements := []struct {
		met         bool
		description string
	}{
		{met: report.KVMAvailable, description: "KVM is unavailable"},
		{met: report.HostKernelSupported, description: "the machine kernel is older than Cloud Hypervisor supports"},
		{met: report.NetworkPolicyAvailable, description: "nftables network policy support is unavailable on this machine"},
		{met: report.IPv4ForwardingEnabled, description: "IPv4 forwarding is disabled"},
		{met: report.HostToolsAvailable, description: "the required filesystem tool mkfs.ext4 (e2fsprogs) is unavailable"},
		{met: report.JailCgroupAvailable, description: "cgroup v2 with the cpu, memory and pids controllers is unavailable for VM limits"},
		{met: report.SystemdAvailable, description: "systemd is unreachable, so VMs cannot run in resource-limited scopes"},
	}
	var unmet []string
	for _, requirement := range requirements {
		if !requirement.met {
			unmet = append(unmet, requirement.description)
		}
	}
	if len(unmet) == 0 {
		return nil
	}
	return fmt.Errorf(
		"microVM machine preflight failed: %s; details: %s",
		strings.Join(unmet, preflightWarningSeparator),
		strings.Join(report.Warnings, preflightWarningSeparator),
	)
}
