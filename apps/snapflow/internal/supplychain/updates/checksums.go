// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"errors"
	"fmt"
	"strings"

	"github.com/opencontainers/go-digest"
)

const checksumSeparator = "  "

func parseChecksums(encoded []byte) (map[string]string, error) {
	text, found := strings.CutSuffix(string(encoded), "\n")
	if !found || text == "" {
		return nil, errors.New("the signed checksums must be newline-terminated lines")
	}
	sums := map[string]string{}
	for line := range strings.SplitSeq(text, "\n") {
		encodedDigest, name, found := strings.Cut(line, checksumSeparator)
		if !found || digest.SHA256.Validate(encodedDigest) != nil || !validAssetName(name) {
			return nil, fmt.Errorf("the signed checksums hold a malformed line %q", line)
		}
		if _, duplicate := sums[name]; duplicate {
			return nil, fmt.Errorf("the signed checksums list %s twice", name)
		}
		sums[name] = digest.NewDigestFromEncoded(digest.SHA256, encodedDigest).String()
	}
	return sums, nil
}

func validAssetName(name string) bool {
	return name != "" && name != "." && name != ".." && !strings.ContainsAny(name, "/\\ \t\r")
}
