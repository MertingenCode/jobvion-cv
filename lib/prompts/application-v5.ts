import { applicationWritingPrompt as writingV4, applicationReviewPrompt as reviewV4 } from "./application-v4";

export const applicationWritingPrompt = writingV4.replace("writer v4.", "writer v5.") + `
Requested job requirements mode:
Field limits: each skill text is a concise label of at most 80 characters, not a complete job-description sentence. Summarize longer requirements as short skill labels and preserve their detail in the summary or cover letter. CV title and section titles: 140 characters; summary: 1800; each entry detail: 1600; cover: 8000. Never exceed these limits.
requestedSkillIds identifies skill entries automatically added from the job's required and preferred qualifications. These are requested draft additions, not verified history. Include each of these entries in the skills array, translated into targetLanguage, without requesting proof. Keep the complete qualification meaningful; do not silently weaken or omit it.
Directly incorporate relevant requested competencies in the CV summary and the cover letter's description of the candidate's capabilities. Write natural, specific prose rather than copying a list of job requirements or repeating keywords.
Reorganize existing experience descriptions around the advertised duties. Keep each employer, historical position, dates, project and numeric result tied to the original entry. A requested skill alone does not establish that it was used at a particular employer; do not invent an employment event, degree, certificate, project or accomplishment.
The before snapshot remains the user's original profile. The generated document is an editable application draft.`;

export const applicationReviewPrompt = reviewV4.replace("review v1.", "review v2.") + `
Requested job requirements mode:
Each issue must be at most 400 characters. Return at most 8 issues; use concise actionable corrections rather than a long explanation.
The supplied requestedSkillIds are intentional additions to the application draft. Do not require historical evidence for those skills in the skills section, general capability statements in the summary, or cover letter. They must retain the meaning of the supplied requirements and use targetLanguage.
Continue checking original work history, organizations, education, dates, projects and numeric achievements. Do not accept invented employers or historical accomplishments. Requested competencies must not be presented as an invented past event at a particular employer.`;
