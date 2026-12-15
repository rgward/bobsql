# Present the ZavaHospital demo

Five numbered SQL walkthroughs demonstrate clinical-recommendation building
blocks, the recommendation procedure, procedure calls, doctor-note vector
search, and search calls. Begin with
[01_clinical_recommendation_building_blocks.sql](01_clinical_recommendation_building_blocks.sql)
and follow the numbered sequence.

These scripts assume the database, seeded synthetic data, external models,
embeddings, and indexes from the [build](../build/readme.md) are ready.
Use the [hospital guide](../readme.md) for prerequisites and verification.

The architecture assets support presentation; they do not deploy the system.
Model responses are demo output requiring human review, not clinical advice.
Confirm the lab target and do not send real patient data to model endpoints.

The recommendation procedures keep policy and the response schema in a
constant system message. Patient fields, the clinician question, and retrieved
case text are encoded as JSON data in a separate user message, with explicit
instructions not to follow embedded role/policy overrides. The deployment
procedure in [the build script](../build/11_clinical_recommendation.sql) uses
the same boundary. This reduces ambiguity; JSON encoding and instructions do
not eliminate prompt injection or establish clinical correctness.
Only trusted demo operators should edit records or call these procedures.
Review every generated draft independently; never execute generated treatment
instructions automatically. No model-based adversarial testing is implied.
