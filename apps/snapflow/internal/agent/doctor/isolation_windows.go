// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
)

const (
	mitigationsDetail      = "Windows reports every CPU vulnerability as mitigated or not affected"
	mitigationsRemediation = "install the latest Windows updates and CPU firmware; turn on the opt-in mitigations Microsoft lists in KB4073119 " +
		"by setting FeatureSettingsOverride (AMD 0x04000040, Intel 0x00800048) and FeatureSettingsOverrideMask 3 under " +
		"HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management, then restart"
	gpuDiscoveryRemediation = "restart the computer; the GPU checks run only once Windows can list its display adapters"
)

func (report *Diagnosis) checkMachineIsolation(_ context.Context, _ microvm.Isolation, productionSecurity bool) {
	if productionSecurity {
		report.add(CheckCPUMitigations, true, preflight.CheckCPUMitigations(), mitigationsDetail, mitigationsRemediation)
	} else {
		report.add(CheckCPUMitigations, true, nil, mitigationsSkipped, mitigationsRemediation)
	}
	gpus, err := preflight.SharedGPURequirements()
	if err != nil {
		report.add(CheckGPUDiscovery, false, err, "", gpuDiscoveryRemediation)
		return
	}
	report.addAll(gpus)
}
