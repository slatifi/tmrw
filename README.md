<p align="center">
    <img src="design/logo.png" alt="Logo" width="400"/> 
    <div align="center">
        <a href="https://opensource.org/license/gpl-3-0"><img src="https://img.shields.io/badge/License-GPL_v3-blue.svg?color=3F51B5&style=for-the-badge&label=License&logoColor=000000&labelColor=ececec" alt="License: GPL-3.0"></a>
        &nbsp;
        <a href="https://github.com/slatifi/tmrw/releases"><img src="https://img.shields.io/github/package-json/v/slatifi/tmrw?style=for-the-badge&logoColor=000000&labelColor=ececec&color=4b0" alt="Current release version"></a>
    </div>
</p>

<h4 align="center">An interaction management platform for workflow-aware computer-interpretable guidelines</h4>

<br/>
<br/>

<p align="center">
    <img src="design/interactions.png" alt="Interactions" width="600"/>
    <p align="center">
        <i>Example of detected interactions between recommendations from different guidelines</i>
    </p>
</p>

## Table of Contents

- [Background](#background)
- [Features](#features)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License](#license)


## Background

This repository contains the source code for **TMR-W** (**T**ransition-based **M**edical **R**ecommendations with **W**orkflows), an open-source platform for detecting interactions when several clinical guidelines are applied to a single patient.

TMR-W extends the TMR model of [Zamborlini et al.](https://doi.org/10.1016/j.artmed.2017.03.012) with BPMN-inspired workflow semantics. Guidelines are modelled as directed acyclic graphs of decision points, clinician choices, recommendations and pause points. Interactions are only reported between recommendations that could apply to the same patient.

## Features

At the moment, the application provides the following features pertaining to guideline management:

- **Knowledge acquisition**: The platform allows users to input and manage clinical guidelines in a structured format, while providing a user-friendly interface for data entry. This can be done via the _guideline builder_ tool.
- **Visual workflow builder**: The platform provides a _'drag-and-drop'_ interface for creating and visualising clinical workflows, with real-time validation of the workflow structure.
- **BPMN transpiler**: The platform can export the workflows into the BPMN 2.0 format, which can be run on the Camunda engine. This allows for the execution of the workflows in a real-world clinical setting.
- **Sharing and collaboration**: Users can share guidelines with other healthcare professionals, facilitating collaboration and knowledge exchange. The _guideline viewer_ allows users to view guidelines that are not owned by them.
- **Interaction detection**: The platform automatically detects potential conflicts between guidelines based on their contributions, clinical workflows and the SNOMED CT terminology.
- **Execution client**: a CLI for deploying bundles to Camunda and running guidelines for a patient.

Additionally, documentation is provided for the API endpoints, which can be accessed at `/docs/` once the application is running. 

## Deployment

The application can be deployed using Docker. Ensure you have Docker and Docker Compose installed on your machine. Additionally, there are **two prerequisites** that need to be fulfilled before deploying the application:

1. **SNOMED server**: The application requires a SNOMED server to function correctly. You can either use a self-hosted server, like [Snowstorm](https://github.com/IHTSDO/snowstorm), or a public SNOMED server, such as the one provided by [NHS Digital](https://termbrowser.nhs.uk/).
If you choose to use a self-hosted server, ensure it is running and accessible before proceeding with the deployment.
2. **Resend API key**: The application uses the [Resend](https://resend.com/) service to send emails. You need to sign up for an account on Resend and obtain an API key. 

Once you have fulfilled the prerequisites, follow these steps to deploy the application:

1. Copy the following files to your local machine:
   - `docker-compose.yml`
   - `.env.sample`
2. Rename the `.env.sample` file to `.env`.
3. Open the `.env` file and configure the environment variables as needed. You DON'T need to change the compose file. 
4. Run the following command to start the application and it should be accessible at `http://localhost`:

```bash
docker compose up -d
```

> [!TIP]
> For interaction detection, the platform allows the use of a _transitive closure database_ of the SNOMED CT terminology, greatly improving the performance of the interaction detection algorithm.
> The `scripts/transitiveclosure/main.go` script can be used to generate the transitive closure database and can be enabled in the deployment in the `.env` file.


## Contributing

Contributions are welcome! Please fork the repository and create a pull request with your changes. For major changes, please open an issue first to discuss what you would like to change.

## License

This project is licensed under the GPL-3.0 License - see the [LICENSE](LICENSE) file for details.

