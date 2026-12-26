// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import "github.com/snapflowio/snapflow/libs/api-client-go/apiclient"

type Hypervisor struct {
	Kind      apiclient.MachineHypervisorKind
	Available bool
	Version   string
	Identity  string
}

func HostHypervisor(available bool, version, identity string) Hypervisor {
	return Hypervisor{Kind: HostHypervisorKind, Available: available, Version: version, Identity: identity}
}
