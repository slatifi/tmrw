package guidelineform

import "github.com/slatifi/tmrw/apps/cli/internal/config"

func DefaultLoadGuidelineFunc(cfg *config.Config) func() ([]Guideline, error) {
	return func() ([]Guideline, error) {
		client, err := cfg.NewCamundaClient()
		if err != nil {
			return nil, err
		}

		guidelines, err := client.GetGuidelines()
		if err != nil {
			return nil, err
		}

		out := make([]Guideline, len(guidelines))
		for i, g := range guidelines {
			out[i] = Guideline{ID: g.Id, Name: g.Name}
		}

		return out, nil
	}
}
