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
      this.hasLoadedProfile = true;
    } else if (errors) {
      this.errorMessage = "Unable to load your learner profile.";
      this.hasLoadedProfile = true;
    }
  }

  get profileVars() {
    return { userId: this.userId };
  }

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
      this.hasLoadedEnrollments = true;
      this.hasLoadedAttempts = false;
    } else if (errors) {
      this.errorMessage = "Unable to load your enrollments.";
      this.hasLoadedEnrollments = true;
    }
  }

  get enrollmentVars() {
    return { profileId: this.learnerProfileId };
  }

  @wire(graphql, {
    query: gql`
      query GetQuizHistory($enrollmentIds: [ID]) {
        uiapi {
          query {
            LMS_Quiz_Attempt__c(
              where: { Enrollment__c: { in: $enrollmentIds } }
              orderBy: { Attempt_Date__c: { order: DESC } }
              first: 50
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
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
                  Is_Passed__c {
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
    if (data) {
      this.quizAttempts = data.uiapi.query.LMS_Quiz_Attempt__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          name: edge.node.Name.value,
          date: edge.node.Attempt_Date__c?.value
            ? edge.node.Attempt_Date__c.value.split("T")[0]
            : "",
          score: edge.node.Score__c?.value ?? 0,
          scorePct: edge.node.Score_Percentage__c?.value ?? 0,
          statusLabel: edge.node.Is_Passed__c?.value ? "Passed" : "Completed",
          badgeClass: edge.node.Is_Passed__c?.value ? "q-badge pass" : "q-badge"
        })
      );
      this.hasLoadedAttempts = true;
    } else if (errors) {
      this.errorMessage = "Unable to load your quiz history.";
      this.hasLoadedAttempts = true;
    }
  }

  get attemptVars() {
    return {
      enrollmentIds: this.enrollments.map((enrollment) => enrollment.id)
    };
  }

  get isInitialLoading() {
    return (
      !this.hasLoadedUserRecord ||
      !this.hasLoadedProfile ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments) ||
      (this.enrollments.length > 0 && !this.hasLoadedAttempts)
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
    if (this.quizAttempts.length === 0) {
      return 0;
    }
    const total = this.quizAttempts.reduce(
      (sum, attempt) => sum + attempt.scorePct,
      0
    );
    return Math.round(total / this.quizAttempts.length);
  }

  get hasQuizHistory() {
    return this.quizAttempts.length > 0;
  }

  handleLogout() {
    const sitePrefix = basePath.replace(/\/s$/i, "");
    window.location.href = `${sitePrefix}/secur/logout.jsp`;
  }
}
