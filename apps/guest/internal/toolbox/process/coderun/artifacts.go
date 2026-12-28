// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package coderun

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

const ArtifactMarker = "dtn_artifact_k39fd2:"

type rawArtifact struct {
	Type  string          `json:"type"`
	Value json.RawMessage `json:"value"`
}

func ParseArtifacts(output string) (string, *Artifacts, error) {
	var charts []Chart
	var failures []error
	cleanedOutput := scanArtifacts(output, func(index int, payload string) {
		chart, isChart, err := parseChartArtifact(payload)
		if err != nil {
			failures = append(failures, fmt.Errorf("artifact %d: %w", index, err))
			return
		}
		if isChart {
			charts = append(charts, chart)
		}
	})
	var artifacts *Artifacts
	if len(charts) > 0 {
		artifacts = &Artifacts{Charts: charts}
	}
	return cleanedOutput, artifacts, errors.Join(failures...)
}

func StripArtifacts(output string) string {
	return scanArtifacts(output, func(int, string) {})
}

func scanArtifacts(output string, visit func(index int, payload string)) string {
	lines := strings.Split(output, "\n")
	filtered := make([]string, 0, len(lines))
	index := 0
	for _, line := range lines {
		if !strings.HasPrefix(line, ArtifactMarker) {
			filtered = append(filtered, line)
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, ArtifactMarker))
		if payload == "" {
			continue
		}
		visit(index, payload)
		index++
	}
	return strings.Join(filtered, "\n")
}

func parseChartArtifact(payload string) (Chart, bool, error) {
	var artifact rawArtifact
	if err := json.Unmarshal([]byte(payload), &artifact); err != nil {
		return Chart{}, false, fmt.Errorf("decode artifact: %w", err)
	}
	if artifact.Type != "chart" || len(artifact.Value) == 0 {
		return Chart{}, false, nil
	}
	var chart Chart
	if err := json.Unmarshal(artifact.Value, &chart); err != nil {
		return Chart{}, false, fmt.Errorf("decode chart: %w", err)
	}
	return chart, true, nil
}
