package configform

import (
	"strings"

	"charm.land/bubbles/v2/help"
	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"

	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/common"
)

type SavedMsg struct{ Config *config.Config }

type Model struct {
	inputs         []textinput.Model
	focus          int
	help           help.Model
	err            string
	viewportWidth  int
	viewportHeight int
}

func New() Model {
	inputs := make([]textinput.Model, 3)
	for i := range inputs {
		t := textinput.New()
		t.CharLimit = 128

		s := t.Styles()
		s.Cursor.Color = lipgloss.Color("205")
		s.Focused.Prompt = common.FocusedFieldStyle
		s.Focused.Text = common.FocusedFieldStyle
		s.Blurred.Prompt = common.BlurredFieldStyle
		s.Blurred.Text = common.BlurredFieldStyle
		t.SetStyles(s)

		inputs[i] = t

	}

	inputs[0].Placeholder = "Camunda REST API URL (e.g. http://localhost:8080)"
	inputs[1].Placeholder = "Username"
	inputs[2].Placeholder = "Password"
	inputs[2].EchoMode = textinput.EchoPassword

	inputs[0].Focus()

	return Model{
		inputs:         inputs,
		focus:          0,
		help:           help.New(),
		err:            "",
		viewportWidth:  0,
		viewportHeight: 0,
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

func (m Model) Init() tea.Cmd {
	return textinput.Blink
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
	case tea.KeyPressMsg:
		switch msg.String() {
		case "tab", "down":
			m.moveFocus((m.focus + 1) % len(m.inputs))
			return m, nil
		case "shift+tab", "up":
			m.moveFocus((m.focus - 1 + len(m.inputs)) % len(m.inputs))
			return m, nil
		case "enter":
			cfg := config.New(m.inputs[0].Value(), m.inputs[1].Value(), m.inputs[2].Value())

			if err := cfg.Validate(); err != nil {
				m.err = err.Error()
				return m, nil
			}

			if err := cfg.Store(); err != nil {
				m.err = err.Error()
				return m, nil
			}

			return m, func() tea.Msg {
				return SavedMsg{Config: cfg}
			}
		}
	}

	cmds := make([]tea.Cmd, len(m.inputs))
	for i := range m.inputs {
		m.inputs[i], cmds[i] = m.inputs[i].Update(msg)
	}

	return m, tea.Batch(cmds...)
}

func (m Model) View() tea.View {
	var body strings.Builder
	body.WriteString(common.TitleStyle.Render("Configuration") + "\n\n")
	body.WriteString("Please enter your Camunda cluster credentials:\n\n")
	body.WriteString("URL:\n" + m.inputs[0].View() + "\n\n")
	body.WriteString("Username:\n" + m.inputs[1].View() + "\n\n")
	body.WriteString("Password:\n" + m.inputs[2].View() + "\n\n")

	if m.err != "" {
		body.WriteString(common.ErrorStyle.Render("Error: "+m.err) + "\n")
	}

	helpText := m.help.View(keys)

	return common.RenderShell(common.ShellOptions{
		Style:          common.ScreenStyle,
		ViewportWidth:  m.viewportWidth,
		ViewportHeight: m.viewportHeight,
		Body:           body.String(),
		Footer:         helpText,
	})
}
