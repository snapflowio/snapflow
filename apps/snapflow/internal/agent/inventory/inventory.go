// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package inventory

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	digestLineSeparator  = "\n"
	digestFieldSeparator = ":"
)

type identifierSource interface {
	identifiers() (map[apiclient.FingerprintKind][]string, error)
}

func Collect(ctx context.Context, gpuUUIDs []string) (*apiclient.HostInventory, error) {
	values, err := hostIdentifiers().identifiers()
	if err != nil {
		return nil, err
	}
	values[apiclient.FingerprintKindGpuUuid] = gpuUUIDs
	components := fingerprints(values)
	model, err := cpuModel(ctx)
	if err != nil {
		return nil, err
	}
	return &apiclient.HostInventory{
		Components:      components,
		InventoryDigest: Digest(components),
		CpuModel:        model,
	}, nil
}

func Digest(components []apiclient.FingerprintComponent) string {
	lines := make([]string, 0, len(components))
	for _, component := range components {
		lines = append(lines, string(component.Kind)+digestFieldSeparator+component.ValueDigest)
	}
	slices.Sort(lines)
	digest := sha256.Sum256([]byte(strings.Join(lines, digestLineSeparator)))
	return hex.EncodeToString(digest[:])
}

func fingerprints(values map[apiclient.FingerprintKind][]string) []apiclient.FingerprintComponent {
	unique := map[apiclient.FingerprintComponent]bool{}
	for kind, kindValues := range values {
		for _, value := range kindValues {
			normalized := strings.TrimSpace(value)
			if !meaningful(normalized) {
				continue
			}
			unique[apiclient.FingerprintComponent{Kind: kind, ValueDigest: ValueDigest(normalized)}] = true
		}
	}
	result := slices.AppendSeq(make([]apiclient.FingerprintComponent, 0, len(unique)), maps.Keys(unique))
	slices.SortFunc(result, func(left, right apiclient.FingerprintComponent) int {
		return cmp.Or(cmp.Compare(left.Kind, right.Kind), strings.Compare(left.ValueDigest, right.ValueDigest))
	})
	return result
}

func ValueDigest(value string) string {
	digest := sha256.Sum256([]byte(strings.TrimSpace(value)))
	return hex.EncodeToString(digest[:])
}

func cpuModel(ctx context.Context) (string, error) {
	processors, err := cpu.InfoWithContext(ctx)
	if err != nil {
		return "", fmt.Errorf("read host CPU model: %w", err)
	}
	for _, processor := range processors {
		if model := strings.TrimSpace(processor.ModelName); model != "" {
			return model, nil
		}
	}
	return "", errors.New("host CPU model is unavailable")
}
