import { LightningElement, wire } from "lwc";
import { gql, graphql, refreshGraphQL } from "lightning/graphql";
import {
  createRecord,
  updateRecord,
  deleteRecord
} from "lightning/uiRecordApi";
import USER_ID from "@salesforce/user/Id";
import { deduplicateEnrollments } from "c/coSkillHubEnrollmentUtils";

export default class CoSkillHubPortal extends LightningElement {
  // Store catalog, enrollment, module, progress, and note state for this view.
  userId = USER_ID;
  learnerProfileId;
  courses = [];
  enrollments = [];
  modules = [];
  moduleProgressList = [];
  notesList = [];

  selectedCategory = "ALL";
  selectedCourse = null;
  selectedModule = null;
  newNoteTitle = "";
  newNoteContent = "";
  isBusy = false;
  errorMessage = "";
  hasLoadedProfile = false;
  hasLoadedCourses = false;
  hasLoadedEnrollments = false;
  hasLoadedModules = false;
  optimisticallyCompletedModuleIds = [];

  wiredProfileResult;
  wiredEnrollmentsResult;
  wiredProgressResult;
  wiredNotesResult;

  // Resolve the learner profile used to scope all learner-specific records.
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
  wiredProfile(result) {
    this.wiredProfileResult = result;
    if (result.data) {
      const edges = result.data.uiapi.query.LMS_Learner_Profile__c.edges;
      const profileId = edges.length > 0 ? edges[0].node.Id : null;
      if (profileId !== this.learnerProfileId) {
        this.hasLoadedEnrollments = false;
      }
      this.learnerProfileId = profileId;
      this.hasLoadedProfile = true;
      if (!this.learnerProfileId) {
        this.errorMessage = "Learner Profile not found for your user.";
      }
    } else if (result.errors) {
      this.errorMessage = "Unable to load your learner profile.";
      this.hasLoadedProfile = true;
    }
  }

  get profileVars() {
    return { userId: this.userId };
  }

  // Load active course catalog data for browsing and course selection.
  @wire(graphql, {
    query: gql`
      query GetCourses {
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
                  Learning_Objectives__c {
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
        imageUrl: edge.node.Course_Image_URL__c?.value || null,
        objectives: edge.node.Learning_Objectives__c?.value || "",
        totalModules: edge.node.Total_Modules__c?.value ?? 0
      }));
      this.hasLoadedCourses = true;
    } else if (errors) {
      this.errorMessage = "Unable to load courses.";
      this.hasLoadedCourses = true;
    }
  }

  // Load enrollments and keep only one preferred record per course.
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
      this.hasLoadedEnrollments = true;
    } else if (result.errors) {
      this.errorMessage = "Unable to load your course enrollments.";
      this.hasLoadedEnrollments = true;
    }
  }

  get enrollmentVars() {
    return { profileId: this.learnerProfileId };
  }

  get isInitialLoading() {
    return (
      !this.hasLoadedProfile ||
      !this.hasLoadedCourses ||
      (Boolean(this.learnerProfileId) && !this.hasLoadedEnrollments)
    );
  }

  get isCourseContentLoading() {
    return Boolean(this.selectedCourse) && !this.hasLoadedModules;
  }

  // Load modules for the selected course and select the first by default.
  @wire(graphql, {
    query: gql`
      query GetCourseModules($courseId: ID) {
        uiapi {
          query {
            LMS_Module__c(
              where: {
                Course__c: { eq: $courseId }
                Is_Active__c: { eq: true }
              }
              orderBy: { Module_Order__c: { order: ASC } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Module_Order__c {
                    value
                  }
                  Module_Description__c {
                    value
                  }
                  Learning_Content__c {
                    value
                  }
                  Estimated_Duration__c {
                    value
                  }
                  Video_URL__c {
                    value
                  }
                  Reference_URL__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$courseVars"
  })
  wiredModules({ data, errors }) {
    if (data) {
      this.modules = data.uiapi.query.LMS_Module__c.edges.map((edge) => ({
        id: edge.node.Id,
        name: edge.node.Name.value,
        order: edge.node.Module_Order__c?.value ?? 0,
        description: edge.node.Module_Description__c?.value || "",
        content: edge.node.Learning_Content__c?.value || "",
        duration: edge.node.Estimated_Duration__c?.value ?? 0,
        videoUrl: edge.node.Video_URL__c?.value || null,
        referenceUrl: edge.node.Reference_URL__c?.value || null
      }));
      if (this.modules.length > 0 && !this.selectedModule) {
        this.selectedModule = this.modules[0];
      }
      this.hasLoadedModules = true;
    } else if (errors) {
      this.errorMessage = "Unable to load course modules.";
      this.hasLoadedModules = true;
    }
  }

  get courseVars() {
    return {
      courseId: this.selectedCourse ? this.selectedCourse.id : null
    };
  }

  // Read completion state for the active enrollment.
  @wire(graphql, {
    query: gql`
      query GetModuleProgress($enrollmentId: ID) {
        uiapi {
          query {
            LMS_Module_Progress__c(
              where: { Enrollment__c: { eq: $enrollmentId } }
              first: 100
            ) {
              edges {
                node {
                  Id
                  Module__c {
                    value
                  }
                  Progress_Status__c {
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
    variables: "$progressVars"
  })
  wiredProgress(result) {
    this.wiredProgressResult = result;
    if (result.data) {
      this.moduleProgressList =
        result.data.uiapi.query.LMS_Module_Progress__c.edges.map((edge) => ({
          id: edge.node.Id,
          moduleId: edge.node.Module__c?.value,
          status: edge.node.Progress_Status__c?.value,
          percent: edge.node.Completion_Percentage__c?.value ?? 0
        }));
    } else if (result.errors) {
      this.errorMessage = "Unable to load module progress.";
    }
  }

  get progressVars() {
    return {
      enrollmentId: this.activeEnrollment ? this.activeEnrollment.id : null
    };
  }

  // Load private notes for the current learner and selected module.
  @wire(graphql, {
    query: gql`
      query GetModuleNotes($profileId: ID, $moduleId: ID) {
        uiapi {
          query {
            LMS_Learner_Note__c(
              where: {
                Learner_Profile__c: { eq: $profileId }
                Module__c: { eq: $moduleId }
              }
              first: 50
            ) {
              edges {
                node {
                  Id
                  Name {
                    value
                  }
                  Note_Content__c {
                    value
                  }
                  Is_Pinned__c {
                    value
                  }
                }
              }
            }
          }
        }
      }
    `,
    variables: "$noteVars"
  })
  wiredNotes(result) {
    this.wiredNotesResult = result;
    if (result.data) {
      this.notesList = result.data.uiapi.query.LMS_Learner_Note__c.edges.map(
        (edge) => ({
          id: edge.node.Id,
          title: edge.node.Name.value,
          content: edge.node.Note_Content__c?.value || "",
          isPinned: edge.node.Is_Pinned__c?.value || false
        })
      );
    } else if (result.errors) {
      this.errorMessage = "Unable to load your notes.";
    }
  }

  get noteVars() {
    return {
      profileId: this.learnerProfileId,
      moduleId: this.selectedModule ? this.selectedModule.id : null
    };
  }

  // Build catalog, enrollment, module, and completion values for the template.
  get enrichedCourses() {
    return this.courses
      .filter(
        (course) =>
          this.selectedCategory === "ALL" ||
          course.category === this.selectedCategory
      )
      .map((course) => {
        const enrollment = this.enrollments.find(
          (item) => item.courseId === course.id
        );
        return {
          ...course,
          isEnrolled: !!enrollment,
          progressPercent: enrollment ? enrollment.completion : 0,
          buttonLabel: enrollment
            ? `Continue (${enrollment.completion}%)`
            : "Enroll & Start"
        };
      });
  }

  get categoryOptions() {
    const categories = new Set(this.courses.map((course) => course.category));
    return [
      {
        label: "All",
        value: "ALL",
        variant: this.selectedCategory === "ALL" ? "brand" : "neutral"
      },
      ...[...categories].map((category) => ({
        label: category,
        value: category,
        variant: this.selectedCategory === category ? "brand" : "neutral"
      }))
    ];
  }

  get activeEnrollment() {
    return this.selectedCourse
      ? this.enrollments.find(
          (enrollment) => enrollment.courseId === this.selectedCourse.id
        )
      : null;
  }

  get enrichedModules() {
    return this.modules.map((module) => {
      const progress = this.moduleProgressList.find(
        (item) => item.moduleId === module.id
      );
      const isCompleted = progress?.status === "Completed";
      return {
        ...module,
        isCompleted,
        badgeLabel: isCompleted ? "Completed" : "Pending",
        itemClass:
          this.selectedModule?.id === module.id
            ? "slds-box slds-theme_shade slds-m-bottom_x-small"
            : "slds-box slds-m-bottom_x-small"
      };
    });
  }

  get isCurrentModuleCompleted() {
    if (!this.selectedModule) return false;
    const progress = this.moduleProgressList.find(
      (item) => item.moduleId === this.selectedModule.id
    );
    return (
      this.optimisticallyCompletedModuleIds.includes(this.selectedModule.id) ||
      progress?.status === "Completed"
    );
  }

  get completeModuleLabel() {
    return this.isCurrentModuleCompleted
      ? "Completed"
      : "Mark Module Completed";
  }

  get disableCompleteButton() {
    return this.isBusy || this.isCurrentModuleCompleted;
  }

  // Catalog and course-selection actions, including creating an enrollment.
  handleCategoryFilter(event) {
    this.selectedCategory = event.currentTarget.dataset.category;
  }

  async handleOpenCourse(event) {
    if (this.isInitialLoading || this.isBusy) {
      return;
    }

    const courseId = event.currentTarget.dataset.id;
    this.selectedCourse = this.courses.find((course) => course.id === courseId);
    this.selectedModule = null;
    this.hasLoadedModules = false;
    this.errorMessage = "";

    if (!this.learnerProfileId) {
      this.errorMessage = "Learner Profile not found for your user.";
      return;
    }

    if (!this.activeEnrollment) {
      this.isBusy = true;
      try {
        const today = new Date().toISOString().split("T")[0];
        await createRecord({
          apiName: "LMS_Enrollment__c",
          fields: {
            Course__c: courseId,
            Learner_Profile__c: this.learnerProfileId,
            Enrollment_Date__c: today,
            Enrollment_Status__c: "In Progress",
            Completion_Percentage__c: 0
          }
        });
        await refreshGraphQL(this.wiredEnrollmentsResult);
      } catch (error) {
        this.errorMessage =
          error?.body?.message || "Unable to enroll in this course.";
      } finally {
        this.isBusy = false;
      }
    }
  }

  handleBackToCatalog() {
    this.selectedCourse = null;
    this.selectedModule = null;
    this.hasLoadedModules = false;
  }

  handleSelectModule(event) {
    const moduleId = event.currentTarget.dataset.id;
    this.selectedModule = this.modules.find((module) => module.id === moduleId);
  }

  // Save module completion, then recalculate and refresh course progress.
  async handleCompleteModule() {
    if (this.isBusy || this.isCurrentModuleCompleted) return;
    if (!this.selectedModule || !this.activeEnrollment) {
      this.errorMessage = "Select an enrolled course module first.";
      return;
    }
    const moduleId = this.selectedModule.id;
    this.optimisticallyCompletedModuleIds = [
      ...new Set([...this.optimisticallyCompletedModuleIds, moduleId])
    ];
    this.isBusy = true;
    let progressSaved = false;
    try {
      const existingProgress = this.moduleProgressList.find(
        (item) => item.moduleId === moduleId
      );
      const today = new Date().toISOString().split("T")[0];

      if (existingProgress) {
        await updateRecord({
          fields: {
            Id: existingProgress.id,
            Progress_Status__c: "Completed",
            Completion_Percentage__c: 100,
            Completed_Date__c: today
          }
        });
      } else {
        await createRecord({
          apiName: "LMS_Module_Progress__c",
          fields: {
            Enrollment__c: this.activeEnrollment.id,
            Module__c: moduleId,
            Progress_Status__c: "Completed",
            Completion_Percentage__c: 100,
            Started_Date__c: today,
            Completed_Date__c: today
          }
        });
      }

      progressSaved = true;
      await refreshGraphQL(this.wiredProgressResult);

      const completedModuleIds = new Set(
        this.moduleProgressList
          .filter((item) => item.status === "Completed")
          .map((item) => item.moduleId)
      );
      completedModuleIds.add(moduleId);
      const completedCount = this.modules.filter((module) =>
        completedModuleIds.has(module.id)
      ).length;
      const totalCount = this.modules.length || 1;
      const newPercentage = Math.min(
        100,
        Math.round((completedCount / totalCount) * 100)
      );

      await updateRecord({
        fields: {
          Id: this.activeEnrollment.id,
          Completion_Percentage__c: newPercentage,
          Enrollment_Status__c:
            newPercentage === 100 ? "Completed" : "In Progress"
        }
      });
      await refreshGraphQL(this.wiredEnrollmentsResult);
    } catch (error) {
      if (!progressSaved) {
        this.optimisticallyCompletedModuleIds =
          this.optimisticallyCompletedModuleIds.filter((id) => id !== moduleId);
      }
      this.errorMessage = progressSaved
        ? error?.body?.message ||
          "The module is complete, but course progress could not be updated."
        : error?.body?.message || "Unable to update module progress.";
    } finally {
      this.isBusy = false;
    }
  }

  // Capture note form input and persist learner notes through UI Record API.
  handleNoteTitleChange(event) {
    this.newNoteTitle = event.target.value;
  }

  handleNoteContentChange(event) {
    this.newNoteContent = event.target.value;
  }

  async handleSaveNote() {
    if (this.isBusy) return;
    if (
      !this.newNoteTitle ||
      !this.newNoteContent ||
      !this.learnerProfileId ||
      !this.selectedModule
    ) {
      this.errorMessage = "Enter a title and note after selecting a module.";
      return;
    }

    this.isBusy = true;
    try {
      await createRecord({
        apiName: "LMS_Learner_Note__c",
        fields: {
          Name: this.newNoteTitle,
          Note_Content__c: this.newNoteContent,
          Learner_Profile__c: this.learnerProfileId,
          Module__c: this.selectedModule.id
        }
      });
      this.newNoteTitle = "";
      this.newNoteContent = "";
      await refreshGraphQL(this.wiredNotesResult);
    } catch (error) {
      this.errorMessage = error?.body?.message || "Unable to save your note.";
    } finally {
      this.isBusy = false;
    }
  }

  async handleDeleteNote(event) {
    const noteId = event.currentTarget.dataset.id;
    if (!noteId || this.isBusy) {
      return;
    }
    this.isBusy = true;
    try {
      await deleteRecord(noteId);
      await refreshGraphQL(this.wiredNotesResult);
    } catch (error) {
      this.errorMessage = error?.body?.message || "Unable to delete your note.";
    } finally {
      this.isBusy = false;
    }
  }
}
