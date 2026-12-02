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

package imagecache

import (
	"fmt"

	"github.com/snapflowio/microvm-go/types"
)

func validatePullPolicy(policy types.ImagePullPolicy) error {
	switch policy {
	case types.ImagePullIfNotPresent, types.ImagePullNever:
		return nil
	default:
		return fmt.Errorf("invalid image pull policy %q: expected %s or %s", policy, types.ImagePullIfNotPresent, types.ImagePullNever)
	}
}

func resolvedPlatformString(value string) string {
	platform, err := ResolvePlatform(value)
	if err != nil {
		return value
	}
	return platform.String()
}

func tagFromReference(reference string) string {
	ref, err := ParseImageRef(reference)
	if err != nil || ref.IsDigest() {
		return ""
	}
	return ref.Tag()
}
