# CO SKILL HUB — Project Documentation

## 1. Purpose and scope

CO SKILL HUB is a Salesforce Experience Cloud learning portal. Learners browse courses, enroll, study modules, complete quizzes, save notes, and review their learning progress.

This guide documents the repository, the LMS object inventory supplied from Salesforce Object Manager, the Experience Cloud setup, and the development/deployment workflow. It was checked against the repository metadata where available.

> **Source-of-truth note:** The supplied “Pasted text #1” is a generic portal implementation guide. Its sample `Portal_Item__c`, `Item_Detail__c`, `Site_Resource__c`, `Case`, `SiteMemberAccess`, and `siteHomeHero` examples are not part of CO SKILL HUB. This document follows its phase-based organization but uses CO SKILL HUB components, objects, and commands.

> **Object metadata note:** The supplied `ALL_LMS_Objects.md` is an Object Manager snapshot. The ten LMS objects and their fields are listed below. Most of those object definitions are already provisioned in Salesforce and are not represented as full object metadata in this repository. The repository does track `LMS_Quiz_Response__c.Correct_Answer_Key__c`, which is not included in the supplied 12-field response-object snapshot.

## 2. Project at a glance

| Area                               | Project detail                                                 |
| ---------------------------------- | -------------------------------------------------------------- |
| Salesforce site                    | `CO_SKILL_HUB1` / **CO SKILL HUB**                             |
| Site experience                    | Experience Cloud, Build Your Own LWR                           |
| Source API version                 | `68.0`                                                         |
| UI                                 | Lightning Web Components (LWC)                                 |
| Record reads                       | `lightning/graphql`                                            |
| Record writes                      | Lightning Data Service through `lightning/uiRecordApi`         |
| Learner-profile provisioning       | Active record-triggered Flow `Auto_Create_LMS_Learner_Profile` |
| Quiz grading                       | Active record-triggered Flow `Grade_LMS_Quiz_Attempt`          |
| Custom Apex                        | None in this repository                                        |
| Main org alias used by the project | `SFMC_LMS`                                                     |
| LMS custom objects                 | Ten, including learner notes                                   |

### Learner experience

1. A learner signs in through the Experience Cloud Login page.
2. Home displays active courses, course search/category filters, enrollment controls, and learner summaries.
3. The learner opens Course Details to review course information, modules, progress, and course notes.
4. The learner opens a module to study its content and complete its quiz.
5. After quiz submission, the Flow grades the responses and the learner can review the submitted answers and correct answers.
6. My Learning and Learner Profile summarize course status, points, and quiz history.

The Home leaderboard currently displays static sample data; it is not a live ranking of learner records.

## 3. Architecture and Salesforce concepts

```text
Learner browser
    |
    v
Experience Cloud site (CO_SKILL_HUB1 / Build Your Own LWR)
    |
    v
LWC pages and shared theme components
    |                         |
    | GraphQL reads           | UI API record mutations
    v                         v
Salesforce LMS records <------+
    |
    | LMS_Quiz_Attempt__c updated to Submitted
    v
Grade_LMS_Quiz_Attempt Flow
    |
    +--> grades Quiz Responses
    +--> updates Quiz Attempt results
    +--> updates Module Progress and Enrollment progress

Experience Cloud registration
    | creates User + Contact
    v
Auto_Create_LMS_Learner_Profile Flow (Async After Commit)
    |
    +--> creates LMS_Learner_Profile__c owned by the new User
```

- **Lightning Web Components:** The learner UI is implemented in reusable component bundles containing JavaScript, HTML, CSS, and `.js-meta.xml` exposure metadata.
- **Lightning GraphQL (`lightning/graphql`):** Components wire reactive reads for courses, enrollments, modules, progress, quizzes, questions, attempts, responses, and notes.
- **Lightning Data Service (`lightning/uiRecordApi`):** Components create, update, and delete records while using Salesforce UI API permissions and record handling.
- **`NavigationMixin`:** Components navigate between Experience Cloud named pages and pass course/module IDs in page state.
- **Record-triggered Flows:** Declarative automation provisions learner profiles after User creation and grades submitted quizzes without custom Apex.
- **Experience Builder metadata:** The site’s routes, views, theme, branding, and layout files live under `force-app\main\default\digitalExperiences\site\CO_SKILL_HUB1`.

The site metadata explicitly places `coSkillHubNavbar` and `coSkillHubFooter` in the shared theme, and includes component placement entries for Home and Course Details. Route/view metadata also exists for Module Content, My Learning, Learner Profile, and authentication pages. Some of those view JSON files contain empty page regions in the local export, so confirm component placement for those pages in Experience Builder in the target org before relying on a site-metadata deployment.

## 4. Experience Cloud pages and LWC components

| Experience Cloud page / route          | Component or view        | Learner purpose                                                                                     |
| -------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------- |
| Home (`Home`)                          | `coSkillHubHome`         | Catalog, search, categories, enrollment, dashboard summaries, and sample leaderboard.               |
| Course Details (`Course_Details__c`)   | `coSkillHubCourseDetail` | Course overview/objectives, module list, estimated time, progress, and course notes.                |
| Module Content (`Module_Content__c`)   | `coSkillHubModulePlayer` | Lesson content, video/reference links, module completion, quiz submission/review, and module notes. |
| My Learning (`My_Learning__c`)         | `coSkillHubMyLearning`   | Enrolled courses filtered by All, In Progress, and Completed.                                       |
| Learner Profile (`Learner_Profile__c`) | `coSkillHubProfile`      | Read-only account details, learning totals, points, and quiz attempt history.                       |
| Login (`Login`)                        | Experience Cloud view    | Learner sign-in.                                                                                    |
| Register (`Register`)                  | Experience Cloud view    | Learner self-registration, as configured in the org.                                                |
| Forgot Password (`Forgot_Password`)    | Experience Cloud view    | Password recovery.                                                                                  |
| Check Password (`Check_Password`)      | Experience Cloud view    | Password-reset confirmation flow.                                                                   |
| Error/system routes                    | Experience Cloud views   | Error, service-unavailable, and too-many-requests pages.                                            |

### LWC bundle responsibilities

| Bundle                      | Responsibility                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `coSkillHubNavbar`          | Guest-aware shared navigation; authenticated learners see a profile icon and first name.                        |
| `coSkillHubFooter`          | Shared site footer.                                                                                             |
| `coSkillHubHome`            | Course catalog, search/filter, enrollment, dashboard summaries, and leaderboard display.                        |
| `coSkillHubCourseDetail`    | Course details, modules, progress, and course-level notes. The notes editor grows as content is typed.          |
| `coSkillHubModulePlayer`    | Lesson content, module progress, quiz submission/review, and module notes.                                      |
| `coSkillHubMyLearning`      | Enrolled-course list and status filters.                                                                        |
| `coSkillHubProfile`         | Read-only learner profile, learning metrics, points, and quiz history.                                          |
| `coSkillHubPortal`          | Alternate combined catalog/learning experience component; not a substitute for the named page components above. |
| `coSkillHubEnrollmentUtils` | Shared enrollment deduplication helper used by learner views.                                                   |

Normal LWC bundle files:

- `<bundle>.html` — component template.
- `<bundle>.js` — state, data access, event handling, and navigation.
- `<bundle>.css` — component-scoped styling.
- `<bundle>.js-meta.xml` — API version and Lightning/Experience Builder targets.

## 5. LMS data model

The data model below is based on the supplied Object Manager snapshot and the repository’s tracked response field.

### Relationships

- `LMS_Learner_Profile__c.Contact__c` links a learner profile to a standard Salesforce Contact. The learner UI locates the profile associated with the signed-in Salesforce user using the profile owner.
- `LMS_Enrollment__c` links a learner profile to a course.
- `LMS_Module__c.Course__c` is a master-detail relationship to `LMS_Course__c`.
- `LMS_Module_Progress__c` links an enrollment to a module.
- `LMS_Quiz__c.Module__c` is a master-detail relationship to `LMS_Module__c`.
- `LMS_Quiz_Question__c.Quiz__c` is a master-detail relationship to `LMS_Quiz__c`.
- `LMS_Quiz_Attempt__c` links an enrollment to a quiz.
- `LMS_Quiz_Response__c` links an attempt to a quiz question.
- `LMS_Learner_Note__c` links a learner profile to a module.

### Object inventory

The field types below are those shown in the supplied Object Manager export. Salesforce standard audit/ownership fields are included so the tables reflect the full exported inventory.

#### 5.1 `LMS_Course__c` — LMS Course

Stores shared course information for the portal.

| Field label         | API name                 | Type                    |
| ------------------- | ------------------------ | ----------------------- |
| Course Category     | `Course_Category__c`     | Picklist                |
| Course Description  | `Course_Description__c`  | Long Text Area (32,768) |
| Course Image URL    | `Course_Image_URL__c`    | URL (255)               |
| Course Name         | `Name`                   | Text (80)               |
| Created By          | `CreatedById`            | Lookup(User)            |
| Currency            | `CurrencyIsoCode`        | Picklist                |
| Display Order       | `Display_Order__c`       | Number (3, 0)           |
| Is Active           | `Is_Active__c`           | Checkbox                |
| Last Modified By    | `LastModifiedById`       | Lookup(User)            |
| Learning Objectives | `Learning_Objectives__c` | Long Text Area (32,768) |
| Owner               | `OwnerId`                | Lookup(User, Group)     |
| Total Modules       | `Total_Modules__c`       | Number (3, 0)           |

#### 5.2 `LMS_Enrollment__c` — LMS Enrollment

Represents a learner’s enrollment in a course and stores course-level progress and points.

| Field label           | API name                   | Type                        |
| --------------------- | -------------------------- | --------------------------- |
| Completion Percentage | `Completion_Percentage__c` | Percent (3, 0)              |
| Course                | `Course__c`                | Lookup(LMS Course)          |
| Created By            | `CreatedById`              | Lookup(User)                |
| Currency              | `CurrencyIsoCode`          | Picklist                    |
| Enrollment Date       | `Enrollment_Date__c`       | Date                        |
| Enrollment Number     | `Name`                     | Auto Number                 |
| Enrollment Status     | `Enrollment_Status__c`     | Picklist                    |
| Last Modified By      | `LastModifiedById`         | Lookup(User)                |
| Learner Profile       | `Learner_Profile__c`       | Lookup(LMS Learner Profile) |
| Owner                 | `OwnerId`                  | Lookup(User, Group)         |
| Total Points          | `Total_Points__c`          | Number (6, 0)               |

#### 5.3 `LMS_Learner_Profile__c` — LMS Learner Profile

Stores the portal’s learner profile identity and its Contact relationship.

| Field label            | API name           | Type                |
| ---------------------- | ------------------ | ------------------- |
| Contact                | `Contact__c`       | Lookup(Contact)     |
| Created By             | `CreatedById`      | Lookup(User)        |
| Currency               | `CurrencyIsoCode`  | Picklist            |
| Last Modified By       | `LastModifiedById` | Lookup(User)        |
| Learner Profile Number | `Name`             | Auto Number         |
| Owner                  | `OwnerId`          | Lookup(User, Group) |

#### 5.4 `LMS_Module__c` — LMS Module

Stores course module content, ordering, duration, and optional media/reference URLs.

| Field label        | API name                | Type                      |
| ------------------ | ----------------------- | ------------------------- |
| Course             | `Course__c`             | Master-Detail(LMS Course) |
| Created By         | `CreatedById`           | Lookup(User)              |
| Currency           | `CurrencyIsoCode`       | Picklist                  |
| Estimated Duration | `Estimated_Duration__c` | Number (3, 0)             |
| Is Active          | `Is_Active__c`          | Checkbox                  |
| Last Modified By   | `LastModifiedById`      | Lookup(User)              |
| Learning Content   | `Learning_Content__c`   | Long Text Area (32,768)   |
| Module Description | `Module_Description__c` | Long Text Area (32,768)   |
| Module Name        | `Name`                  | Text (80)                 |
| Module Order       | `Module_Order__c`       | Number (3, 0)             |
| Reference URL      | `Reference_URL__c`      | URL (255)                 |
| Video URL          | `Video_URL__c`          | URL (255)                 |

#### 5.5 `LMS_Module_Progress__c` — LMS Module Progress

Tracks the status, completion, timing, and enrollment/module pairing for a learner’s module.

| Field label           | API name                   | Type                   |
| --------------------- | -------------------------- | ---------------------- |
| Completed Date        | `Completed_Date__c`        | Date                   |
| Completion Percentage | `Completion_Percentage__c` | Percent (3, 0)         |
| Created By            | `CreatedById`              | Lookup(User)           |
| Currency              | `CurrencyIsoCode`          | Picklist               |
| Enrollment            | `Enrollment__c`            | Lookup(LMS Enrollment) |
| Last Modified By      | `LastModifiedById`         | Lookup(User)           |
| Module                | `Module__c`                | Lookup(LMS Module)     |
| Owner                 | `OwnerId`                  | Lookup(User, Group)    |
| Progress Number       | `Name`                     | Auto Number            |
| Progress Status       | `Progress_Status__c`       | Picklist               |
| Started Date          | `Started_Date__c`          | Date                   |
| Time Spent            | `Time_Spent__c`            | Number (6, 0)          |

#### 5.6 `LMS_Quiz__c` — LMS Quiz

Defines a quiz attached to a module, including pass threshold and total-question/point metadata.

| Field label        | API name                | Type                      |
| ------------------ | ----------------------- | ------------------------- |
| Created By         | `CreatedById`           | Lookup(User)              |
| Currency           | `CurrencyIsoCode`       | Picklist                  |
| Display Order      | `Display_Order__c`      | Number (3, 0)             |
| Is Active          | `Is_Active__c`          | Checkbox                  |
| Last Modified By   | `LastModifiedById`      | Lookup(User)              |
| Module             | `Module__c`             | Master-Detail(LMS Module) |
| Passing Percentage | `Passing_Percentage__c` | Percent (3, 0)            |
| Quiz Description   | `Quiz_Description__c`   | Long Text Area (32,768)   |
| Quiz Name          | `Name`                  | Text (80)                 |
| Total Points       | `Total_Points__c`       | Number (6, 0)             |
| Total Questions    | `Total_Questions__c`    | Number (3, 0)             |

#### 5.7 `LMS_Quiz_Question__c` — LMS Quiz Question

Stores the question prompt, answer options, correct-answer key, explanation, and ordering.

| Field label      | API name            | Type                    |
| ---------------- | ------------------- | ----------------------- |
| Correct Answer   | `Correct_Answer__c` | Picklist                |
| Created By       | `CreatedById`       | Lookup(User)            |
| Currency         | `CurrencyIsoCode`   | Picklist                |
| Explanation      | `Explanation__c`    | Long Text Area (32,768) |
| Is Active        | `Is_Active__c`      | Checkbox                |
| Last Modified By | `LastModifiedById`  | Lookup(User)            |
| Option A         | `Option_A__c`       | Text (255)              |
| Option B         | `Option_B__c`       | Text (255)              |
| Option C         | `Option_C__c`       | Text (255)              |
| Option D         | `Option_D__c`       | Text (255)              |
| Points           | `Points__c`         | Number (6, 0)           |
| Question Number  | `Name`              | Auto Number             |
| Question Order   | `Question_Order__c` | Number (3, 0)           |
| Question Text    | `Question_Text__c`  | Long Text Area (32,768) |
| Question Type    | `Question_Type__c`  | Picklist                |
| Quiz             | `Quiz__c`           | Master-Detail(LMS Quiz) |

#### 5.8 `LMS_Quiz_Attempt__c` — LMS Quiz Attempt

Stores a learner’s submitted quiz attempt and grading summary.

| Field label           | API name                   | Type                   |
| --------------------- | -------------------------- | ---------------------- |
| Attempt Date          | `Attempt_Date__c`          | Date/Time              |
| Attempt Number        | `Name`                     | Auto Number            |
| Attempt Sequence      | `Attempt_Sequence__c`      | Number (3, 0)          |
| Attempt Status        | `Attempt_Status__c`        | Picklist               |
| Correct Answers       | `Correct_Answers__c`       | Number (3, 0)          |
| Created By            | `CreatedById`              | Lookup(User)           |
| Currency              | `CurrencyIsoCode`          | Picklist               |
| Enrollment            | `Enrollment__c`            | Lookup(LMS Enrollment) |
| Incorrect Answers     | `Incorrect_Answers__c`     | Number (3, 0)          |
| Is Passed             | `Is_Passed__c`             | Checkbox               |
| Last Modified By      | `LastModifiedById`         | Lookup(User)           |
| Owner                 | `OwnerId`                  | Lookup(User, Group)    |
| Quiz                  | `Quiz__c`                  | Lookup(LMS Quiz)       |
| Score                 | `Score__c`                 | Number (6, 0)          |
| Score Percentage      | `Score_Percentage__c`      | Percent (3, 0)         |
| Total Possible Points | `Total_Possible_Points__c` | Number (6, 0)          |

#### 5.9 `LMS_Quiz_Response__c` — LMS Quiz Response

Stores one learner’s answer and grading result for one question in an attempt.

| Field label          | API name                  | Type                                 |
| -------------------- | ------------------------- | ------------------------------------ |
| Answered Date        | `Answered_Date__c`        | Date/Time                            |
| Created By           | `CreatedById`             | Lookup(User)                         |
| Currency             | `CurrencyIsoCode`         | Picklist                             |
| Is Correct           | `Is_Correct__c`           | Checkbox                             |
| Last Modified By     | `LastModifiedById`        | Lookup(User)                         |
| Owner                | `OwnerId`                 | Lookup(User, Group)                  |
| Points Awarded       | `Points_Awarded__c`       | Number (6, 0)                        |
| Quiz Attempt         | `Quiz_Attempt__c`         | Lookup(LMS Quiz Attempt)             |
| Quiz Question        | `Quiz_Question__c`        | Lookup(LMS Quiz Question)            |
| Response Number      | `Name`                    | Auto Number                          |
| Selected Answer      | `Selected_Answer__c`      | Picklist                             |
| Selected Answer Text | `Selected_Answer_Text__c` | Text (255)                           |
| Correct Answer Key   | `Correct_Answer_Key__c`   | Text (1), tracked in this repository |

`Correct_Answer_Key__c` is stored in `force-app\main\default\objects\LMS_Quiz_Response__c\fields\Correct_Answer_Key__c.field-meta.xml`. The supplied Object Manager snapshot lists 12 response fields; the tracked field adds one more to the schema when deployed.

#### 5.10 `LMS_Learner_Note__c` — LMS Learner Note

Stores learner-created notes associated with a learner profile and module.

| Field label      | API name             | Type                        |
| ---------------- | -------------------- | --------------------------- |
| Created By       | `CreatedById`        | Lookup(User)                |
| Currency         | `CurrencyIsoCode`    | Picklist                    |
| Is Pinned        | `Is_Pinned__c`       | Checkbox                    |
| Last Modified By | `LastModifiedById`   | Lookup(User)                |
| Learner Profile  | `Learner_Profile__c` | Lookup(LMS Learner Profile) |
| Module           | `Module__c`          | Lookup(LMS Module)          |
| Note Content     | `Note_Content__c`    | Long Text Area (32,768)     |
| Note Title       | `Name`               | Text (80)                   |
| Owner            | `OwnerId`            | Lookup(User, Group)         |

## 6. Salesforce automation flows

### User registration and learner-profile provisioning

`Auto_Create_LMS_Learner_Profile` is an active record-triggered Flow on the standard `User` object. The supplied Flow Builder screenshot labels the org version **Auto_Create_LMS_Learner_Profile - V4**; the retrieved source uses the API name `Auto_Create_LMS_Learner_Profile`.

- **Trigger:** After-save, when a User record is created
- **Start condition:** `ContactId` is not blank
- **Immediate path:** Ends without performing record changes
- **Scheduled path:** **Async After Commit**, which runs the profile creation in a separate transaction after the User transaction commits
- **Create Records:** Creates `LMS_Learner_Profile__c`
- **Field mappings:** `Contact__c = $Record.Contact.Id`; `OwnerId = $Record.Id`
- **Source file:** `force-app\main\default\flows\Auto_Create_LMS_Learner_Profile.flow-meta.xml`

The asynchronous path separates User setup-object work from custom-object DML, helping avoid mixed-DML conflicts. The retrieved Flow has only the `ContactId` condition; it does **not** check the User profile or another learner-specific property. Therefore, any newly created User with a Contact can meet this Flow's criteria. Verify the desired scope in Flow Builder before changing or relying on it.

Experience Cloud's built-in registration creates the User and Contact; this Flow provisions the associated LMS learner-profile record. The Flow does not implement the registration form itself.

### Quiz grading and progress automation

`Grade_LMS_Quiz_Attempt` is an active auto-launched record-triggered Flow. The supplied Flow Builder screenshots show the org version labeled **Grade LMS Quiz Attempt - V3**; the checked-in metadata/API name is `Grade_LMS_Quiz_Attempt`.

- **Object:** `LMS_Quiz_Attempt__c`
- **Trigger:** After-save update
- **Start conditions:** `Attempt_Status__c` equals `Submitted` and `Quiz__c` is not blank
- **Run mode:** System Context Without Sharing
- **Source file:** `force-app\main\default\flows\Grade_LMS_Quiz_Attempt.flow-meta.xml`

#### Runtime sequence: learner click to Flow

The module player handles the learner-facing submission with Lightning Data Service:

1. It checks that an attempt does not already exist and that the quiz has been answered.
2. It calls `createRecord` to create an `LMS_Quiz_Attempt__c` with `Attempt_Status__c = Started`.
3. It calls `createRecord` for each `LMS_Quiz_Response__c`, saving the selected answer and related question.
4. After the response records are created, it calls `updateRecord` to set the attempt's `Attempt_Status__c` to `Submitted`.
5. That update matches the Flow's start criteria. Salesforce runs the after-save Flow as part of the server-side save transaction; the LWC does not calculate the correct answers.

The status lifecycle is **Started → Submitted → Evaluated**. The first two values are written by the LWC; the Flow changes the attempt to `Evaluated` after grading.

#### Flow Builder sequence

The Flow Builder graph shown in the supplied screenshots follows this sequence:

1. **Start → Initialize Score Values:** The Start element runs after an attempt update when `Attempt_Status__c = Submitted` and `Quiz__c` is populated. The Assignment initializes temporary correct/incorrect counters, score totals, and course-module counters to zero.
2. **Get Quiz → Get Enrollment → Get Responses:** The Flow retrieves the quiz and enrollment associated with the triggering attempt, then gets its `LMS_Quiz_Response__c` records.
3. **Loop Responses → Get Question → Check Response Answer:** For each response, the Flow gets the related `LMS_Quiz_Question__c` and compares its `Correct_Answer__c` with the learner's `Selected_Answer__c`.
4. **Correct / Incorrect assignments:** The Correct branch marks the response correct, awards 10 points, stores the answer key for review, and increments the correct and score totals. The Incorrect branch marks it incorrect, awards 0 points, stores the answer key for review, and increments the incorrect count.
5. **Update Responses → Update Attempt → Update Enrollment Points:** After the loop, the Flow saves the collected graded responses, updates the attempt's counts, points, percentage, pass result, and status (`Evaluated`), then adds the attempt's points to `LMS_Enrollment__c.Total_Points__c`.
6. **Get Quiz Module → Check Module Found:** The Flow finds the quiz's parent module. If no module is found, the module and course progress branch is skipped.
7. **Get Existing Module Progress → Check Existing Module Progress:** If a progress record exists, **Mark Module Completed** updates it; otherwise, **Create Completed Module Progress** creates one. Both paths mark the module Completed at 100%.
8. **Get Active Course Modules → Loop Active Course Modules → Count Active Module:** Counts the active modules in the course.
9. **Get Completed Module Progress → Loop Completed Module Progress → Count Completed Module:** Counts completed module progress records for this enrollment.
10. **Check Course Completion:** Compares those counts and updates the enrollment through either **Update Completed Course Progress** or **Update In-Progress Course Progress**, including the course completion percentage and enrollment status.

#### Scoring rules and important behavior

- The Flow's `QuestionPoints` formula is fixed at **10**. It does not use the quiz question's `Points__c` field for this scoring rule. Possible points are accumulated per response; score percentage is earned points divided by possible points, rounded to a whole percent.
- If `Passing_Percentage__c` is blank, the Flow uses **70%**. For example, two correct answers out of three produce 20/30 points, or 67% after rounding, which does not meet the default threshold.
- Passing and module completion are separate outcomes: this Flow marks the quiz's module complete at 100% after grading **regardless of** `Is_Passed__c`.
- The start conditions check the record's current values on update; they do not explicitly require a transition from another status. The Flow changes the status to `Evaluated`, which prevents its own update from matching the `Submitted` start condition. Resetting an evaluated attempt to `Submitted` can cause it to be graded again and add points again.
- The LWC refreshes the attempt, response, and progress data after submission. Once it reads the `Evaluated` attempt, it displays the score and response review, including the stored `Correct_Answer_Key__c`.

The Flow runs in **System Context Without Sharing**—elevated Flow execution that bypasses record sharing, not a literal login as a Salesforce administrator. Restrict its inputs and configure learner object and field permissions carefully; the learner profile metadata includes read-only access for graded result fields such as attempt scores and response review fields.

#### Quiz and enrollment safeguards

- The one-attempt rule is enforced by the learner UI. It is not a database uniqueness constraint, so direct API/admin record creation can bypass it.
- Enrollment de-duplication is also client-side. It prevents duplicate course cards and checks loaded enrollments before creating another record, but it does not prevent concurrent duplicate writes from separate sessions.
- Previously evaluated attempts are not automatically rescored or backfilled if grading rules change. Resetting an attempt to `Submitted` can trigger the Flow again, so do not use that as a casual retry mechanism.

## 7. Repository layout

```text
.
├── .vscode/                         Workspace/editor settings
├── config/                          Salesforce project configuration
├── force-app/main/default/
│   ├── applications/                Salesforce application metadata
│   ├── aura/                        Aura bundle metadata, if present
│   ├── contentassets/               Salesforce content assets
│   ├── digitalExperiences/site/
│   │   └── CO_SKILL_HUB1/           Site routes, views, theme, layout, and branding
│   ├── flows/
│   │   ├── Auto_Create_LMS_Learner_Profile.flow-meta.xml
│   │   └── Grade_LMS_Quiz_Attempt.flow-meta.xml
│   ├── flexipages/                  Lightning page metadata
│   ├── layouts/                     Salesforce page layouts
│   ├── lwc/                         CO SKILL HUB LWC bundles
│   ├── objects/
│   │   └── LMS_Quiz_Response__c/fields/
│   │       └── Correct_Answer_Key__c.field-meta.xml
│   ├── profiles/
│   │   └── CO SKILL HUB Learner.profile-meta.xml
│   ├── staticresources/             Brand logo, course/banner art, Roboto font
│   └── tabs/                        Custom tab metadata
├── manifest/package.xml             Salesforce retrieve manifest
├── scripts/                         Project helper scripts
├── package.json                     Lint, test, and formatting scripts
├── eslint.config.js                 ESLint configuration
├── jest.config.js                   LWC Jest configuration
├── sfdx-project.json                Project name and source API version
├── README.md                        Concise repository entry point
└── PROJECT_DOCUMENTATION.md         This full project guide
```

The repository does not include full object definitions for all ten LMS custom objects. The target Salesforce org must have the remaining objects and fields provisioned. The supplied Object Manager export is useful for documentation, but it is not a deployable metadata source.

## 8. Development setup

### Prerequisites

- Salesforce org with Digital Experiences/Experience Cloud enabled.
- Salesforce CLI (`sf`) installed.
- Node.js and npm for LWC tooling and Jest.
- Visual Studio Code with Salesforce extensions, if using the editor workflow.
- Target org access and the LMS schema, Experience Cloud site, and learner permissions configured.

### Connect to the org

Run from the repository root in PowerShell:

```powershell
sf --version
sf org login web --alias SFMC_LMS --set-default
sf org display --target-org SFMC_LMS
```

Install the JavaScript tooling:

```powershell
npm install
```

### Validate local changes

```powershell
npm run lint
npm test
npm run prettier:verify
```

Available package scripts:

| Command                   | Purpose                                          |
| ------------------------- | ------------------------------------------------ |
| `npm run lint`            | ESLint for Aura and LWC JavaScript.              |
| `npm test`                | Run the LWC Jest unit-test suite.                |
| `npm run test:unit:watch` | Run Jest in watch mode.                          |
| `npm run prettier`        | Format supported source and documentation files. |
| `npm run prettier:verify` | Check formatting without changing files.         |

## 9. Experience Cloud and access configuration

The phase structure below adapts the supplied setup guide to this project. Execute configuration in the target org and verify it against the deployed metadata; org-specific domain names, user licenses, and permission assignments are not stored as reusable local source here.

1. **Enable Digital Experiences** in Salesforce Setup and configure the org’s Experience Cloud domain.
2. **Create or verify the site** using the Build Your Own LWR template. The local site metadata is under `digitalExperiences\site\CO_SKILL_HUB1`.
3. **Configure Experience Workspaces:** activate the site, review Login & Registration settings, add the intended learner profile as a member, and publish after Builder changes.
4. **Configure Experience Builder pages and theme:** review the route/view metadata, place the page LWC components, check desktop/mobile layouts, and confirm the shared navbar/footer layout.
5. **Configure permissions and sharing:** provide only the object/field/record access needed by learners. The repo includes the `CO SKILL HUB Learner` profile metadata with read-only quiz result fields. Confirm object permissions, field-level security, sharing, and guest access in the target org.
6. **Keep guest access limited:** Login, Register, and Forgot Password are Experience Cloud views; the shared navbar hides for unauthenticated guest users.
7. **Review Flow security and scope:** quiz grading runs in System Context Without Sharing. The registration Flow runs its learner-profile creation after commit and currently filters only on `User.ContactId` being populated, so confirm whether that scope is appropriate for the org.

The generic pasted guide’s permission set name `SiteMemberAccess`, sample `Portal_Item__c` sharing set, and Case access are not CO SKILL HUB configuration. Do not deploy or copy those generic examples into this application.

## 10. Salesforce CLI deployment and publishing

Authenticate once if the org alias is not already configured:

```powershell
sf org login web --alias SFMC_LMS --set-default
```

Retrieve the User-registration Flow from the org when needed:

```powershell
sf project retrieve start --metadata Flow:Auto_Create_LMS_Learner_Profile --target-org SFMC_LMS
```

Deploy the LWC bundles:

```powershell
sf project deploy start --source-dir "force-app\main\default\lwc" --target-org SFMC_LMS
```

Deploy both Flows, the answer-key field, and learner profile metadata when those features or permissions change:

```powershell
sf project deploy start `
  --source-dir "force-app\main\default\flows\Auto_Create_LMS_Learner_Profile.flow-meta.xml" `
  --source-dir "force-app\main\default\flows\Grade_LMS_Quiz_Attempt.flow-meta.xml" `
  --source-dir "force-app\main\default\objects\LMS_Quiz_Response__c\fields\Correct_Answer_Key__c.field-meta.xml" `
  --source-dir "force-app\main\default\profiles\CO SKILL HUB Learner.profile-meta.xml" `
  --target-org SFMC_LMS
```

Deploy site metadata when routes, views, theme, or layout metadata changes:

```powershell
sf project deploy start --source-dir "force-app\main\default\digitalExperiences\site\CO_SKILL_HUB1" --target-org SFMC_LMS
```

Publish the Experience Cloud site after deployment:

```powershell
sf community publish --name "CO SKILL HUB" --target-org SFMC_LMS
```

The current `manifest\package.xml` retrieves wildcard Apex class/component/page/test/trigger, Aura bundle, Lightning component bundle, and Static Resource types. It does **not** list the Flows, profile, object field, or Experience Cloud site metadata above; retrieve those separately or update the manifest when needed.

## 11. Operational notes and known limitations

- **Course enrollment duplicates:** UI-side checks and `coSkillHubEnrollmentUtils` deduplicate the learner display. They are not a database constraint.
- **Quiz repeat submissions:** The UI locks an already-submitted quiz and displays review data. Administrative/API writes can bypass the UI-only lock.
- **Leaderboard:** The current Home leaderboard uses static sample data.
- **Existing quiz attempts:** Changing the Flow does not automatically re-grade old attempts.
- **LMS object setup:** Most LMS object and field definitions are target-org prerequisites rather than locally deployable object metadata.
- **Page placement:** Confirm Experience Builder component placement for all routes; the source export has empty regions on some views.
- **Experience Cloud publishing:** Deploying source metadata alone does not publish Builder changes to the live site; publish the site after deployment.

## 12. Supplied reference material

- `ALL_LMS_Objects.md` — Salesforce Object Manager snapshot used for the ten-object field inventory in this guide.
- `Pasted text #1.txt` — phase-based Salesforce Experience Cloud setup guide used as an organizational reference. Its generic sample application objects and LWC names were excluded because they do not belong to CO SKILL HUB.
