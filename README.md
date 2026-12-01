# CO SKILL HUB

CO SKILL HUB is a Salesforce Experience Cloud learning portal built with Lightning Web Components (LWC). Learners can find courses, follow modules, take quizzes, save notes, and review their learning progress.

## Features

- **Learner dashboard:** Browse active courses, filter by category, search course titles and descriptions, and view enrollment and progress summaries.
- **Course enrollment:** Enroll in a course or continue an existing enrollment. The dashboard, My Learning page, and profile collapse duplicate enrollment records into one course card.
- **Course details:** View course information, learning objectives, modules, completion state, and notes for the course.
- **Module learning:** Navigate between modules, read rich-text lessons, watch embedded videos, open reference links, and mark modules complete.
- **Single-submission quizzes:** A learner can submit each quiz once. After submission, the quiz stays locked on later visits and displays the saved attempt instead of offering another submission.
- **Quiz answer review:** Once grading finishes, learners can see their selected answer, the correct answer, correctness, and points earned for each question.
- **Automatic quiz grading:** The active `Grade_LMS_Quiz_Attempt` record-triggered Flow awards 10 points per correct answer and 0 per incorrect answer, updates attempt and response results, records module progress, and recalculates enrollment points and course completion.
- **Learner notes:** Create, edit, and delete notes associated with a learner and module.
- **My Learning:** Filter enrolled courses by all, in-progress, or completed status and open a course.
- **Learner profile:** View contact information, enrollment and completion totals, points, and quiz history with quiz, module, and course names; log out of the Experience Cloud site.
- **Loading and feedback states:** Data-dependent pages show loading indicators; learner actions provide visible success and error messages.
- **Authenticated navigation:** The learner navbar is hidden for guest users.
- **Responsive visual theme:** Roboto typography, electric-blue branding, rounded cards, subtle shadows, and consistent Salesforce utility icons.

The home page currently uses a **static sample leaderboard**. It is not a live ranking of learner records.

## Components

| Component                   | Purpose                                                                        |
| --------------------------- | ------------------------------------------------------------------------------ |
| `coSkillHubNavbar`          | Authenticated learner navigation and logout                                    |
| `coSkillHubFooter`          | Shared portal footer                                                           |
| `coSkillHubHome`            | Course catalog, search, categories, enrollment, and dashboard summaries        |
| `coSkillHubCourseDetail`    | Course information, modules, progress, and course notes                        |
| `coSkillHubModulePlayer`    | Module lesson content, quiz interaction, module completion, and module notes   |
| `coSkillHubPortal`          | Combined course catalog and learning experience with module progress and notes |
| `coSkillHubMyLearning`      | Enrolled-course list and status filters                                        |
| `coSkillHubProfile`         | Learner details, learning totals, and quiz history                             |
| `coSkillHubEnrollmentUtils` | Shared enrollment deduplication helper                                         |

The Experience Cloud site must include the named pages referenced by the components' navigation and expose the relevant LWC bundles to the site.

## Architecture

- **UI:** Salesforce Lightning Web Components.
- **Data access:** Lightning Data Service / `lightning/uiRecordApi` for record creation and updates, and `lightning/graphql` for reading Salesforce UI API data.
- **Automation:** Record-triggered Flow for quiz grading and progress updates.
- **Apex:** No custom Apex classes are used by the learner application.

The application uses these LMS custom objects:

- `LMS_Course__c`
- `LMS_Enrollment__c`
- `LMS_Learner_Profile__c`
- `LMS_Module__c`
- `LMS_Module_Progress__c`
- `LMS_Quiz__c`
- `LMS_Quiz_Question__c`
- `LMS_Quiz_Attempt__c`
- `LMS_Quiz_Response__c`
- `LMS_Learner_Note__c`

### Quiz submission and grading

The module player checks for a previous attempt by the learner and quiz before allowing submission. It creates a quiz attempt with status `Started`, creates response records containing the question and selected answer, then changes the attempt status to `Submitted`. The `Grade_LMS_Quiz_Attempt` Flow runs after the attempt update in **System Context Without Sharing** and writes grading results, the correct-answer key for post-submission review, and related progress. Learner profile permissions keep grading result fields read-only.

The one-attempt lock is enforced in the learner UI; records created directly through Salesforce APIs or administrative tools are not constrained by a database uniqueness rule. The 10-point scoring rule and stored correct-answer keys apply when the Flow grades an attempt; previously evaluated attempts are not automatically rescored or backfilled.

## Enrollment behavior and data cleanup

The learner UI checks the enrollments it has loaded before creating another enrollment and deduplicates displayed course cards. This is a client-side safeguard, **not a database-level uniqueness constraint**; simultaneous requests from separate sessions could still create duplicates. Existing duplicate records are not deleted automatically.

To find duplicate enrollments for Marketing Cloud Next by learner:

```sql
SELECT Learner_Profile__c, Course__c, COUNT(Id) enrollmentCount
FROM LMS_Enrollment__c
WHERE Course__r.Name = 'Marketing Cloud Next'
GROUP BY Learner_Profile__c, Course__c
HAVING COUNT(Id) > 1
```

Review the individual records and decide which to retain before deleting anything:

```sql
SELECT Id, Learner_Profile__c, Course__c, Enrollment_Date__c,
       Enrollment_Status__c, Completion_Percentage__c, CreatedDate
FROM LMS_Enrollment__c
WHERE Course__r.Name = 'Marketing Cloud Next'
ORDER BY Learner_Profile__c, CreatedDate DESC
```

## Development and validation

Install the project's Node.js development dependencies, then run:

```bash
npm run lint
npm test
```

Useful package scripts:

- `npm run lint` — ESLint for Aura and LWC JavaScript.
- `npm test` — LWC Jest unit tests.
- `npm run prettier:verify` — verify formatting across supported project files.

## Salesforce deployment

Deploy the learner components and grading Flow to the target org using Salesforce CLI:

```bash
sf project deploy start \
  --source-dir force-app/main/default/lwc \
  --source-dir force-app/main/default/flows/Grade_LMS_Quiz_Attempt.flow-meta.xml \
  --source-dir force-app/main/default/objects/LMS_Quiz_Response__c/fields/Correct_Answer_Key__c.field-meta.xml \
  --source-dir "force-app/main/default/profiles/CO SKILL HUB Learner.profile-meta.xml" \
  --target-org SFMC_LMS
```

The org must contain the LMS custom objects and fields used by the components, an Experience Cloud site with the required pages, and appropriate learner permissions and sharing settings.
