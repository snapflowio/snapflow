// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package edge

import "context"

type Component interface {
	Run(ctx context.Context) error
}

type registration struct {
	name      string
	component Component
	stopsLast bool
}

type registry []registration

func (components *registry) register(name string, component Component) {
	*components = append(*components, registration{name: name, component: component})
}

func (components *registry) registerStopsLast(name string, component Component) {
	*components = append(*components, registration{name: name, component: component, stopsLast: true})
}

func (components registry) serving() []registration {
	return components.filter(false)
}

func (components registry) finishing() []registration {
	return components.filter(true)
}

func (components registry) filter(stopsLast bool) []registration {
	var selected []registration
	for _, registered := range components {
		if registered.stopsLast == stopsLast {
			selected = append(selected, registered)
		}
	}
	return selected
}
