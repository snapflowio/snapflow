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

//go:build windows

package preflight

import (
	"errors"
	"fmt"
	"math/bits"
	"slices"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	systemKernelVaShadowInformation     = 196
	systemSpeculationControlInformation = 201
	speculationControlFirstWordBytes    = 4

	processorKeyPath    = `HARDWARE\DESCRIPTION\System\CentralProcessor\0`
	processorVendorName = "VendorIdentifier"
	vendorIntel         = "GenuineIntel"
	vendorAMD           = "AuthenticAMD"
	exposureSeparator   = "; "
)

const (
	scfBpbEnabled                 = 0x01
	scfSsbdAvailable              = 0x100
	scfSsbdSupported              = 0x200
	scfSsbdRequired               = 0x1000
	scfHvL1tfStatusAvailable      = 0x20000
	scfHvL1tfProcessorNotAffected = 0x40000
	scfHvL1tfMitigationEnabled    = 0x80000
	scfMdsHardwareProtected       = 0x1000000
	scfMbClearEnabled             = 0x2000000
	scfMbClearReported            = 0x4000000
)

const (
	scf2SbdrSsdpHardwareProtected     = 0x01
	scf2FbsdpHardwareProtected        = 0x02
	scf2PsdpHardwareProtected         = 0x04
	scf2FbClearEnabled                = 0x08
	scf2FbClearReported               = 0x10
	scf2BhbDisabledSystemPolicy       = 0x40
	scf2BranchConfusionStatus         = 0x300
	scf2BranchConfusionReported       = 0x400
	scf2RdclHardwareProtectedReported = 0x800
	scf2RdclHardwareProtected         = 0x1000
	scf2GdsReported                   = 0x2000
	scf2GdsStatus                     = 0x1C000
	scf2SrsoReported                  = 0x20000
	scf2SrsoStatus                    = 0xC0000
	scf2RfdsReported                  = 0x400000
	scf2RfdsStatus                    = 0x1800000

	scf2StaleDataHardwareProtected = scf2SbdrSsdpHardwareProtected | scf2FbsdpHardwareProtected | scf2PsdpHardwareProtected
)

const (
	kvaShadowEnabled           = 0x01
	kvaShadowRequired          = 0x10
	kvaShadowRequiredAvailable = 0x20
	l1tfInvalidPteBitMask      = 0xfc0
)

const (
	statusHardwareImmune     = 2
	statusMitigated          = 3
	statusMitigatedAndLocked = 4
)

const (
	exposureBranchTarget    = "branch target injection (CVE-2017-5715)"
	exposureRogueCache      = "rogue data cache load (CVE-2017-5754)"
	exposureStoreBypass     = "speculative store bypass (CVE-2018-3639)"
	exposureL1TerminalFault = "L1 terminal fault (CVE-2018-3620)"
	exposureDataSampling    = "microarchitectural data sampling (CVE-2018-12130)"
	exposureStaleData       = "MMIO stale data (CVE-2022-21123)"
	exposureBranchHistory   = "branch history injection (CVE-2022-0001)"
	exposureGatherData      = "gather data sampling (CVE-2022-40982)"
	exposureRegisterFile    = "register file data sampling (CVE-2023-28746)"
	exposureBranchConfusion = "branch type confusion (CVE-2022-23825)"
	exposureReturnStack     = "speculative return stack overflow (CVE-2023-20569)"
)

type speculationState struct {
	vendor   string
	control  uint32
	extended uint32
	shadow   uint32
}

type exposure struct {
	name       string
	vulnerable bool
}

func CheckCPUMitigations() error {
	state, err := readSpeculationState()
	if err != nil {
		return err
	}
	if state.vendor != vendorIntel && state.vendor != vendorAMD {
		return fmt.Errorf("the CPU vendor %q has no known speculative-execution mitigation status", state.vendor)
	}
	var exposed []string
	for _, candidate := range state.exposures() {
		if candidate.vulnerable {
			exposed = append(exposed, candidate.name)
		}
	}
	if len(exposed) > 0 {
		return fmt.Errorf("unmitigated CPU vulnerabilities: %s", strings.Join(exposed, exposureSeparator))
	}
	return nil
}

func readSpeculationState() (speculationState, error) {
	vendor, err := processorVendor()
	if err != nil {
		return speculationState{}, err
	}
	var control [2]uint32
	var returned uint32
	if err := windows.NtQuerySystemInformation(systemSpeculationControlInformation, unsafe.Pointer(&control[0]),
		uint32(unsafe.Sizeof(control)), &returned); err != nil {
		return speculationState{}, fmt.Errorf("read the speculation control state: %w", err)
	}
	if returned <= speculationControlFirstWordBytes {
		control[1] = 0
	}
	var shadow uint32
	if err := windows.NtQuerySystemInformation(systemKernelVaShadowInformation, unsafe.Pointer(&shadow),
		uint32(unsafe.Sizeof(shadow)), &returned); err != nil {
		return speculationState{}, fmt.Errorf("read the kernel address space isolation state: %w", err)
	}
	return speculationState{vendor: vendor, control: control[0], extended: control[1], shadow: shadow}, nil
}

func processorVendor() (string, error) {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, processorKeyPath, registry.QUERY_VALUE)
	if err != nil {
		return "", fmt.Errorf("open the processor description: %w", err)
	}
	vendor, _, readErr := key.GetStringValue(processorVendorName)
	if err := errors.Join(readErr, key.Close()); err != nil {
		return "", fmt.Errorf("read the processor vendor: %w", err)
	}
	return strings.TrimSpace(vendor), nil
}

func (state speculationState) exposures() []exposure {
	intel, amd := state.vendor == vendorIntel, state.vendor == vendorAMD
	return []exposure{
		{exposureBranchTarget, !state.controls(scfBpbEnabled)},
		{exposureRogueCache, state.kernelShadowRequired() && state.shadow&kvaShadowEnabled == 0},
		{exposureStoreBypass, !state.controls(scfSsbdAvailable) || (state.controls(scfSsbdRequired) && !state.controls(scfSsbdSupported))},
		{exposureL1TerminalFault, intel && state.l1TerminalFaultExposed()},
		{exposureDataSampling, intel && !state.controls(scfMdsHardwareProtected) && !state.controls(scfMbClearReported|scfMbClearEnabled)},
		{exposureStaleData, intel && !state.extends(scf2StaleDataHardwareProtected) && !state.extends(scf2FbClearReported|scf2FbClearEnabled)},
		{exposureBranchHistory, intel && state.extended&scf2BhbDisabledSystemPolicy != 0},
		{exposureGatherData, intel && !state.reportsSafe(scf2GdsReported, scf2GdsStatus, statusMitigatedAndLocked)},
		{exposureRegisterFile, intel && !state.reportsSafe(scf2RfdsReported, scf2RfdsStatus)},
		{exposureBranchConfusion, amd && !state.reportsSafe(scf2BranchConfusionReported, scf2BranchConfusionStatus)},
		{exposureReturnStack, amd && !state.reportsSafe(scf2SrsoReported, scf2SrsoStatus)},
	}
}

func (state speculationState) controls(flags uint32) bool {
	return state.control&flags == flags
}

func (state speculationState) extends(flags uint32) bool {
	return state.extended&flags == flags
}

func (state speculationState) kernelShadowRequired() bool {
	if state.shadow&kvaShadowRequiredAvailable == 0 {
		return true
	}
	return state.shadow&kvaShadowRequired != 0
}

func (state speculationState) l1TerminalFaultExposed() bool {
	if state.extends(scf2RdclHardwareProtectedReported | scf2RdclHardwareProtected) {
		return false
	}
	if state.controls(scfHvL1tfStatusAvailable | scfHvL1tfProcessorNotAffected) {
		return false
	}
	guestsFlushed := state.controls(scfHvL1tfStatusAvailable | scfHvL1tfMitigationEnabled)
	hostInverted := state.shadow&l1tfInvalidPteBitMask != 0 && state.shadow&kvaShadowEnabled != 0
	return !guestsFlushed || !hostInverted
}

func (state speculationState) reportsSafe(reported, mask uint32, alsoSafe ...uint32) bool {
	if state.extended&reported == 0 {
		return false
	}
	status := (state.extended & mask) >> bits.TrailingZeros32(mask)
	return status == statusHardwareImmune || status == statusMitigated || slices.Contains(alsoSafe, status)
}
