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

package guestinit

import (
	"fmt"
	"slices"
	"unsafe"

	"github.com/elastic/go-seccomp-bpf"
	"github.com/elastic/go-seccomp-bpf/arch"
	"golang.org/x/net/bpf"
	"golang.org/x/sys/unix"
)

const (
	seccompFirstArgument       = 0
	seccompNumberOffset        = 0
	seccompArchitectureOffset  = 4
	seccompWordBytes           = 4
	seccompUnavailableSyscall  = seccomp.ActionErrno | seccomp.Action(unix.ENOSYS)
	seccompSocketSyscall       = "socket"
	seccompSocketPairSyscall   = "socketpair"
	seccompPersonalitySyscall  = "personality"
	seccompCloneSyscall        = "clone"
	seccompClone3Syscall       = "clone3"
	seccompNativeArchitecture  = ""
	seccompSocketFamilyAllowed = seccomp.LessThan
)

func loadDefaultSeccompProfile(capabilities []int) error {
	program, err := defaultSeccompProgram(capabilities)
	if err != nil {
		return err
	}
	raw, err := bpf.Assemble(program)
	if err != nil {
		return fmt.Errorf("encode the default seccomp profile: %w", err)
	}
	filters := make([]unix.SockFilter, 0, len(raw))
	for _, instruction := range raw {
		filters = append(filters, unix.SockFilter{Code: instruction.Op, Jt: instruction.Jt, Jf: instruction.Jf, K: instruction.K})
	}
	filter := unix.SockFprog{Len: uint16(len(filters)), Filter: &filters[0]}
	if err := unix.Prctl(unix.PR_SET_SECCOMP, unix.SECCOMP_MODE_FILTER, uintptr(unsafe.Pointer(&filter)), 0, 0); err != nil {
		return fmt.Errorf("load the default seccomp profile: %w", err)
	}
	return nil
}

func defaultSeccompProgram(capabilities []int) ([]bpf.Instruction, error) {
	native, err := arch.GetInfo(seccompNativeArchitecture)
	if err != nil {
		return nil, fmt.Errorf("resolve the seccomp architecture: %w", err)
	}
	policy := seccomp.Policy{DefaultAction: seccomp.ActionErrno, Syscalls: seccompGroups(native, capabilities)}
	program, err := policy.Assemble()
	if err != nil {
		return nil, fmt.Errorf("assemble the seccomp filter of %s programs: %w", native.Name, err)
	}
	compatible, exists := compatibleArchitecture(native)
	if !exists {
		return program, nil
	}
	section, err := seccompSection(compatible, seccompGroups(compatible, capabilities))
	if err != nil {
		return nil, fmt.Errorf("assemble the seccomp filter of %s programs: %w", compatible.Name, err)
	}
	section = append([]bpf.Instruction{bpf.LoadAbsolute{Off: seccompNumberOffset, Size: seccompWordBytes}}, section...)
	return slices.Concat([]bpf.Instruction{
		bpf.LoadAbsolute{Off: seccompArchitectureOffset, Size: seccompWordBytes},
		bpf.JumpIf{Cond: bpf.JumpEqual, Val: uint32(compatible.ID), SkipTrue: 1},
		bpf.Jump{Skip: uint32(len(section))},
	}, section, program), nil
}

func compatibleArchitecture(native *arch.Info) (*arch.Info, bool) {
	switch native.ID {
	case arch.X86_64.ID:
		return arch.I386, true
	case arch.AARCH64.ID:
		return arch.ARM, true
	default:
		return nil, false
	}
}

func seccompSection(architecture *arch.Info, groups []seccomp.SyscallGroup) ([]bpf.Instruction, error) {
	program := seccomp.NewProgram()
	for _, group := range groups {
		calls := groupCalls(architecture, group)
		if len(calls) == 0 {
			continue
		}
		action, next := program.NewLabel(), program.NewLabel()
		for index, call := range calls {
			call.Assemble(&program, index < len(calls)-1, action, next)
		}
		program.SetLabel(action)
		program.Ret(group.Action)
		program.SetLabel(next)
	}
	program.Ret(seccomp.ActionErrno)
	return program.Assemble()
}

func groupCalls(architecture *arch.Info, group seccomp.SyscallGroup) []seccomp.SyscallWithConditions {
	calls := make([]seccomp.SyscallWithConditions, 0, len(group.Names)+len(group.NamesWithCondtions))
	for _, name := range group.Names {
		calls = append(calls, seccomp.SyscallWithConditions{Num: uint32(architecture.SyscallNames[name])})
	}
	for _, rule := range group.NamesWithCondtions {
		number := uint32(architecture.SyscallNames[rule.Name])
		index := slices.IndexFunc(calls, func(call seccomp.SyscallWithConditions) bool { return call.Num == number })
		if index < 0 {
			index = len(calls)
			calls = append(calls, seccomp.SyscallWithConditions{Num: number})
		}
		calls[index].Conditions = append(calls[index].Conditions, rule.Conditions)
	}
	return calls
}

func seccompGroups(architecture *arch.Info, capabilities []int) []seccomp.SyscallGroup {
	known := func(name string) bool {
		_, found := architecture.SyscallNames[name]
		return found
	}
	allowed := slices.DeleteFunc(seccompAllowedSyscalls(), func(name string) bool { return !known(name) })
	groups := []seccomp.SyscallGroup{
		{Names: allowed, Action: seccomp.ActionAllow},
		{NamesWithCondtions: seccompArgumentRules(), Action: seccomp.ActionAllow},
	}
	sysAdmin := slices.Contains(capabilities, unix.CAP_SYS_ADMIN)
	if !sysAdmin {
		groups = append(groups,
			seccomp.SyscallGroup{NamesWithCondtions: []seccomp.NameWithConditions{{
				Name:       seccompCloneSyscall,
				Conditions: seccomp.ArgumentConditions{{Argument: seccompFirstArgument, Operation: seccomp.BitsNotSet, Value: seccompCloneNamespaceFlags}},
			}}, Action: seccomp.ActionAllow},
			seccomp.SyscallGroup{Names: []string{seccompClone3Syscall}, Action: seccompUnavailableSyscall},
		)
	}
	for _, rule := range seccompCapabilityRules() {
		if !slices.Contains(capabilities, rule.capability) {
			continue
		}
		names := slices.DeleteFunc(slices.Clone(rule.syscalls), func(name string) bool { return !known(name) })
		groups = append(groups, seccomp.SyscallGroup{Names: names, Action: seccomp.ActionAllow})
	}
	return groups
}

func seccompArgumentRules() []seccomp.NameWithConditions {
	rules := []seccomp.NameWithConditions{argumentRule(seccompSocketSyscall, seccompSocketFamilyBelow, seccompSocketFamilyAllowed)}
	for _, family := range seccompSocketFamilies() {
		rules = append(rules, argumentRule(seccompSocketSyscall, family, seccomp.Equal))
	}
	for _, family := range seccompSocketPairFamilies() {
		rules = append(rules, argumentRule(seccompSocketPairSyscall, family, seccomp.Equal))
	}
	for _, persona := range seccompPersonalities() {
		rules = append(rules, argumentRule(seccompPersonalitySyscall, persona, seccomp.Equal))
	}
	return rules
}

func argumentRule(name string, value uint64, operation seccomp.Operation) seccomp.NameWithConditions {
	return seccomp.NameWithConditions{
		Name:       name,
		Conditions: seccomp.ArgumentConditions{{Argument: seccompFirstArgument, Operation: operation, Value: value}},
	}
}
