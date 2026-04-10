package form

import (
	"strings"

	"charm.land/bubbles/v2/help"
	"charm.land/bubbles/v2/key"
	"charm.land/bubbles/v2/spinner"
	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
)

type Field struct {
	Key          string
	Label        string
	Placeholder  string
	InitialValue string
	Secret       bool
}

type Config struct {
	Title           string
	Description     string
	Fields          []Field
	CanNavigateBack bool
	LoadingText     string
}

type Model struct {
	cfg            Config
	inputs         []textinput.Model
	focus          int
	help           help.Model
	spinner        spinner.Model
	loading        bool
	err            string
	viewportWidth  int
	viewportHeight int
	keys           keyMap
}

type SubmitMsg struct {
	Values map[string]string
}

type SetLoadingMsg struct{ Value bool }
type SetErrorMsg struct{ Text string }
type ClearErrorMsg struct{}
type ResetMsg struct{}

func New(cfg Config) Model {
	inputs := make([]textinput.Model, len(cfg.Fields))
	for i, f := range cfg.Fields {
		t := textinput.New()
		t.CharLimit = 128
		t.Placeholder = f.Placeholder
		t.SetValue(f.InitialValue)
		if f.Secret {
			t.EchoMode = textinput.EchoPassword
		}

		s := t.Styles()
		s.Cursor.Color = common.PrimaryColor
		s.Focused.Prompt = common.FocusedFieldStyle
		s.Focused.Text = common.FocusedFieldStyle
		s.Blurred.Prompt = common.BlurredFieldStyle
		s.Blurred.Text = common.BlurredFieldStyle
		t.SetStyles(s)

		inputs[i] = t
	}
	if len(inputs) > 0 {
		inputs[0].Focus()
	}

	sp := spinner.New()
	sp.Spinner = spinner.Dot
	sp.Style = common.FocusedFieldStyle

	return Model{
		cfg:     cfg,
		inputs:  inputs,
		help:    help.New(),
		spinner: sp,
		keys:    keys,
	}
}

func (m *Model) moveFocus(next int) {
	m.focus = next
	for i := range m.inputs {
		if i == m.focus {
			m.inputs[i].Focus()
		} else {
			m.inputs[i].Blur()
		}
	}
}

func (m Model) values() map[string]string {
	out := make(map[string]string, len(m.cfg.Fields))
	for i, f := range m.cfg.Fields {
		out[f.Key] = m.inputs[i].Value()
	}
	return out
}

func SetLoading(value bool) tea.Cmd {
	return func() tea.Msg { return SetLoadingMsg{Value: value} }
}
func SetError(text string) tea.Cmd {
	return func() tea.Msg { return SetErrorMsg{Text: text} }
}
func ClearError() tea.Cmd {
	return func() tea.Msg { return ClearErrorMsg{} }
}
func Reset() tea.Cmd {
	return func() tea.Msg { return ResetMsg{} }
}

func (m Model) Init() tea.Cmd {
	return tea.Batch(textinput.Blink, m.spinner.Tick)
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.viewportWidth = msg.Width
		m.viewportHeight = msg.Height

		contentWidth, _ := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.help.SetWidth(contentWidth)

		cmds := make([]tea.Cmd, len(m.inputs))
		for i := range m.inputs {
			m.inputs[i].SetWidth(contentWidth)
			_, cmds[i] = m.inputs[i].Update(msg)
		}
		return m, tea.Batch(cmds...)

	case SetLoadingMsg:
		m.loading = msg.Value
		if m.loading {
			return m, m.spinner.Tick
		}
		return m, nil

	case SetErrorMsg:
		m.err = msg.Text
		return m, nil

	case ClearErrorMsg:
		m.err = ""
		return m, nil

	case ResetMsg:
		m.err = ""
		m.loading = false
		for i := range m.inputs {
			m.inputs[i].SetValue("")
		}
		m.focus = 0
		for i := range m.inputs {
			if i == 0 {
				m.inputs[i].Focus()
			} else {
				m.inputs[i].Blur()
			}
		}
		return m, nil

	case tea.KeyPressMsg:
		if key.Matches(msg, m.keys.Back) && m.cfg.CanNavigateBack {
			return m, func() tea.Msg { return common.NavigateBackMsg{} }
		}
		if m.loading {
			break
		}

		switch {
		case key.Matches(msg, m.keys.Down):
			m.moveFocus((m.focus + 1) % len(m.inputs))
			return m, nil
		case key.Matches(msg, m.keys.Up):
			m.moveFocus((m.focus - 1 + len(m.inputs)) % len(m.inputs))
			return m, nil
		case key.Matches(msg, m.keys.Submit):
			return m, func() tea.Msg { return SubmitMsg{Values: m.values()} }
		}
	}

	if m.loading {
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	}

	cmds := make([]tea.Cmd, len(m.inputs))
	for i := range m.inputs {
		m.inputs[i], cmds[i] = m.inputs[i].Update(msg)
	}
	return m, tea.Batch(cmds...)
}

func (m Model) View() tea.View {
	var body strings.Builder
	body.WriteString(common.TitleStyle.Render(m.cfg.Title) + "\n\n")
	if m.cfg.Description != "" {
		body.WriteString(m.cfg.Description + "\n\n")
	}

	for i, f := range m.cfg.Fields {
		body.WriteString(f.Label + ":\n")
		body.WriteString(m.inputs[i].View() + "\n\n")
	}

	if m.loading && m.cfg.LoadingText != "" {
		body.WriteString(m.spinner.View() + " " + m.cfg.LoadingText + "\n")
	}

	if m.err != "" {
		body.WriteString(common.ErrorStyle.Render("Error: "+m.err) + "\n")
	}

	helpText := m.help.View(m)
	return common.RenderShell(common.ShellOptions{
		Style:          common.ScreenStyle,
		ViewportWidth:  m.viewportWidth,
		ViewportHeight: m.viewportHeight,
		Body:           common.FormBodyStyle.Render(body.String()),
		Footer:         common.FormBodyStyle.Render(helpText),
	})
}
