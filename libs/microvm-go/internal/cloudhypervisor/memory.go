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

package cloudhypervisor

import "strings"

type KernelPageInitMode string

const (
	KernelPageInitPerformance KernelPageInitMode = "performance"
	KernelPageInitHardened    KernelPageInitMode = "hardened"
)

type MemoryPolicy struct {
	Enabled            bool
	KernelPageInitMode KernelPageInitMode
	ReclaimEnabled     bool
}

func DefaultMemoryPolicy() MemoryPolicy {
	return MemoryPolicy{
		Enabled:            true,
		KernelPageInitMode: KernelPageInitHardened,
		ReclaimEnabled:     true,
	}
}

func (p MemoryPolicy) Normalize() MemoryPolicy {
	defaults := DefaultMemoryPolicy()
	if p.KernelPageInitMode == "" {
		p.KernelPageInitMode = defaults.KernelPageInitMode
	}
	if p.KernelPageInitMode != KernelPageInitPerformance && p.KernelPageInitMode != KernelPageInitHardened {
		p.KernelPageInitMode = defaults.KernelPageInitMode
	}
	if !p.Enabled {
		p.ReclaimEnabled = false
	}
	return p
}

func (p MemoryPolicy) KernelArgs() []string {
	normalized := p.Normalize()
	if !normalized.Enabled {
		return nil
	}
	switch normalized.KernelPageInitMode {
	case KernelPageInitPerformance:
		return []string{"init_on_alloc=0", "init_on_free=0"}
	default:
		return []string{"init_on_alloc=1", "init_on_free=0"}
	}
}

func (p MemoryPolicy) GuestMemory(transparentHugePages bool) GuestMemoryConfig {
	normalized := p.Normalize()
	if !normalized.Enabled || !normalized.ReclaimEnabled {
		return GuestMemoryConfig{TransparentHugePages: transparentHugePages}
	}
	return GuestMemoryConfig{
		EnableBalloon:        true,
		FreePageReporting:    true,
		DeflateOnOOM:         true,
		FreePageHinting:      true,
		TransparentHugePages: transparentHugePages,
	}
}

func MergeKernelArgs(base string, extras ...string) string {
	tokens := strings.Fields(base)
	order := make([]string, 0, len(tokens))
	values := make(map[string]string, len(tokens))

	for _, token := range tokens {
		key := kernelArgKey(token)
		if _, ok := values[key]; !ok {
			order = append(order, key)
		}
		values[key] = token
	}
	for _, extra := range extras {
		for _, token := range strings.Fields(extra) {
			key := kernelArgKey(token)
			if _, ok := values[key]; !ok {
				order = append(order, key)
			}
			values[key] = token
		}
	}

	merged := make([]string, 0, len(order))
	for _, key := range order {
		merged = append(merged, values[key])
	}
	return strings.Join(merged, " ")
}

func kernelArgKey(token string) string {
	key, _, _ := strings.Cut(token, "=")
	return key
}
