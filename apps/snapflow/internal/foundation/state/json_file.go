// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/tunnel-go/canonicaljson"
)

const jsonIndent = "  "

var errUndecodable = errors.New("the file does not decode")

func ReadJSONFile(path string, limit int, value any) (bool, error) {
	payload, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("read: %w", err)
	}
	if len(payload) > limit {
		return false, fmt.Errorf("the file exceeds its %d byte limit", limit)
	}
	if err := canonicaljson.DecodeStrict(payload, value); err != nil {
		return false, fmt.Errorf("%w: %w", errUndecodable, err)
	}
	return true, nil
}

func WriteJSONFile(path string, value any, directoryMode, fileMode os.FileMode) error {
	payload, err := json.MarshalIndent(value, "", jsonIndent)
	if err != nil {
		return fmt.Errorf("encode: %w", err)
	}
	if err := trustedpath.Create(filepath.Dir(path), directoryMode); err != nil {
		return fmt.Errorf("create the directory: %w", err)
	}
	if err := atomicfile.WriteFile(path, append(payload, '\n'), fileMode); err != nil {
		return fmt.Errorf("commit: %w", err)
	}
	return nil
}
