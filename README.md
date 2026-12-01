# CO SKILL HUB

CO SKILL HUB is a Salesforce Experience Cloud learning portal built with Lightning Web Components (LWC). Learners can discover courses, enroll, study module content, take quizzes, save notes, and review their progress.

## What the application does

- **Course catalog and dashboard:** Browse active courses, search titles and descriptions, filter by category, and see course artwork and enrollment actions.
- **Enrollment:** Create an enrollment for a course and learner profile. The UI deduplicates enrollment records before displaying course cards.
- **Learner-profile provisioning:** An active User record-triggered Flow asynchronously creates an LMS learner profile for a new User associated with a Contact.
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
│   │   ├── Auto_Create_LMS_Learner_Profile.flow-meta.xml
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
- **Record-triggered Flows:** Declarative automation provisions learner profiles after User creation and grades submitted quizzes without custom Apex.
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

### User registration and learner-profile provisioning

Experience Cloud's built-in registration flow creates the Salesforce User and its Contact. The active `Auto_Create_LMS_Learner_Profile` record-triggered Flow then runs after a User is created when `ContactId` is not blank. Its immediate path ends without changes; the **Async After Commit** scheduled path creates an `LMS_Learner_Profile__c` record in a separate transaction.

The Create Records element maps:

- `LMS_Learner_Profile__c.Contact__c` from `$Record.Contact.Id`
- `LMS_Learner_Profile__c.OwnerId` from `$Record.Id`

The async path separates User setup-object work from custom-object creation, helping avoid mixed-DML conflicts. The retrieved metadata has only the `ContactId Is Null = false` start condition; it does **not** filter by the `CO SKILL HUB Learner` profile or another learner-specific property. Thus, any created User with a Contact can meet the Flow criteria. Verify that scope in Flow Builder before changing or relying on it.

The Flow is stored in [`Auto_Create_LMS_Learner_Profile.flow-meta.xml`](force-app/main/default/flows/Auto_Create_LMS_Learner_Profile.flow-meta.xml). The Flow Builder screenshot labels the org version V4; the retrieved source uses the API name `Auto_Create_LMS_Learner_Profile`.

### Quiz submission and grading

The module player uses Lightning Data Service (`createRecord` and `updateRecord`) to prepare a submission. It creates an `LMS_Quiz_Attempt__c` with `Attempt_Status__c = Started`, creates one `LMS_Quiz_Response__c` per answered question, then updates the attempt to `Submitted`. That final update starts the active after-save Flow. The status lifecycle is `Started` → `Submitted` → `Evaluated`; the Flow, not the LWC, changes the status to `Evaluated`.

The Flow is declarative Salesforce automation, represented in this repository by `force-app/main/default/flows/Grade_LMS_Quiz_Attempt.flow-meta.xml`. The supplied Flow Builder screenshots show the org version labeled **Grade LMS Quiz Attempt - V3**; the metadata/API name is `Grade_LMS_Quiz_Attempt`.

#### Flow Builder execution order

1. **Start:** Runs after an `LMS_Quiz_Attempt__c` update when `Attempt_Status__c` is `Submitted` and `Quiz__c` is populated. It runs in **System Context Without Sharing**.
2. **Initialize Score Values:** Resets the temporary correct/incorrect counters, score totals, and module counters to zero.
3. **Get Quiz, Get Enrollment, Get Responses:** Loads the quiz and enrollment records and all responses related to the triggering attempt.
4. **Loop Responses:** For each response, **Get Question** loads its question, then **Check Response Answer** compares `Selected_Answer__c` with `Correct_Answer__c`.
   - **Correct → Assign Correct Response:** Marks the response correct, awards 10 points, stores `Correct_Answer_Key__c` for review, and increments the correct/score totals.
   - **Incorrect → Assign Incorrect Response:** Marks the response incorrect, awards 0 points, stores the same answer key for review, and increments the incorrect count.
5. **Update Responses → Update Attempt → Update Enrollment Points:** After the loop, saves the graded response collection, writes the attempt totals/result and sets its status to `Evaluated`, then adds the attempt's earned points to `LMS_Enrollment__c.Total_Points__c`.
6. **Get Quiz Module → Check Module Found:** Finds the module linked to the quiz. If there is no module, the module/course progress branch is skipped.
7. **Get Existing Module Progress → Check Existing Module Progress:** If progress exists, **Mark Module Completed** updates it; otherwise, **Create Completed Module Progress** creates it. In either case, this path marks the module Completed at 100%.
8. **Recalculate course progress:** **Get Active Course Modules** and **Loop Active Course Modules** count active modules. **Get Completed Module Progress** and **Loop Completed Module Progress** count completed modules for the enrollment. **Check Course Completion** then updates the enrollment as Completed or In Progress and sets the course completion percentage.

#### Scoring and behavior to know

- The Flow uses a fixed `QuestionPoints` value of **10** per response; it does not use a question's `Points__c` field for this scoring rule. The score percentage is earned points divided by possible points, rounded to a whole percent.
- If the quiz has no passing percentage configured, the Flow uses **70%** as the threshold. For example, two correct answers out of three earn 20 of 30 points (67%), which is below the default threshold.
- Module completion is **not conditional on passing**. Once a submitted attempt is graded and its quiz has a module, the Flow marks that module complete even if `Is_Passed__c` is false.
- The Start criteria check the updated record's current values; they do not explicitly require a status transition. The Flow changes the status to `Evaluated`, so its own update no longer matches the `Submitted` condition. Avoid resetting an evaluated attempt to `Submitted` unless regrading and another points increment are intended.
- The one-attempt lock is enforced in the learner UI, not by a database uniqueness constraint. Direct API or administrative writes can bypass it. Previously evaluated attempts are not automatically rescored when grading rules change.
- Quiz grading and registration provisioning are separate Flows: `Grade_LMS_Quiz_Attempt` grades attempts, while `Auto_Create_LMS_Learner_Profile` provisions learner profiles after User creation.

After the Flow finishes, the module player refreshes its attempt, response, and progress data. Learners can then see their submitted answers, correctness, correct answers, score, and awarded points.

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

To retrieve the registration Flow from the org when needed:

```bash
sf project retrieve start \
  --metadata Flow:Auto_Create_LMS_Learner_Profile \
  --target-org SFMC_LMS
```

Deploy both Flows and the grading Flow's supporting field/profile metadata when updating those features:

```bash
sf project deploy start \
  --source-dir force-app/main/default/flows/Auto_Create_LMS_Learner_Profile.flow-meta.xml \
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
