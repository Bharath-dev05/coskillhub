import { LightningElement, wire } from "lwc";
import { gql, graphql } from "lightning/graphql";
import { getRecord, getFieldValue } from "lightning/uiRecordApi";
import basePath from "@salesforce/community/basePath";
import USER_ID from "@salesforce/user/Id";
import USER_NAME_FIELD from "@salesforce/schema/User.Name";
import USER_EMAIL_FIELD from "@salesforce/schema/User.Email";
import USER_PHONE_FIELD from "@salesforce/schema/User.Phone";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

export default class CoSkillHubProfile extends LightningElement {
  // Keep the account, learning totals, and quiz history displayed on the page.
  userId = USER_ID;
  learnerProfileId;
  learnerProfileName = "";
  enrollments = [];
  quizAttempts = [];
  errorMessage = "";
  hasLoadedUserRecord = false;
  hasLoadedProfile = false;
  hasLoadedEnrollments = false;
  hasLoadedAttempts = false;

  // Read standard Salesforce account fields for the personal-details panel.
  @wire(getRecord, {
    recordId: "$userId",
    fields: [USER_NAME_FIELD, USER_EMAIL_FIELD, USER_PHONE_FIELD]
  })
  wiredUserRecord(result) {
    this.userRecord = result;
    if (result.data || result.error) {
      this.hasLoadedUserRecord = true;
    }
  }

  userRecord;

  // Expose safe display values from the loaded Salesforce user record.
  get fullName() {
    return getFieldValue(this.userRecord.data, USER_NAME_FIELD) || "Learner";
  }

  get email() {
    return getFieldValue(this.userRecord.data, USER_EMAIL_FIELD) || "";
  }

  get phone() {
    return (
      getFieldValue(this.userRecord.data, USER_PHONE_FIELD) || "Not provided"
    );
  }

  // Resolve the LMS learner profile associated with the signed-in user.
  @wire(graphql, {
    query: gql`
      query GetLearnerProfileByOwner($userId: ID!) {
        uiapi {
          query {
            LMS_Learner_Profile__c(
              where: { OwnerId: { eq: $userId } }
              first: 1
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$profileVars"
  })
  wiredProfile({ data, errors }) {
    try {
      if (data) {
        const edges = data.uiapi.query.LMS_Learner_Profile__c.edges;
        const profileId = edges.length > 0 ? edges[0].node.Id : null;
        if (profileId !== this.learnerProfileId) {
          this.hasLoadedEnrollments = false;
          this.hasLoadedAttempts = false;
        }
        if (edges.length > 0) {
          this.learnerProfileId = profileId;
          this.learnerProfileName = edges[0].node.Name.value;
        } else {
          this.learnerProfileId = null;
          this.learnerProfileName = "";
        }
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your learner profile.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your learner profile.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedProfile = true;
      }
    }
  }

  get profileVars() {
    return { userId: this.userId };
  }

  // Load enrollments for course totals, completion, and earned points.
  @wire(graphql, {
    query: gql`
      query GetEnrollments($profileId: ID) {
        uiapi {
          query {
            LMS_Enrollment__c(
              where: { Learner_Profile__c: { eq: $profileId } }
              orderBy: { Completion_Percentage__c: { order: DESC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Course__c {
                    value
                  }
                  Enrollment_Date__c {
                    value
                  }
                  Enrollment_Status__c {
                    value
                  }
                  Completion_Percentage__c {
                    value
                  }
                  Total_Points__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$enrollmentVars"
  })
  wiredEnrollments({ data, errors }) {
    try {
      if (data) {
        this.enrollments = deduplicateEnrollments(
          data.uiapi.query.LMS_Enrollment__c.edges.map((edge) => ({
            id: edge.node.Id,
            courseId: edge.node.Course__c?.value,
            enrolledDate: edge.node.Enrollment_Date__c?.value || "",
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            completion: edge.node.Completion_Percentage__c?.value ?? 0,
            points: edge.node.Total_Points__c?.value ?? 0
          }))
        );
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your enrollments.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load your enrollments.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedEnrollments = true;
      }
    }
  }

  get enrollmentVars() {
    return { profileId: this.learnerProfileId };
  }

  // Load recent quiz attempts and normalize their result/status for display.
  @wire(graphql, {
    query: gql`
      query GetQuizHistory($profileId: ID) {
        uiapi {
          query {
            LMS_Quiz_Attempt__c(
              where: {
                Enrollment__r: { Learner_Profile__c: { eq: $profileId } }
              }
              orderBy: { Attempt_Date__c: { order: DESC } }
              first: 50
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Quiz__r {
                    Name {
                      value
                    }
                    Module__r {
                      Name {
                        value
                      }
                    }
                  }
                  Enrollment__r {
                    Course__r {
                      Name {
                        value
                      }
                    }
                  }
                  Attempt_Date__c {
                    value
                  }
                  Score__c {
                    value
                  }
                  Score_Percentage__c {
                    value
                  }
                  Total_Possible_Points__c {
                    value
                  }
                  Is_Passed__c {
                    value
                  }
                  Attempt_Status__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$attemptVars"
  })
  wiredAttempts({ data, errors }) {
    try {
      if (data) {
        this.quizAttempts = data.uiapi.query.LMS_Quiz_Attempt__c.edges.map(
          (edge) => ({
            id: edge.node.Id,
            quizName: edge.node.Quiz__r?.Name?.value || "Quiz",
            moduleName: edge.node.Quiz__r?.Module__r?.Name?.value || "Module",
            courseName:
              edge.node.Enrollment__r?.Course__r?.Name?.value || "Course",
            date: edge.node.Attempt_Date__c?.value
              ? edge.node.Attempt_Date__c.value.split("T")[0]
              : "",
            score: edge.node.Score__c?.value ?? 0,
            scorePct: edge.node.Score_Percentage__c?.value ?? 0,
            totalPoints: edge.node.Total_Possible_Points__c?.value ?? 0,
            isEvaluated: edge.node.Attempt_Status__c?.value === "Evaluated",
            statusLabel:
              edge.node.Attempt_Status__c?.value === "Evaluated"
                ? edge.node.Is_Passed__c?.value
                  ? "Passed"
                  : "Evaluated"
                : "Grading",
            badgeClass: edge.node.Is_Passed__c?.value
              ? "q-badge pass"
              : "q-badge"
          })
        );
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your quiz history.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load your quiz history.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedAttempts = true;
      }
    }
  }

  get attemptVars() {
    return { profileId: this.learnerProfileId };
  }

  // Calculate the profile summary cards and quiz-history empty state.
  get isInitialLoading() {
    return (
      !this.hasLoadedUserRecord ||
      !this.hasLoadedProfile ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments) ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedAttempts)
    );
  }

  get totalEnrolled() {
    return this.enrollments.length;
  }

  get totalCompleted() {
    return this.enrollments.filter(
      (enrollment) =>
        enrollment.status === "Completed" || enrollment.completion === 100
    ).length;
  }

  get totalPoints() {
    return this.enrollments.reduce(
      (total, enrollment) => total + enrollment.points,
      0
    );
  }

  get avgQuizScore() {
    const evaluatedAttempts = this.quizAttempts.filter(
      (attempt) => attempt.isEvaluated
    );
    if (evaluatedAttempts.length === 0) {
      return 0;
    }
    const total = evaluatedAttempts.reduce(
      (sum, attempt) => sum + attempt.scorePct,
      0
    );
    return Math.round(total / evaluatedAttempts.length);
  }

  get hasQuizHistory() {
    return this.quizAttempts.length > 0;
  }

  // End the Salesforce session and return the learner to the site.
  handleLogout() {
    const sitePrefix = basePath.replace(/\/s$/i, "");
    window.location.href = `${sitePrefix}/secur/logout.jsp`;
  }
}
