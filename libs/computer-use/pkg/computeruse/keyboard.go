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
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/go-vgo/robotgo"
	"github.com/snapflowio/computer-use/plugin"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const maximumTypingDelayMilliseconds = 1000

var errTypingStopped = errors.New("typing was stopped")

func (u *ComputerUse) TypeText(req *plugin.KeyboardTypeRequest) error {
	ctx := u.typingContext()
	releaseInput, err := u.lockInput()
	if err != nil {
		return err
	}
	defer releaseInput()
	if ctx.Err() != nil {
		return errTypingStopped
	}
	if req.Delay > maximumTypingDelayMilliseconds {
		return fmt.Errorf("typing delay must be at most %d milliseconds", maximumTypingDelayMilliseconds)
	}
	text := strings.ReplaceAll(req.Text, "\r\n", "\n")
	if err := validateTypedText(text); err != nil {
		return err
	}
	delay := time.Duration(req.Delay) * time.Millisecond
	for _, character := range text {
		if err := typeCharacter(character); err != nil {
			return err
		}
		if !reconnect.Wait(ctx, delay) {
			return errTypingStopped
		}
	}
	return nil
}

func (u *ComputerUse) typingContext() context.Context {
	u.typingMu.Lock()
	defer u.typingMu.Unlock()
	return u.typing
}

func (u *ComputerUse) allowTyping() {
	u.typingMu.Lock()
	defer u.typingMu.Unlock()
	u.typing, u.stopTyping = context.WithCancel(context.Background())
}

func (u *ComputerUse) interruptTyping() {
	u.typingMu.Lock()
	defer u.typingMu.Unlock()
	u.stopTyping()
}

func typeCharacter(character rune) error {
	if isLineBreak(character) {
		return robotgo.KeyTap("enter")
	}
	return robotgo.TypeStr(string(character))
}

func isLineBreak(character rune) bool {
	return character == '\n' || character == '\r'
}

func validateTypedText(text string) error {
	for _, character := range text {
		switch {
		case isLineBreak(character):
		case character == '\t':
			return errors.New(
				"keyboard.type does not translate '\\t' to Tab; use keyboard.press(\"tab\") for Tab key events",
			)
		case character == '\u2028' || character == '\u2029':
			return fmt.Errorf("unsupported separator character in keyboard.type: U+%04X", character)
		case unicode.IsControl(character):
			return fmt.Errorf("unsupported control character in keyboard.type: U+%04X", character)
		}
	}
	return nil
}

func (u *ComputerUse) PressKey(req *plugin.KeyboardPressRequest) error {
	releaseInput, err := u.lockInput()
	if err != nil {
		return err
	}
	defer releaseInput()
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
	releaseInput, err := u.lockInput()
	if err != nil {
		return err
	}
	defer releaseInput()
	chord, err := normalizeKeyboardHotkey(req.Keys)
	if err != nil {
		return err
	}
	return tapChord(chord)
}
