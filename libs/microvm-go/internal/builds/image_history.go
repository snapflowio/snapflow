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

package builds

import (
	"fmt"
	"maps"
	"slices"
	"strings"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/mutate"
	"github.com/snapflowio/microvm-go"
)

const redactedArgument = "=[redacted]"

func withoutBuildValues(image v1.Image, request microvm.BuildRequest) (v1.Image, error) {
	values := sensitiveValues(request)
	if len(values) == 0 {
		return image, nil
	}
	config, err := image.ConfigFile()
	if err != nil {
		return nil, fmt.Errorf("read the built image configuration: %w", err)
	}
	cleaned := config.DeepCopy()
	for index := range cleaned.History {
		entry := &cleaned.History[index]
		if entry.CreatedBy, err = withoutValues(entry.CreatedBy, values); err != nil {
			return nil, fmt.Errorf("clean the image history: %w", err)
		}
		if entry.Comment, err = withoutValues(entry.Comment, values); err != nil {
			return nil, fmt.Errorf("clean the image history: %w", err)
		}
	}
	if slices.Equal(cleaned.History, config.History) {
		return image, nil
	}
	redacted, err := mutate.ConfigFile(image, cleaned)
	if err != nil {
		return nil, fmt.Errorf("replace the built image configuration: %w", err)
	}
	return redacted, nil
}

func withoutValues(text string, values map[string]string) (string, error) {
	for _, name := range slices.Sorted(maps.Keys(values)) {
		if value := values[name]; value != "" {
			text = strings.ReplaceAll(text, name+"="+value, name+redactedArgument)
		}
	}
	return redactText(text, values)
}
