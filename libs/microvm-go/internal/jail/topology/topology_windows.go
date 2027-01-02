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

package topology

import (
	"errors"
	"fmt"
	"math/bits"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	relationProcessorCore  = 0
	processorsPerGroup     = 64
	processorInfoHeader    = 8
	processorMasksInHeader = 1
)

type processorInfo struct {
	relationship uint32
	size         uint32
	flags        byte
	efficiency   byte
	reserved     [20]byte
	groupCount   uint16
}

type processorMask struct {
	mask     uint64
	group    uint16
	reserved [3]uint16
}

func Cores() ([][]int, error) {
	information, err := processorInformation()
	if err != nil {
		return nil, err
	}
	var cores [][]int
	for len(information) >= int(unsafe.Sizeof(processorInfo{})) {
		entry := (*processorInfo)(unsafe.Pointer(&information[0]))
		if int(entry.size) > len(information) || entry.size < processorInfoHeader {
			return nil, errors.New("read CPU topology: the processor list is malformed")
		}
		masks := unsafe.Slice((*processorMask)(unsafe.Pointer(&information[unsafe.Sizeof(processorInfo{})])), max(entry.groupCount, processorMasksInHeader))
		cores = append(cores, coreProcessors(masks))
		information = information[entry.size:]
	}
	if len(cores) == 0 {
		return nil, errors.New("read CPU topology: no processor core was reported")
	}
	return cores, nil
}

func processorInformation() ([]byte, error) {
	query := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetLogicalProcessorInformationEx")
	var size uint32
	for {
		var target *byte
		information := make([]byte, size)
		if size > 0 {
			target = &information[0]
		}
		succeeded, _, err := query.Call(relationProcessorCore, uintptr(unsafe.Pointer(target)), uintptr(unsafe.Pointer(&size)))
		if succeeded != 0 {
			return information[:size], nil
		}
		if !errors.Is(err, windows.ERROR_INSUFFICIENT_BUFFER) {
			return nil, fmt.Errorf("read CPU topology: %w", err)
		}
	}
}

func coreProcessors(masks []processorMask) []int {
	var processors []int
	for _, affinity := range masks {
		for mask := affinity.mask; mask != 0; mask &= mask - 1 {
			processors = append(processors, int(affinity.group)*processorsPerGroup+bits.TrailingZeros64(mask))
		}
	}
	return processors
}

func SharesCoresAcrossGroups() (bool, error) {
	return true, nil
}
