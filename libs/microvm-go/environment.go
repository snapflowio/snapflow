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

package microvm

import (
	"errors"
	"fmt"
	"regexp"
	"strings"

	"github.com/google/uuid"
)

const (
	EnvironmentDomain          = "internal"
	MaxEnvironmentMemberNames  = 64
	maxDomainNameLength        = 253
	maxSearchDomains           = 6
	maxEnvironmentNameLength   = maxDomainNameLength - len("."+EnvironmentDomain)
	environmentNameDescription = "lowercase DNS labels without the " + EnvironmentDomain + " suffix"
)

var domainNamePattern = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$`)

type Environment struct {
	ID      string              `json:"id"`
	Members []EnvironmentMember `json:"members"`
}

type EnvironmentMember struct {
	InstanceID string   `json:"instanceId"`
	Names      []string `json:"names"`
}

func ValidateEnvironments(environments []Environment) error {
	var failures []error
	identifiers := make(map[string]struct{}, len(environments))
	members := make(map[string]string)
	for _, environment := range environments {
		if err := uuid.Validate(environment.ID); err != nil {
			failures = append(failures, fmt.Errorf("environment id %q is not a UUID", environment.ID))
		}
		if _, duplicate := identifiers[environment.ID]; duplicate {
			failures = append(failures, fmt.Errorf("environment %s is listed twice", environment.ID))
		}
		identifiers[environment.ID] = struct{}{}
		for _, member := range environment.Members {
			if other, taken := members[member.InstanceID]; taken {
				failures = append(failures, fmt.Errorf("instance %s is in environment %s and in environment %s", member.InstanceID, other, environment.ID))
			}
			members[member.InstanceID] = environment.ID
			failures = append(failures, member.validate())
		}
	}
	return errors.Join(failures...)
}

func (member EnvironmentMember) validate() error {
	if err := uuid.Validate(member.InstanceID); err != nil {
		return fmt.Errorf("environment member %q is not a UUID", member.InstanceID)
	}
	if len(member.Names) > MaxEnvironmentMemberNames {
		return fmt.Errorf("environment member %s has more than %d names", member.InstanceID, MaxEnvironmentMemberNames)
	}
	for _, name := range member.Names {
		if len(name) > maxEnvironmentNameLength || !domainNamePattern.MatchString(name) ||
			name == EnvironmentDomain || strings.HasSuffix(name, "."+EnvironmentDomain) {
			return fmt.Errorf("environment member %s has an invalid name %q; names are %s", member.InstanceID, name, environmentNameDescription)
		}
	}
	return nil
}
