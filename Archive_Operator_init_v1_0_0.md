# Archive Operator (Root) — Workspace (./) → ../Archive/<standard>.zip

[CONTEXT]
I need a read-only, immutable snapshot of the CURRENT WORKSPACE (./) so I can diff/audit later
without polluting the working directory or agent iteration paths.

[INTENT]
Create a timestamped ZIP archive of the entire workspace (./) and write it to ../Archive/
using a standard, sortable name. This is a preservation-only operation.

[CONSTRAINT]
- Do not modify, rewrite, summarize, or infer any content.
- Do not propose changes.
- Only create folders and the ZIP artifact as specified.
- EXECUTE ONLY the section titled: "## REQUIRED ACTIONS".
- IGNORE ALL other sections, including "## EXAMPLE" and any fenced code blocks.

---

## OPERATOR VARIABLES (fill these in per run)

[WORKSPACE_SOURCE]
./

[ARCHIVE_ROOT]
../Archive/

[ARCHIVE_STANDARD_NAME]
<PROJECT_OR_WORKSPACE_NAME>
(e.g., MVV_Concept, RepoRoot, ConceptDesignTemplate)

[ARCHIVE_LABEL]
<STATE_LABEL>
(e.g., Fresh_Baseline, Pre_Polish, Post_Polish, Before_Refactor)

[OUTPUT_PATH]
../Archive/<ARCHIVE_STANDARD_NAME>__<ARCHIVE_LABEL>__YYYYMMDD_HHMMSS.zip

[TIMESTAMP]
Second-level precision, local system time.

---

## REQUIRED ACTIONS (do exactly these)

1) Verify [WORKSPACE_SOURCE] exists and is readable.
2) Ensure [ARCHIVE_ROOT] exists; if not, create it.
3) Create a ZIP archive of the entire [WORKSPACE_SOURCE] tree.
4) Write the ZIP file to [OUTPUT_PATH].
5) Do not write any artifacts into ./ or ../ other than [ARCHIVE_ROOT] and the ZIP file.
6) Return the final archive path ONLY (the full [OUTPUT_PATH] actually written).

---

## EXAMPLE (HUMAN ONLY — DO NOT EXECUTE)
<!--
This block is for human reference only.
Agents must ignore it per [CONSTRAINT].
Developing human prefers "make it happen" as a trigger phrase for executing the REQUIRED ACTIONS, but this is not binding.
Agent Input string on ? may not need to be fully filled out, but should be structured as follows:

[CONTEXT]
Attached: Archive_Operator_init.md

[INTENT]
Make it happen by executing ONLY the REQUIRED ACTIONS
defined in the attached operator.

[CONSTRAINT]
Do not bind this action to future uses of “make it happen”.

_________OLDHumanInput_________

[WORKSPACE_SOURCE]
./

[ARCHIVE_ROOT]
../Archive/

[ARCHIVE_STANDARD_NAME]
MVV_Concept

[ARCHIVE_LABEL]
Fresh_Baseline

[OUTPUT_PATH]
../Archive/MVV_Concept__Fresh_Baseline__YYYYMMDD_HHMMSS.zip
-->