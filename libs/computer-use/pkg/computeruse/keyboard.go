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

package computeruse

import (
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/go-vgo/robotgo"
	"github.com/snapflowio/computer-use/plugin"
)

type typingActionType int

const (
	typingActionText typingActionType = iota
	typingActionEnter
)

type typingAction struct {
	kind typingActionType
	text string
}

const maximumTypingDelayMilliseconds = 1000

func (u *ComputerUse) TypeText(req *plugin.KeyboardTypeRequest) error {
	u.input.Lock()
	defer u.input.Unlock()
	if req.Delay > maximumTypingDelayMilliseconds {
		return fmt.Errorf("typing delay must be at most %d milliseconds", maximumTypingDelayMilliseconds)
	}
	actions, err := buildTypingActions(req.Text)
	if err != nil {
		return err
	}

	for _, action := range actions {
		switch action.kind {
		case typingActionText:
			if err := typeString(action.text, req.Delay); err != nil {
				return err
			}
		case typingActionEnter:
			if err := robotgo.KeyTap("enter"); err != nil {
				return err
			}
			if req.Delay > 0 {
				time.Sleep(time.Duration(req.Delay) * time.Millisecond)
			}
		}
	}

	return nil
}

func typeString(text string, delay int) error {
	if delay > 0 {
		return robotgo.TypeStr(text, 0, delay)
	}
	return robotgo.TypeStr(text)
}

func buildTypingActions(text string) ([]typingAction, error) {
	text = strings.ReplaceAll(text, "\r\n", "\n")

	actions := make([]typingAction, 0)
	var currentText strings.Builder

	flushText := func() {
		if currentText.Len() == 0 {
			return
		}
		actions = append(actions, typingAction{
			kind: typingActionText,
			text: currentText.String(),
		})
		currentText.Reset()
	}

	for _, r := range text {
		switch r {
		case '\n', '\r':
			flushText()
			actions = append(actions, typingAction{kind: typingActionEnter})
		case '\t':
			return nil, fmt.Errorf(
				"keyboard.type does not translate '\\t' to Tab; use keyboard.press(\"tab\") for Tab key events",
			)
		case '\u2028', '\u2029':
			return nil, fmt.Errorf("unsupported separator character in keyboard.type: U+%04X", r)
		default:
			if unicode.IsControl(r) {
				return nil, fmt.Errorf("unsupported control character in keyboard.type: U+%04X", r)
			}
			currentText.WriteRune(r)
		}
	}

	flushText()
	return actions, nil
}

func (u *ComputerUse) PressKey(req *plugin.KeyboardPressRequest) error {
	u.input.Lock()
	defer u.input.Unlock()
	chord, err := normalizeKeyboardPress(req.Key, req.Modifiers)
	if err != nil {
		return err
	}
	return tapChord(chord)
}

func tapChord(chord normalizedChord) error {
	if len(chord.modifiers) > 0 {
		return robotgo.KeyTap(chord.key, chord.modifiers)
	}
	return robotgo.KeyTap(chord.key)
}

func (u *ComputerUse) PressHotkey(req *plugin.KeyboardHotkeyRequest) error {
	u.input.Lock()
	defer u.input.Unlock()
	chord, err := normalizeKeyboardHotkey(req.Keys)
	if err != nil {
		return err
	}
	return tapChord(chord)
}
