package configform

import (
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/form"
)

type SavedMsg struct{ Config *config.Config }

type saveSuccessMsg struct{ Config *config.Config }
type saveErrorMsg struct{ Err error }

type Model struct {
	form form.Model
}

func New() Model {
	return NewFromConfig(nil)
}

func NewFromConfig(existing *config.Config) Model {
	canNavigateBack := existing != nil
	if existing == nil {
		existing = &config.Config{}
	}

	cfg := form.Config{
		Title:           "Configuration",
		Description:     "Please enter your Camunda cluster credentials:",
		CanNavigateBack: canNavigateBack,
		LoadingText:     "Validating and saving configuration...",
		Fields: []form.Field{
			{
				Key:          "url",
				Label:        "URL",
				Placeholder:  "Camunda REST API URL (e.g. http://localhost:8080)",
				InitialValue: existing.URL,
			},
			{
				Key:          "username",
				Label:        "Username",
				Placeholder:  "Username",
				InitialValue: existing.Username,
			},
			{
				Key:          "password",
				Label:        "Password",
				Placeholder:  "Password",
				InitialValue: existing.Password,
				Secret:       true,
			},
		},
	}

	return Model{form: form.New(cfg)}
}

func (m Model) Init() tea.Cmd {
	return m.form.Init()
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case form.SubmitMsg:
		cmd := func() tea.Msg {
			cfg := &config.Config{
				URL:      msg.Values["url"],
				Username: msg.Values["username"],
				Password: msg.Values["password"],
			}
			if err := cfg.Validate(); err != nil {
				return saveErrorMsg{Err: err}
			}
			if err := cfg.Store(); err != nil {
				return saveErrorMsg{Err: err}
			}
			return saveSuccessMsg{Config: cfg}
		}
		return m, tea.Batch(form.ClearError(), form.SetLoading(true), cmd)

	case saveErrorMsg:
		return m, tea.Batch(form.SetLoading(false), form.SetError(msg.Err.Error()))

	case saveSuccessMsg:
		return m, tea.Batch(
			form.SetLoading(false),
			func() tea.Msg { return SavedMsg{Config: msg.Config} },
		)
	}

	next, cmd := m.form.Update(msg)
	m.form = next.(form.Model)
	return m, cmd
}

func (m Model) View() tea.View {
	return m.form.View()
}
