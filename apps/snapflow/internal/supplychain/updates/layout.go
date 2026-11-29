// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strings"
)

const (
	releaseOS          = "linux"
	sha256DigestPrefix = "sha256:"
	sha256HexLength    = 2 * sha256.Size
	lowercaseHex       = "0123456789abcdef"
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

func validSHA256(value string) bool {
	encoded, found := strings.CutPrefix(value, sha256DigestPrefix)
	if !found || len(encoded) != sha256HexLength {
		return false
	}
	for _, character := range encoded {
		if !strings.ContainsRune(lowercaseHex, character) {
			return false
		}
	}
	return true
}
