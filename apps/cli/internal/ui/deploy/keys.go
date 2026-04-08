package deploy

import "charm.land/bubbles/v2/key"

type keyMap struct {
	Up    key.Binding
	Down  key.Binding
	Open  key.Binding
	Back  key.Binding
	Quit  key.Binding
	UpDir key.Binding
}

var keys = keyMap{
	Up: key.NewBinding(
		key.WithKeys("up", "j"),
		key.WithHelp("↑/j", "move up"),
	),
	Down: key.NewBinding(
		key.WithKeys("down", "k"),
		key.WithHelp("↓/k", "move down"),
	),
	Open: key.NewBinding(
		key.WithKeys("enter"),
		key.WithHelp("enter", "open/select"),
	),
	UpDir: key.NewBinding(
		key.WithKeys("backspace"),
		key.WithHelp("backspace", "parent dir"),
	),
	Back: key.NewBinding(
		key.WithKeys("esc"),
		key.WithHelp("esc", "back to menu"),
	),
	Quit: key.NewBinding(
		key.WithKeys("ctrl+c"),
		key.WithHelp("ctrl+c", "quit"),
	),
}

func (k keyMap) ShortHelp() []key.Binding {
	return []key.Binding{k.Up, k.Down, k.UpDir, k.Open, k.Back}
}

func (k keyMap) FullHelp() [][]key.Binding {
	return [][]key.Binding{{k.Up, k.Down, k.Open}, {k.UpDir, k.Back, k.Quit}}
}
