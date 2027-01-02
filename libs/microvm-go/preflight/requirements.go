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

package preflight

import "context"

const (
	RequirementKVM            = "kvm"
	RequirementGVisor         = "gvisor"
	RequirementHyperV         = "hyper-v"
	RequirementWindowsBuild   = "windows-build"
	RequirementPrivateData    = "private-data"
	RequirementKernel         = "kernel"
	RequirementNetworkPolicy  = "nftables"
	RequirementNetworkProcess = "network-process"
	RequirementIPv4Forwarding = "ipv4-forwarding"
	RequirementExt4Tools      = "ext4-tools"
	RequirementVMLimits       = "vm-limits"
	RequirementSystemd        = "systemd"
	RequirementReflink        = "reflink"
	RequirementGPUUpdate      = "gpu-windows-update"
	RequirementGPUDriver      = "gpu-driver"
	RequirementGPUSharing     = "gpu-sharing"
)

type Requirement struct {
	Check       string
	Required    bool
	Met         bool
	Detail      string
	Remediation string
}

type requirementCheck struct {
	check       string
	required    bool
	detail      string
	remediation string
	run         func() error
}

func Requirements(ctx context.Context, config Config) []Requirement {
	return machineRequirements(ctx, config)
}

func evaluate(checks []requirementCheck) []Requirement {
	requirements := make([]Requirement, 0, len(checks))
	for _, candidate := range checks {
		requirement := Requirement{
			Check:       candidate.check,
			Required:    candidate.required,
			Met:         true,
			Detail:      candidate.detail,
			Remediation: candidate.remediation,
		}
		if err := candidate.run(); err != nil {
			requirement.Met = false
			requirement.Detail = err.Error()
		}
		requirements = append(requirements, requirement)
	}
	return requirements
}

func UnmetRequired(requirements []Requirement) []Requirement {
	var unmet []Requirement
	for _, requirement := range requirements {
		if requirement.Required && !requirement.Met {
			unmet = append(unmet, requirement)
		}
	}
	return unmet
}

func (report *Report) applyRequirements(requirements []Requirement) {
	report.Requirements = requirements
	for _, requirement := range requirements {
		if !requirement.Met {
			report.Warnings = append(report.Warnings, requirement.Detail)
		}
	}
}

func (report *Report) met(check string) bool {
	for _, requirement := range report.Requirements {
		if requirement.Check == check {
			return requirement.Met
		}
	}
	return false
}
