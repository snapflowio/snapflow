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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vhd.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"crypto/rand"
	"encoding/binary"
	"fmt"
	"math"
	"time"
)

const (
	diskFooterBytes       = 512
	diskSectorBytes       = 512
	diskAlignmentBytes    = 4096
	diskFooterCookie      = "conectix"
	diskCreator           = "snap"
	diskCreatorHost       = "Wi2k"
	diskFeatureReserved   = 2
	diskFormatVersion     = 0x00010000
	diskWithoutDataOffset = math.MaxUint64
	fixedDiskType         = 2
)

const (
	footerFeatures     = 8
	footerVersion      = 12
	footerDataOffset   = 16
	footerTimestamp    = 24
	footerCreator      = 28
	footerCreatorMajor = 32
	footerCreatorHost  = 36
	footerOriginalSize = 40
	footerCurrentSize  = 48
	footerGeometry     = 56
	footerDiskType     = 60
	footerChecksum     = 64
	footerIdentifier   = 68
	footerReserved     = 84
)

func newDiskFooter(size int64, createdAt time.Time) ([]byte, error) {
	if size <= 0 || size%diskAlignmentBytes != 0 {
		return nil, fmt.Errorf("a size of %d bytes is not a positive multiple of %d", size, diskAlignmentBytes)
	}
	footer := make([]byte, diskFooterBytes)
	order := binary.BigEndian
	copy(footer, diskFooterCookie)
	order.PutUint32(footer[footerFeatures:], diskFeatureReserved)
	order.PutUint32(footer[footerVersion:], diskFormatVersion)
	order.PutUint64(footer[footerDataOffset:], diskWithoutDataOffset)
	epoch := time.Date(2000, time.January, 1, 0, 0, 0, 0, time.UTC) //nolint:mnd // the virtual disk format counts time from the year 2000
	order.PutUint32(footer[footerTimestamp:], uint32(createdAt.Sub(epoch)/time.Second))
	copy(footer[footerCreator:], diskCreator)
	order.PutUint32(footer[footerCreatorMajor:], diskFormatVersion)
	copy(footer[footerCreatorHost:], diskCreatorHost)
	order.PutUint64(footer[footerOriginalSize:], uint64(size))
	order.PutUint64(footer[footerCurrentSize:], uint64(size))
	order.PutUint32(footer[footerGeometry:], diskGeometry(size/diskSectorBytes))
	order.PutUint32(footer[footerDiskType:], fixedDiskType)
	if _, err := rand.Read(footer[footerIdentifier:footerReserved]); err != nil {
		return nil, fmt.Errorf("create a virtual disk identifier: %w", err)
	}
	order.PutUint32(footer[footerChecksum:], diskChecksum(footer))
	return footer, nil
}

func diskChecksum(footer []byte) uint32 {
	var sum uint32
	for offset, value := range footer {
		if offset < footerChecksum || offset >= footerIdentifier {
			sum += uint32(value)
		}
	}
	return ^sum
}
