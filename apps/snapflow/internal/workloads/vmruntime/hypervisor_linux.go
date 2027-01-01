// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func hypervisorKind(isolation microvm.Isolation) apiclient.MachineHypervisorKind {
	if isolation == microvm.IsolationGVisor {
		return apiclient.MachineHypervisorKindGvisor
	}
	return apiclient.MachineHypervisorKindKvm
}

func hostHypervisorVersion(bundled string) (string, error) {
	return bundled, nil
}
