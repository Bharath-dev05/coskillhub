import { LightningElement, wire } from "lwc";
import { gql, graphql, refreshGraphQL } from "lightning/graphql";
import {
  getRecord,
  getFieldValue,
  createRecord,
  notifyRecordUpdateAvailable
} from "lightning/uiRecordApi";
import { NavigationMixin } from "lightning/navigation";
import USER_ID from "@salesforce/user/Id";
import USER_NAME_FIELD from "@salesforce/schema/User.Name";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";
import courseArtworkMcn from "@salesforce/resourceUrl/coSkillHubCourseArtworkMcn";
import courseArtworkMce from "@salesforce/resourceUrl/coSkillHubCourseArtworkMce";
import courseArtworkMcp from "@salesforce/resourceUrl/coSkillHubCourseArtworkMcp";
import courseBannerArtwork from "@salesforce/resourceUrl/coSkillHubBannerArtwork";

// Catalog filters shown above the course cards.
const CATEGORY_TABS = [
  { label: "All Courses", value: "ALL" },
  { label: "MCN", value: "MCN" },
  { label: "MCE", value: "MCE" },
  { label: "MCP", value: "MCP" },
  { label: "Salesforce Platform", value: "SP" },
  { label: "Marketing Intelligence", value: "MI" },
  { label: "Loyalty Cloud", value: "Loyalty Cloud" }
];

// Use branded artwork when a course record has no custom image.
const COURSE_ARTWORK_BY_CATEGORY = {
  MCN: courseArtworkMcn,
  MCE: courseArtworkMce,
  MCP: courseArtworkMcp
};

// Demonstration leaderboard rows; these are sample data, not live rankings.
const STATIC_LEADERBOARD = [
  {
    rank: 1,
    badge: "1",
    badgeIconName: "utility:favorite",
    name: "Ananya Verma",
    track: "MCN & Data 360",
    points: "1,450 pts"
  },
  {
    rank: 2,
    badge: "2",
    badgeIconName: "utility:favorite",
    name: "Rohan Kulkarni",
    track: "MCE Automation",
    points: "1,280 pts"
  },
  {
    rank: 3,
    badge: "3",
    badgeIconName: "utility:favorite",
    name: "Priya Nair",
    track: "MCP Personalization",
    points: "1,120 pts"
  },
  {
    rank: 4,
    badge: "4",
    name: "Karthik Reddy",
    track: "Salesforce Platform",
    points: "980 pts"
  },
  {
    rank: 5,
    badge: "5",
    name: "Sneha Iyer",
    track: "Loyalty Cloud",
    points: "860 pts"
  }
];

export default class CoSkillHubHome extends NavigationMixin(LightningElement) {
  // Hold the learner's profile, catalog, enrollment, and dashboard state.
  userId = USER_ID;
  learnerProfileId;
  heroArtworkUrl = courseBannerArtwork;
  courses = [];
  enrollments = [];
  selectedCategory = "ALL";
  searchQuery = "";
  isEnrolling = false;
  loadingCourseId = null;
  errorMessage = "";
  hasLoadedProfile = false;
  hasLoadedCourses = false;
  hasLoadedEnrollments = false;
  wiredEnrollmentsResult;
  leaderboard = STATIC_LEADERBOARD;

  // Read the Salesforce user's name for the personalized welcome message.
  @wire(getRecord, {
    recordId: "$userId",
    fields: [USER_NAME_FIELD]
  })
  userRecord;

  get learnerName() {
    return getFieldValue(this.userRecord.data, USER_NAME_FIELD) || "Learner";
  }

  // Resolve the LMS learner profile that owns this user's enrollments.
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
        if (!this.learnerProfileId) {
          this.errorMessage =
            "Learner Profile not found for your user. Please refresh the page or contact your administrator.";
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

  // Load active courses and normalize their fields for the catalog UI.
  @wire(graphql, {
    query: gql`
      query GetAllCourses {
        uiapi {
          query {
            LMS_Course__c(
              where: { Is_Active__c: { eq: true } }
              orderBy: { Display_Order__c: { order: ASC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Course_Category__c {
                    value
                    displayValue
                  }
                  Course_Description__c {
                    value
                  }
                  Course_Image_URL__c {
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
          category: edge.node.Course_Category__c?.value || "General",
          categoryLabel:
            edge.node.Course_Category__c?.displayValue ||
            edge.node.Course_Category__c?.value ||
            "General",
          description: edge.node.Course_Description__c?.value || "",
          imageUrl:
            edge.node.Course_Image_URL__c?.value ||
            COURSE_ARTWORK_BY_CATEGORY[edge.node.Course_Category__c?.value] ||
            null,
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

  // Load this learner's enrollments and remove duplicate course entries.
  @wire(graphql, {
    query: gql`
      query GetLearnerEnrollments($profileId: ID) {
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
  wiredEnrollments(result) {
    this.wiredEnrollmentsResult = result;
    try {
      if (result.data) {
        this.enrollments = deduplicateEnrollments(
          result.data.uiapi.query.LMS_Enrollment__c.edges.map((edge) => ({
            id: edge.node.Id,
            courseId: edge.node.Course__c?.value,
            status: edge.node.Enrollment_Status__c?.value || "In Progress",
            completion: edge.node.Completion_Percentage__c?.value ?? 0,
            points: edge.node.Total_Points__c?.value ?? 0
          }))
        );
      } else if (result.errors?.length) {
        this.errorMessage = "Unable to load your course enrollments.";
      }
    } catch (error) {
      this.errorMessage =
        error?.message || "Unable to load your course enrollments.";
    } finally {
      if (result.data || result.errors?.length) {
        this.hasLoadedEnrollments = true;
      }
    }
  }

  get enrollmentVars() {
    return { profileId: this.learnerProfileId };
  }

  // Derive loading state, dashboard KPIs, and the course-card view models.
  get isInitialLoading() {
    return (
      !this.hasLoadedProfile ||
      !this.hasLoadedCourses ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments)
    );
  }

  get disableCourseActions() {
    return this.isInitialLoading || this.isEnrolling;
  }

  get totalEnrolledCount() {
    return this.enrollments.length;
  }

  get completedCoursesCount() {
    return this.enrollments.filter(
      (enrollment) =>
        enrollment.status === "Completed" || enrollment.completion === 100
    ).length;
  }

  get inProgressCoursesCount() {
    return this.enrollments.filter(
      (enrollment) =>
        enrollment.status !== "Completed" && enrollment.completion < 100
    ).length;
  }

  get overallProgressPercent() {
    if (!this.enrollments.length) return 0;
    const sum = this.enrollments.reduce(
      (total, enrollment) => total + enrollment.completion,
      0
    );
    return Math.round(sum / this.enrollments.length);
  }

  get overallProgressStyle() {
    return `width: ${this.overallProgressPercent}%;`;
  }

  get continueLearningCourses() {
    return this.enrollments
      .map((enrollment) => {
        const course = this.courses.find(
          (item) => item.id === enrollment.courseId
        );
        if (!course) return null;
        const completedModules = Math.round(
          (enrollment.completion / 100) * course.totalModules
        );
        const isDone =
          enrollment.status === "Completed" || enrollment.completion === 100;
        return {
          ...course,
          completion: enrollment.completion,
          statusLabel: isDone ? "Completed" : "In Progress",
          statusClass: isDone ? "status-pill done" : "status-pill active",
          moduleRatio: `${completedModules} / ${course.totalModules} Modules`,
          progressStyle: `width: ${enrollment.completion}%;`,
          actionLabel: isDone ? "Completed" : "Continue Learning"
        };
      })
      .filter(Boolean);
  }

  get hasContinueLearning() {
    return this.continueLearningCourses.length > 0;
  }

  get categoryPills() {
    return CATEGORY_TABS.map((tab) => ({
      ...tab,
      cssClass:
        this.selectedCategory === tab.value ? "cat-pill selected" : "cat-pill"
    }));
  }

  get exploreCourses() {
    return this.courses
      .filter((course) => {
        const matchesCategory =
          this.selectedCategory === "ALL" ||
          course.category === this.selectedCategory ||
          course.categoryLabel === this.selectedCategory;
        const query = this.searchQuery.toLowerCase();
        const matchesSearch =
          !query ||
          course.name.toLowerCase().includes(query) ||
          course.description.toLowerCase().includes(query);
        return matchesCategory && matchesSearch;
      })
      .map((course) => {
        const enrollment = this.enrollments.find(
          (item) => item.courseId === course.id
        );
        let actionLabel = "Enroll & Start";
        let buttonClass = "btn-enroll";
        let progress = 0;

        if (enrollment) {
          progress = enrollment.completion;
          if (
            enrollment.status === "Completed" ||
            enrollment.completion === 100
          ) {
            actionLabel = "Completed";
            buttonClass = "btn-done";
          } else {
            actionLabel = "Continue Learning";
            buttonClass = "btn-continue";
          }
        }

        return {
          ...course,
          isEnrolled: !!enrollment,
          isEnrolling: this.loadingCourseId === course.id,
          progress,
          progressStyle: `width: ${progress}%;`,
          actionLabel:
            this.loadingCourseId === course.id ? "Enrolling..." : actionLabel,
          btnClass: buttonClass,
          moduleCountLabel: `${course.totalModules} ${
            course.totalModules === 1 ? "Module" : "Modules"
          }`
        };
      });
  }

  // Catalog interactions: scroll, filter, search, enroll, and open a course.
  handleScrollToCatalog() {
    const catalog = this.template.querySelector(".catalog-anchor");
    if (catalog) {
      catalog.scrollIntoView({ behavior: "smooth" });
    }
  }

  handleCategoryClick(event) {
    this.selectedCategory = event.currentTarget.dataset.value;
  }

  handleSearchChange(event) {
    this.searchQuery = event.target.value;
  }

  async handleCourseAction(event) {
    this.errorMessage = "";
    if (this.disableCourseActions) {
      return;
    }

    const courseId = event.currentTarget.dataset.id;
    const existingEnrollment = this.enrollments.find(
      (enrollment) => enrollment.courseId === courseId
    );

    if (!existingEnrollment) {
      if (!this.learnerProfileId) {
        this.errorMessage =
          "Learner Profile not found for your user. Refresh the page or contact your administrator.";
        return;
      }
      this.isEnrolling = true;
      this.loadingCourseId = courseId;
      try {
        const today = new Date().toISOString().split("T")[0];
        const createdEnrollment = await createRecord({
          apiName: "LMS_Enrollment__c",
          fields: {
            Course__c: courseId,
            Learner_Profile__c: this.learnerProfileId,
            Enrollment_Date__c: today,
            Enrollment_Status__c: "In Progress",
            Completion_Percentage__c: 0
          }
        });
        const enrollment = {
          id: createdEnrollment.id,
          courseId,
          status: "In Progress",
          completion: 0,
          points: 0,
          enrolledDate: today
        };
        this.enrollments = deduplicateEnrollments([
          ...this.enrollments,
          enrollment
        ]);
        try {
          await Promise.all([
            notifyRecordUpdateAvailable([{ recordId: createdEnrollment.id }]),
            refreshGraphQL(this.wiredEnrollmentsResult)
          ]);
        } catch (refreshError) {
          this.errorMessage =
            refreshError?.body?.message ||
            "You are enrolled, but the dashboard could not refresh.";
        }
      } catch (error) {
        this.errorMessage =
          error?.body?.message ||
          error?.message ||
          "The course enrollment could not be completed.";
        return;
      } finally {
        this.isEnrolling = false;
        this.loadingCourseId = null;
      }
    }

    this[NavigationMixin.Navigate]({
      type: "comm__namedPage",
      attributes: { name: "Course_Details__c" },
      state: { c__courseId: courseId }
    });
  }
}
