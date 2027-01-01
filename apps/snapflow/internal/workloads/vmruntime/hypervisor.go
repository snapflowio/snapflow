// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Hypervisor struct {
	Kind      apiclient.MachineHypervisorKind
	Available bool
	Version   string
	Identity  string
}

type HypervisorAsset struct {
	Kind      apiclient.MachineHypervisorKind
	Isolation microvm.Isolation
	Path      string
	Version   string
	Identity  string
}

func ReleaseHypervisor(verified release.VerifiedRelease) HypervisorAsset {
	return HypervisorAsset{
		Kind: releaseHypervisorKind, Isolation: microvm.IsolationMicroVM, Path: verified.Assets.Hypervisor,
		Version: verified.Manifest.HypervisorVersion(), Identity: verified.Manifest.HypervisorIdentity(),
	}
}

func GVisorHypervisor(fetched release.GVisor) HypervisorAsset {
	return HypervisorAsset{
		Kind: apiclient.MachineHypervisorKindGvisor, Isolation: microvm.IsolationGVisor, Path: fetched.Runtime,
		Version: fetched.Version, Identity: fetched.Identity,
	}
}

func HostHypervisor(asset HypervisorAsset, available bool) Hypervisor {
	return Hypervisor{
		Kind: asset.Kind, Available: available, Version: asset.Version, Identity: asset.Identity,
	}
}

func (hypervisor Hypervisor) Name() string {
	switch hypervisor.Kind {
	case apiclient.MachineHypervisorKindGvisor:
		return "gVisor"
	case apiclient.MachineHypervisorKindHyperV:
		return "Hyper-V"
	default:
		return "KVM"
	}
}
