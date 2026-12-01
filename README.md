# CO SKILL HUB

CO SKILL HUB is a Salesforce Experience Cloud learning portal built with Lightning Web Components (LWC). Learners can discover courses, enroll, study module content, take quizzes, save notes, and review their progress.

## What the application does

- **Course catalog and dashboard:** Browse active courses, search titles and descriptions, filter by category, and see course artwork and enrollment actions.
- **Enrollment:** Create an enrollment for a course and learner profile. The UI deduplicates enrollment records before displaying course cards.
- **Course details:** View the course description, learning objectives, module list, estimated time, enrollment status, and course progress. Details, Modules, and My Notes are separate tabs.
- **Module learning:** Read rich-text lesson content, view embedded videos and reference links, navigate between modules, and mark module progress complete.
- **Quizzes:** Submit answers once through the learner UI. On later visits, the learner sees the stored attempt and answer review rather than another submission form.
- **Automatic grading:** A record-triggered Flow awards 10 points for each correct answer and 0 for each incorrect answer. It updates response results, quiz attempt scores, module progress, and course progress.
- **Answer review:** After grading, learners can see their submitted answers, correctness, correct answers, and awarded points.
- **Learner notes:** Create, edit, and delete notes associated with a learner and module. In the Course Details page, the note editor grows as the learner types.
- **My Learning:** Filter enrolled courses by All, In Progress, or Completed and continue to a course.
- **Profile and settings view:** Review read-only account details, learning totals, points, and quiz history.
- **Shared navigation and footer:** Authenticated learners get the pill-style navbar with a profile icon and first name. The navbar is hidden for guest users.
- **Loading and action feedback:** Data-driven pages show loading indicators; actions provide loading, validation, and error feedback.
- **Responsive theme:** Shared blue branding, Roboto typography, course artwork, accessible focus states, and layouts that adapt to smaller screens.

The Home page leaderboard currently uses **static sample data**. It is not a live ranking of learner records.

## Pages and learner journey

| Experience Cloud page                  | Main component           | What learners use it for                                                               |
| -------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------- |
| Home (`Home`)                          | `coSkillHubHome`         | Search and browse the catalog, enroll, continue learning, and see dashboard summaries. |
| Course Details (`Course_Details__c`)   | `coSkillHubCourseDetail` | Review a course, its modules and progress, and course-related notes.                   |
| Module Content (`Module_Content__c`)   | `coSkillHubModulePlayer` | Read a lesson, mark it complete, take its quiz, and manage module notes.               |
| My Learning (`My_Learning__c`)         | `coSkillHubMyLearning`   | Review enrolled courses and filter by completion status.                               |
| Learner Profile (`Learner_Profile__c`) | `coSkillHubProfile`      | Review account details, learning statistics, and quiz attempt history.                 |
| Login, Register, Forgot Password       | Experience Cloud views   | Authenticate, register, or recover access. The navbar is guest-aware.                  |

Typical journey: a learner opens Home, enrolls in a course, chooses a module from Course Details, studies and completes the module, submits its quiz, then returns to Course Details or My Learning to see progress. The Profile page summarizes learning and quiz history.

## LWC components

Each component bundle is in `force-app/main/default/lwc/<componentName>/` and normally contains:

- `<componentName>.html` — component template and markup.
- `<componentName>.js` — state, data access, event handling, and navigation.
- `<componentName>.css` — component-scoped styling.
- `<componentName>.js-meta.xml` — API version and Lightning/Experience Builder exposure.

| Component                   | Responsibility                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------- |
| `coSkillHubNavbar`          | Authenticated navigation, learner first name/profile icon, page selection, and logout.         |
| `coSkillHubFooter`          | Shared portal footer and footer navigation.                                                    |
| `coSkillHubHome`            | Course catalog, search, categories, enrollment, and dashboard summaries.                       |
| `coSkillHubCourseDetail`    | Course information, modules, progress, and course notes.                                       |
| `coSkillHubModulePlayer`    | Lesson content, module progress, quiz submission/review, and module notes.                     |
| `coSkillHubMyLearning`      | Enrolled-course cards and status filters.                                                      |
| `coSkillHubProfile`         | Read-only account details, learning totals, and quiz attempt history.                          |
| `coSkillHubPortal`          | Alternate combined catalog/learning component with course, module-progress, and note features. |
| `coSkillHubEnrollmentUtils` | Shared helper for removing duplicate enrollment cards in learner views.                        |

The Experience Cloud site must place the appropriate components on its named pages and expose the required LWC bundles.

## Repository structure

```text
.
├── config/                         Salesforce project configuration
├── force-app/main/default/
│   ├── digitalExperiences/site/
│   │   └── CO_SKILL_HUB1/          Experience Cloud routes, views, theme, and site settings
│   ├── flows/
│   │   └── Grade_LMS_Quiz_Attempt.flow-meta.xml
│   ├── lwc/                        Learner-facing LWC bundles
│   ├── objects/
│   │   └── LMS_Quiz_Response__c/   Quiz-response field metadata included in this repo
│   ├── profiles/                   Learner profile and field/object permissions
│   └── staticresources/            Brand logo, course artwork, banner artwork, and Roboto font
├── manifest/package.xml            Metadata package manifest
├── scripts/                        Project helper scripts
├── package.json                    Lint, test, and formatting scripts
├── eslint.config.js                ESLint configuration
├── jest.config.js                  Salesforce LWC Jest configuration
├── sfdx-project.json               Salesforce DX project and API version
└── README.md
```

The source tree includes the `LMS_Quiz_Response__c.Correct_Answer_Key__c` field metadata. The other LMS custom objects and fields used by the LWCs are expected to exist in the target Salesforce org; they are not all defined in this repository.

## Salesforce and LWC concepts

### Data access

- **`lightning/graphql`:** Read course, learner profile, enrollment, module, progress, quiz, response, and note data through Salesforce UI API GraphQL wires.
- **Lightning Data Service / `lightning/uiRecordApi`:** Create, update, and delete learner-owned records such as enrollments, module progress, quiz attempts/responses, and notes.
- **Reactive wires:** Components derive their data from the signed-in user and selected course/module. After mutations, the UI updates local state and refreshes/notifies record data where needed.
- **`NavigationMixin`:** Navigate between Experience Cloud named pages and pass course/module IDs in page state.
- **Experience Builder metadata:** The `digitalExperiences/site/CO_SKILL_HUB1/` tree contains site routes, views, theme, branding, and layout metadata.

The learner application uses LWC, UI API/GraphQL, and Flow; it does not use custom Apex classes.

### Data model

The application expects these LMS custom objects:

- `LMS_Learner_Profile__c` — learner profile associated with the Salesforce user.
- `LMS_Course__c` — course catalog information.
- `LMS_Enrollment__c` — learner-to-course enrollment and course-level completion/points.
- `LMS_Module__c` — course module content and ordering.
- `LMS_Module_Progress__c` — learner progress for a module within an enrollment.
- `LMS_Quiz__c` and `LMS_Quiz_Question__c` — quizzes associated with modules and their questions.
- `LMS_Quiz_Attempt__c` — one learner's submission and grading summary.
- `LMS_Quiz_Response__c` — selected answer and grading result for one question in an attempt.
- `LMS_Learner_Note__c` — learner notes associated with a module.

Key relationships: a learner profile has enrollments and notes; an enrollment connects a learner to a course; a course contains modules; module progress connects an enrollment to a module; a module can have a quiz; an attempt connects a quiz and enrollment; responses connect an attempt to quiz questions.

### Quiz submission and grading

1. The module player checks for an existing attempt for the learner and quiz.
2. It creates an attempt, saves the learner's selected answers as response records, and changes the attempt status to `Submitted`.
3. The active `Grade_LMS_Quiz_Attempt` after-save Flow runs when an attempt is updated to `Submitted` and has a quiz.
4. The Flow compares each response with the question's correct answer, awards 10 points for a correct response and 0 for an incorrect response, and writes correctness, points, and the answer key used for review.
5. It updates the attempt result and related module/course progress. The Flow runs in **System Context Without Sharing**.

The one-attempt lock is enforced in the learner UI, not by a database uniqueness constraint. Records created directly through Salesforce APIs or administrative tools are not blocked by that UI check. The Flow's scoring rule applies when an attempt is graded; previously evaluated attempts are not automatically rescored or backfilled.

### Enrollment and data-quality behavior

The learner UI checks the enrollments it has loaded before creating another enrollment, and shared deduplication logic prevents duplicate course cards. This is a client-side safeguard, **not a database-level uniqueness constraint**; simultaneous requests from separate sessions could still create duplicates. Existing duplicate records are not deleted automatically.

To find duplicate enrollments for Marketing Cloud Next by learner:

```sql
SELECT Learner_Profile__c, Course__c, COUNT(Id) enrollmentCount
FROM LMS_Enrollment__c
WHERE Course__r.Name = 'Marketing Cloud Next'
GROUP BY Learner_Profile__c, Course__c
HAVING COUNT(Id) > 1
```

Review individual records and decide which to retain before deleting anything:

```sql
SELECT Id, Learner_Profile__c, Course__c, Enrollment_Date__c,
       Enrollment_Status__c, Completion_Percentage__c, CreatedDate
FROM LMS_Enrollment__c
WHERE Course__r.Name = 'Marketing Cloud Next'
ORDER BY Learner_Profile__c, CreatedDate DESC
```

## Development and validation

Prerequisites: Node.js/npm, Salesforce CLI (`sf`), access to the target Salesforce org, and the LMS schema/Experience Cloud site configured there.

Install dependencies:

```bash
npm install
```

Run project checks:

```bash
npm run lint
npm test
npm run prettier:verify
```

Package scripts:

- `npm run lint` — ESLint for Aura and LWC JavaScript.
- `npm test` — LWC Jest unit tests.
- `npm run test:unit:watch` — run Jest in watch mode.
- `npm run prettier` — format supported project files.
- `npm run prettier:verify` — check formatting without modifying files.

## Salesforce deployment

Authenticate to the org if needed, then deploy the LWC bundles:

```bash
sf org login web --alias SFMC_LMS
sf project deploy start \
  --source-dir force-app/main/default/lwc \
  --target-org SFMC_LMS
```

Deploy the grading Flow and its supporting field/profile metadata when setting up or updating those features:

```bash
sf project deploy start \
  --source-dir force-app/main/default/flows/Grade_LMS_Quiz_Attempt.flow-meta.xml \
  --source-dir force-app/main/default/objects/LMS_Quiz_Response__c/fields/Correct_Answer_Key__c.field-meta.xml \
  --source-dir "force-app/main/default/profiles/CO SKILL HUB Learner.profile-meta.xml" \
  --target-org SFMC_LMS
```

After deploying changes to the site, publish it:

```bash
sf community publish --name "CO SKILL HUB" --target-org SFMC_LMS
```

The target org must contain the LMS custom objects and fields used by the components, the Experience Cloud site and named pages, and appropriate learner permissions and sharing settings.
