# **CO SKILL HUB**

**CO SKILL HUB**

Salesforce-Powered Learning Management Portal

New Project

We'll use **CO SKILL HUB** as the project name for the new site, LWCs, and portal branding.

## **Current project status**

### Completed

- Created the Salesforce DX project in `E:\CO_SKILL_HUB`.
- Connected the Salesforce CLI and set `SFMC_LMS` as the default org.
- Verified that the org contains these 10 LMS custom objects:
  - `LMS_Course__c`
  - `LMS_Enrollment__c`
  - `LMS_Learner_Note__c`
  - `LMS_Learner_Profile__c`
  - `LMS_Module__c`
  - `LMS_Module_Progress__c`
  - `LMS_Quiz__c`
  - `LMS_Quiz_Attempt__c`
  - `LMS_Quiz_Question__c`
  - `LMS_Quiz_Response__c`
- Created the `coSkillHubPortal` LWC and exposed it for Experience Cloud pages.
- Created the `coSkillHubNavbar`, `coSkillHubFooter`, and `coSkillHubHome` LWCs.
- Created the `coSkillHubCourseDetail` LWC for course overview, modules, progress, and learner notes.
- Deployed all five LWC bundles to `SFMC_LMS` successfully.
- Added learner navigation, footer links, a course catalog/dashboard, enrollment actions, and progress summaries.
- Passed `npm run lint` and `npm test`.

### Still to do

- Verify the LMS object fields and relationships used by the component.
- Check external-user licenses, permissions, and sharing.
- Create and publish the Experience Cloud LWR site.
- Add the navbar, home, footer, course detail, and learning components to the site pages.
- Create the course details, module content, My Learning, and Learner Profile pages referenced by navigation.
- Replace the dashboard's sample leaderboard data with real authorized learner results.
- Test learner login, course enrollment, notes, and progress tracking in Experience Builder.

## **1. Our project architecture**
**CO SKILL HUB**

Experience Cloud — LWR Site

**Lightning Web Components**

Login · Dashboard · Courses · Lessons · Quizzes · Notes · Profile

**Salesforce Data Layer**

UI Record API · GraphQL · Lightning Data Service

**Existing LMS Custom Objects**

Courses · Modules · Enrollments · Progress · Quizzes · Notes

**Our technical decisions:**

- New authenticated Experience Cloud LWR site.
- New LWC components and clean project structure.
- Reuse existing Salesforce objects.
- No custom Apex classes.
- Use Salesforce UI Record API and GraphQL for CRM operations.
- Use Flow where appropriate.
- Keep learner data private using Salesforce sharing and permissions.

## **2. Implementation roadmap**

1. **Phase 1 — Salesforce foundation**

- Verify existing 10 LMS objects and fields.
- Check relationships.
- Check external user licenses.
- Configure permissions and sharing.

2. **Phase 2 — Create new Experience Cloud site**

- Enable Digital Experiences if needed.
- Create a new LWR site.
- Site name: CO SKILL HUB.
- Configure login, registration and forgot-password pages.
- Publish the site.

3. **Phase 3 — LWC foundation**

- Create new LWC project.
- Configure Salesforce connection.
- Build navigation and common layout.
- Create reusable components.

4. **Phase 4 — Authentication**

- Test learner login.
- Test logout.
- Test password reset.
- Verify authenticated access.

5. **Phase 5 — Learning modules**

- Dashboard.
- Course catalog.
- Course details.
- Modules and lessons.
- Videos, diagrams and resources.

6. **Phase 6 — Learner functionality**

- Enrollments.
- Personal notes.
- Topic completion.
- Progress tracking.
- Quiz evaluation and scores.

7. **Phase 7 — Final features**

- Learner profile.
- Learning history.
- Leaderboard.
- Reports and dashboard analytics.
- MCN communication integration.

## **3. Next step — Complete Phase 1**

The org contains all 10 LMS objects listed above. Next, inspect each object's fields and relationships in Salesforce Setup > Object Manager, and confirm the external-user licenses, permissions, and sharing settings.

The LWC currently uses the existing `LMS_*__c` API names. Confirm that these names should remain in use before making schema changes.

Once the Phase 1 checks are complete, proceed to create the Experience Cloud LWR site. We will test each step before moving on.
