// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"encoding/json"
	"fmt"
)

const (
	ReportBodyBudget         = 96 * 1024
	reportEnvelopeAllowance  = 256
	reportSeparatorAllowance = 2
)

func ChunkByBudget[T any](items []T, itemLimit int) ([][]T, []T, error) {
	var chunks [][]T
	var oversized, current []T
	size := reportEnvelopeAllowance
	for _, item := range items {
		encoded, err := json.Marshal(item)
		if err != nil {
			return nil, nil, fmt.Errorf("encode a report item: %w", err)
		}
		itemSize := len(encoded) + reportSeparatorAllowance
		if reportEnvelopeAllowance+itemSize > ReportBodyBudget {
			oversized = append(oversized, item)
			continue
		}
		if len(current) > 0 && (len(current) >= itemLimit || size+itemSize > ReportBodyBudget) {
			chunks = append(chunks, current)
			current, size = nil, reportEnvelopeAllowance
		}
		current = append(current, item)
		size += itemSize
	}
	if len(current) > 0 {
		chunks = append(chunks, current)
	}
	return chunks, oversized, nil
}

func WithinBudget[T any](items []T, itemLimit int) ([]T, error) {
	chunks, _, err := ChunkByBudget(items, itemLimit)
	if err != nil {
		return nil, err
	}
	if len(chunks) == 0 {
		return []T{}, nil
	}
	return chunks[0], nil
}
