// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"encoding/hex"
	"slices"
)

const (
	releaseOS          = "linux"
	sha256DigestPrefix = "sha256:"
)

func architectures() []string {
	return []string{"amd64", "arm64"}
}

func supportedArchitecture(architecture string) bool {
	return slices.Contains(architectures(), architecture)
}

func sha256Digest(sum []byte) string {
	return sha256DigestPrefix + hex.EncodeToString(sum)
}
