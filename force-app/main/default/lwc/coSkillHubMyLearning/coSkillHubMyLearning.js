import { LightningElement, wire } from "lwc";
import { gql, graphql } from "lightning/graphql";
import { NavigationMixin } from "lightning/navigation";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

export default class CoSkillHubMyLearning extends NavigationMixin(
  LightningElement
) {
  // Track the learner's courses and the selected status filter.
  userId = USER_ID;
  learnerProfileId;
  courses = [];
  enrollments = [];
  filterTab = "ALL";
  errorMessage = "";
  hasLoadedProfile = false;
  hasLoadedCourses = false;
  hasLoadedEnrollments = false;

  // Resolve the current user's LMS learner profile.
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
        }
        this.learnerProfileId = profileId;
        if (!profileId) {
          this.errorMessage = "Your learner profile could not be found.";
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

  // Load active course details used to build the enrolled-course cards.
  @wire(graphql, {
    query: gql`
      query GetAllCourses {
        uiapi {
          query {
            LMS_Course__c(where: { Is_Active__c: { eq: true } }, first: 100) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Course_Category__c {
                    displayValue
                    value
                  }
                  Course_Description__c {
                    value
                  }
                  Total_Modules__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `
  })
  wiredCourses({ data, errors }) {
    try {
      if (data) {
        this.courses = data.uiapi.query.LMS_Course__c.edges.map((edge) => ({
          id: edge.node.Id,
          name: edge.node.Name.value,
          category:
            edge.node.Course_Category__c?.displayValue ||
            edge.node.Course_Category__c?.value ||
            "Track",
          description: edge.node.Course_Description__c?.value || "",
          totalModules: edge.node.Total_Modules__c?.value ?? 0
        }));
      } else if (errors?.length) {
        this.errorMessage = "Unable to load courses.";
      }
    } catch (error) {
      this.errorMessage = error?.message || "Unable to load courses.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedCourses = true;
      }
    }
  }

  // Load this learner's enrollments and deduplicate them by course.
  @wire(graphql, {
    query: gql`
      query GetMyEnrollments($profileId: ID) {
        uiapi {
          query {
            LMS_Enrollment__c(
              where: { Learner_Profile__c: { eq: $profileId } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Course__c {
                    value
                  }
                  Enrollment_Status__c {
                    value
                  }
                  Enrollment_Date__c {
                    value
                  }
                  Completion_Percentage__c {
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
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            enrolledDate: edge.node.Enrollment_Date__c?.value || "",
            completion: edge.node.Completion_Percentage__c?.value ?? 0
          }))
        );
      } else if (errors?.length) {
        this.errorMessage = "Unable to load your course enrollments.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your course enrollments.";
    } finally {
      if (data || errors?.length) {
        this.hasLoadedEnrollments = true;
      }
    }
  }

  get enrollmentVars() {
    return { profileId: this.learnerProfileId };
  }

  // Build course cards, apply the selected status filter, and style its tabs.
  get isInitialLoading() {
    return (
      !this.hasLoadedProfile ||
      !this.hasLoadedCourses ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments)
    );
  }

  get allEnrolledCards() {
    return this.enrollments
      .map((enrollment) => {
        const course = this.courses.find(
          (item) => item.id === enrollment.courseId
        );
        if (!course) {
          return null;
        }
        const isDone =
          enrollment.status === "Completed" || enrollment.completion === 100;
        const completedModules = Math.round(
          (enrollment.completion / 100) * course.totalModules
        );
        return {
          ...course,
          enrollmentId: enrollment.id,
          enrolledDate: enrollment.enrolledDate,
          completion: enrollment.completion,
          isDone,
          statusLabel: isDone ? "Completed" : "In Progress",
          badgeClass: isDone ? "badge done" : "badge progress",
          moduleSummary: `${completedModules} of ${course.totalModules} modules completed`,
          barStyle: `width: ${enrollment.completion}%;`
        };
      })
      .filter(Boolean);
  }

  get filteredCards() {
    if (this.filterTab === "IN_PROGRESS") {
      return this.allEnrolledCards.filter((card) => !card.isDone);
    }
    if (this.filterTab === "COMPLETED") {
      return this.allEnrolledCards.filter((card) => card.isDone);
    }
    return this.allEnrolledCards;
  }

  get hasCourses() {
    return this.filteredCards.length > 0;
  }

  get allTabClass() {
    return this.filterTab === "ALL" ? "f-btn active" : "f-btn";
  }

  get progTabClass() {
    return this.filterTab === "IN_PROGRESS" ? "f-btn active" : "f-btn";
  }

  get doneTabClass() {
    return this.filterTab === "COMPLETED" ? "f-btn active" : "f-btn";
  }

  // Respond to status filters and navigate to a course or the catalog.
  handleFilter(event) {
    this.filterTab = event.currentTarget.dataset.filter;
  }

  handleOpenCourse(event) {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Course_Details__c" },
      state: { c__courseId: event.currentTarget.dataset.id }
    });
  }

  handleGoCatalog() {
    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Home" }
    });
  }
}
