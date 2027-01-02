// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"errors"

	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

const (
	CheckIsolation      = "workload-isolation"
	CheckKVM            = preflight.RequirementKVM
	CheckGVisor         = preflight.RequirementGVisor
	CheckHyperV         = preflight.RequirementHyperV
	CheckWindowsBuild   = preflight.RequirementWindowsBuild
	CheckPrivateData    = preflight.RequirementPrivateData
	CheckServiceAccount = hostservice.CheckServiceAccount
	CheckPrivateState   = hostservice.CheckPrivateState
	CheckNetworkPolicy  = preflight.RequirementNetworkPolicy
	CheckNetworkProcess = preflight.RequirementNetworkProcess
	CheckIPv4Forwarding = preflight.RequirementIPv4Forwarding
	CheckExt4Tools      = preflight.RequirementExt4Tools
	CheckVMLimits       = preflight.RequirementVMLimits
	CheckSystemd        = preflight.RequirementSystemd
	CheckReflink        = preflight.RequirementReflink
	CheckKernel         = preflight.RequirementKernel
	CheckStorage        = "storage"
	CheckClock          = "clock-sync"
	CheckHugePageDefrag = "hugepage-defrag"
	CheckLandlock       = "landlock"
	CheckKSM            = "ksm"
	CheckCPUMitigations = "cpu-mitigations"
	CheckGPUDiscovery   = "gpu-discovery"
	CheckIOMMU          = "iommu"
	CheckVFIO           = "vfio-pci"
	CheckGPUReserved    = "gpu-reserved"
	CheckIsolationProbe = "isolation-probe"
	CheckGPUUpdate      = preflight.RequirementGPUUpdate
	CheckGPUDriver      = preflight.RequirementGPUDriver
	CheckGPUSharing     = preflight.RequirementGPUSharing
)

const mitigationsSkipped = "not checked in the development profile, which runs only its owner's workloads"

var errIsolationProbeNotRun = errors.New("not run; it builds throwaway workload networks, so it only runs on request")
